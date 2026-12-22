// Talks to the phone (photo library, image shrinking). Not unit tested: it needs a real device.
// All the decisions live in src/core, src/app and src/phoneAi, which are tested.
import * as MediaLibrary from "expo-media-library/legacy";
import { manipulateAsync, SaveFormat } from "expo-image-manipulator";
import jpeg from "jpeg-js";
import { analyseGray } from "../core/analysis";
import { daysAround, newestPhotos, photosFor, stillThere, type Library, type Saved } from "../app/choosePhotos";
import type { MadeAlbums } from "../app/madeAlbums";
import { moveToTrash } from "../app/trash";
import type { Choice, Found } from "../core/choice";
import type { PhotoAnalysis, PhotoMeta } from "../core/types";
import { base64ToBytes, rgbaToGray, toPhotoMeta, whenTaken } from "./convert";
import { phoneModel } from "./phoneModel";
import { loadOwnAlbums, rememberAlbum } from "./storage";

const W = 180;
const H = 160;
const PAGE = 500;
/** Enough other days to learn where the user normally is, and still only a few seconds of reading. */
const OTHER_DAYS = 120;
/**
 * Halves the picture step by step. Android's own shrink skips most pixels when it goes from 4000 to 180 in one go,
 * which makes smeared photos look crisp. In steps, every pixel counts.
 */
const SHRINK = [8, 4, 2, 1].map((k) => ({ resize: { width: W * k, height: H * k } }));

export interface ScanResult {
  photos: PhotoMeta[];
  /** Date and place of some photos that were not chosen. Kept in memory only, to learn the usual area. */
  others: PhotoMeta[];
  analysis: Record<string, PhotoAnalysis>;
  /** Asset id -> file uri, for thumbnails. */
  uris: Record<string, string>;
  /** How many photos were chosen. More than `photos` when the user stopped the scan. */
  chosen: number;
  /** Photos whose pixels could not be read, so they were not checked for blur or duplicates. */
  unchecked: number;
}

/** "some" means Android only shows the app the photos the user selected. */
export type Access = "all" | "some" | "none";

const toAccess = (r: MediaLibrary.PermissionResponse): Access =>
  !r.granted ? "none" : r.accessPrivileges === "limited" ? "some" : "all";

export const photoAccess = async () => toAccess(await MediaLibrary.getPermissionsAsync(false, ["photo"]));

/** Asks only when there is no access yet. Asking again with "some" would open Android's photo selector every time. */
export async function askAccess(): Promise<Access> {
  const now = await photoAccess();
  return now === "none" ? toAccess(await MediaLibrary.requestPermissionsAsync(false, ["photo"])) : now;
}

/** Opens Android's own selector, so the user can let the app see more photos. */
export async function selectMorePhotos(): Promise<Access> {
  await MediaLibrary.presentPermissionsPickerAsync(["photo"]);
  return photoAccess();
}

/** Null when the photo is gone. */
async function photoInfo(id: string): Promise<MediaLibrary.AssetInfo | null> {
  try {
    return (await MediaLibrary.getAssetInfoAsync(id)) ?? null;
  } catch {
    return null;
  }
}

const library: Library<MediaLibrary.Asset> = {
  page: ({ sortBy, oldestFirst = false, album, between }, after) =>
    MediaLibrary.getAssetsAsync({
      first: PAGE,
      after,
      mediaType: "photo",
      sortBy: [[MediaLibrary.SortBy[sortBy], oldestFirst]],
      album,
      // Android leaves out the exact start, so ask from just before it.
      ...(between && { createdAfter: between.start - 1, createdBefore: between.end }),
    }),
  byId: photoInfo,
};

const ownAlbums = async () => new Set(await loadOwnAlbums());

export const newestAssets = async (limit: number) => newestPhotos(library, await ownAlbums(), limit);

/** Counts the chosen photos without opening any. */
export async function countChosen(choice: Choice): Promise<Found> {
  const found = await photosFor(choice, library, await ownAlbums());
  return { count: found.length, guessedDates: found.filter((a) => whenTaken(a).roughTime).length };
}

export interface AlbumInfo {
  id: string;
  title: string;
  count: number;
}

/** Albums with photos in them, biggest first, without the ones this app made. */
export async function photoAlbums(): Promise<AlbumInfo[]> {
  const own = await ownAlbums();
  const out: AlbumInfo[] = [];
  for (const { id, title } of await MediaLibrary.getAlbumsAsync()) {
    if (own.has(id)) continue;
    // Android's own count also has videos and music in it.
    const { totalCount } = await MediaLibrary.getAssetsAsync({ album: id, mediaType: "photo", first: 1 });
    if (totalCount) out.push({ id, title, count: totalCount });
  }
  return out.sort((a, b) => b.count - a.count);
}

/**
 * Reads the chosen photos and works out time, place, hash and sharpness for each.
 * Of other photos it only reads date and place, never the picture.
 * When `stopped` turns true it returns what it has so far.
 */
export async function scanLibrary(
  choice: Choice,
  onProgress: (done: number, total: number) => void,
  stopped: () => boolean,
): Promise<ScanResult> {
  const own = await ownAlbums();
  const assets = await photosFor(choice, library, own);
  const photos: PhotoMeta[] = [];
  const analysis: Record<string, PhotoAnalysis> = {};
  const uris: Record<string, string> = {};

  let done = 0;
  for (const asset of assets) {
    if (stopped()) break;
    const info = await photoInfo(asset.id);
    if (!info) {
      onProgress(++done, assets.length);
      continue; // Deleted while the scan was running.
    }
    photos.push(toPhotoMeta(asset, info));
    uris[asset.id] = asset.uri;
    try {
      const small = await manipulateAsync(info.localUri ?? asset.uri, SHRINK, {
        format: SaveFormat.JPEG,
        base64: true,
        compress: 0.9,
      });
      const decoded = jpeg.decode(base64ToBytes(small.base64!), { useTArray: true });
      const gray = rgbaToGray(decoded.data);
      analysis[asset.id] = analyseGray(gray, decoded.width, decoded.height);
    } catch {
      // Leave this photo without analysis: it is never flagged as blurry or duplicate.
    }
    onProgress(++done, assets.length);
  }
  const others = await otherDays(photos, stopped);
  return { photos, others, analysis, uris, chosen: assets.length, unchecked: photos.length - Object.keys(analysis).length };
}

/** Date and place of photos from other days, to learn the usual area. Never saved, so a scan from last time reads them again. */
export async function otherDays(photos: PhotoMeta[], stopped: () => boolean = () => false): Promise<PhotoMeta[]> {
  // Without places in the chosen photos there are no trips to find, so nothing else needs reading.
  if (!photos.some((p) => p.lat !== undefined)) return [];
  const others: PhotoMeta[] = [];
  for (const asset of await daysAround(photos.map((p) => p.takenAt), library, await ownAlbums(), OTHER_DAYS)) {
    if (stopped()) break;
    const info = await photoInfo(asset.id);
    if (info) others.push(toPhotoMeta(asset, info));
  }
  return others;
}

/** Which of these photos were not deleted since. */
export const photosStillThere = (photos: Saved[]) => stillThere(photos, library);

/** Creates one album per item, copying (never moving) photos. A photo that cannot be copied does not stop the rest. */
export async function createAlbums(items: { name: string; photoIds: string[] }[], onProgress: (done: number, total: number) => void): Promise<MadeAlbums> {
  const total = items.reduce((sum, i) => sum + i.photoIds.length, 0);
  let done = 0;
  const made = new Set<string>();
  const copies: string[] = [];
  for (const item of items) {
    for (const id of item.photoIds) {
      try {
        const copy = await phoneModel!.copyToAlbum(id, item.name);
        if (!made.has(item.name)) await rememberAlbum(copy.albumId);
        made.add(item.name);
        copies.push(copy.id);
      } catch {
        // The user hears how many photos are really there.
      }
      onProgress(++done, total);
    }
  }
  return { names: [...made], copies };
}

/** Asks Android itself, so the app never says "done" about photos that did not arrive. */
export const photosInGallery = (ids: string[]): Promise<number> => phoneModel!.countPhotos(ids, false);
export const photosInTrash = (ids: string[]): Promise<number> => phoneModel!.countPhotos(ids, true);

/** Undo: moves the copies the app made to the trash. Originals and anything else in the album stay. Returns how many went. */
export const removeCopies = (made: MadeAlbums): Promise<number> => phoneModel!.trashOwn(made.copies);

/** Opens a photo in the user's gallery app. */
export const showPhoto = (id: string): Promise<void> => phoneModel!.showPhoto(id);

export const canRemove = phoneModel !== null;

/** Returns the photos that really went to the trash. */
export const removePhotos = (photos: Saved[]): Promise<string[]> =>
  moveToTrash(
    photos.map((p) => p.id),
    (part) => phoneModel?.trash(part) ?? Promise.resolve(false),
    (asked) => photosStillThere(photos.filter((p) => asked.includes(p.id))),
  );
