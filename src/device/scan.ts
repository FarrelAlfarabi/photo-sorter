// Talks to the phone (photo library, image shrinking). Not unit tested: it needs a real device.
// All the decisions live in src/core, src/app and src/phoneAi, which are tested.
import * as MediaLibrary from "expo-media-library/legacy";
import { analyseGray } from "../core/analysis";
import { workAhead } from "../app/ahead";
import { allShots, newestPhotos, photosFor, stillThere, type Library, type Saved } from "../app/choosePhotos";
import { copyAlbums } from "../app/copyAlbums";
import type { MadeAlbums } from "../app/madeAlbums";
import { moveAlbums, undoAlbums } from "../app/moveAlbums";
import { moveToTrash } from "../app/trash";
import type { AlbumPlanItem } from "../core/albums";
import type { Choice, Day, Found } from "../core/choice";
import { cluePhotos, type Shot } from "../core/moments";
import { awayDays, zoneMinutes } from "../core/places";
import type { PhotoAnalysis, PhotoMeta } from "../core/types";
import { rgbaToGray, toPhotoMeta, whenTaken } from "./convert";
import { phoneModel } from "./phoneModel";
import { dropOwnAlbums, loadOwnAlbums, rememberAlbum, saveMade } from "./storage";

const W = 180;
const H = 160;
const PAGE = 500;
/** About a year of days with photos: enough to learn where the user normally is. */
const CLUE_DAYS = 365;
/** Photos opened at the same time. More than this only fills the memory. */
const AT_ONCE = 3;

export interface ScanResult {
  photos: PhotoMeta[];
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

  const read = async (asset: MediaLibrary.Asset) => {
    const info = await photoInfo(asset.id);
    if (!info) return null; // Deleted while the scan was running.
    // A photo without analysis is never flagged as blurry or duplicate.
    const pixels = await phoneModel?.smallCopy(info.localUri ?? asset.uri).catch(() => null);
    return { asset, meta: toPhotoMeta(asset, info), analysis: pixels && analyseGray(rgbaToGray(pixels), W, H) };
  };
  const found = await workAhead(assets, AT_ONCE, read, { onDone: (done) => onProgress(done, assets.length), stopped });
  for (const photo of found) {
    if (!photo) continue;
    photos.push(photo.meta);
    uris[photo.asset.id] = photo.asset.uri;
    if (photo.analysis) analysis[photo.asset.id] = photo.analysis;
  }
  return { photos, analysis, uris, chosen: assets.length, unchecked: photos.length - Object.keys(analysis).length };
}

/** Dates of all photos on the phone. */
export const libraryShots = async (): Promise<Shot[]> => allShots(library, await ownAlbums());

/** Which of the newest days were away from home, from one photo a day. Kept in memory only. Empty when nothing is known. */
export async function daysAway(shots: Shot[]): Promise<Map<Day, boolean>> {
  if (!phoneModel) return new Map();
  const asked = cluePhotos(shots, CLUE_DAYS);
  const found = new Map((await phoneModel.placesOf([...asked.values()])).map((c) => [c.id, c]));
  return awayDays(
    new Map(
      [...asked].map(([day, id]) => {
        const c = found.get(id);
        return [day, { lat: c?.lat ?? undefined, lon: c?.lon ?? undefined, offset: zoneMinutes(c?.zone) }];
      }),
    ),
  );
}

/** Which of these photos were not deleted since. */
export const photosStillThere = (photos: Saved[]) => stillThere(photos, library);

type Progress = (done: number, total: number) => void;

/** Creates one album per item, copying photos. Each copy is written down at once, so it can always be undone. */
function copyInto(items: AlbumPlanItem[], onProgress: Progress, before?: MadeAlbums): Promise<MadeAlbums> {
  let last = "";
  const onCopy = async (made: MadeAlbums, albumId: string) => {
    if (albumId !== last) await rememberAlbum((last = albumId));
    await saveMade(made);
  };
  return copyAlbums(items, (id, album) => phoneModel!.copyToAlbum(id, album), onCopy, onProgress, before);
}

export interface CreatedAlbums {
  made: MadeAlbums;
  /** Photos that are in the new albums now, counted in Android's own list. */
  there: number;
  moved: number;
  mustCopy: number;
  /** New file addresses of moved photos. */
  uris: Record<string, string>;
}

/** Null when the user did not allow the app to move photos. Nothing has changed then. */
export async function createAlbums(items: AlbumPlanItem[], how: "copy" | "move", onProgress: Progress, before?: MadeAlbums): Promise<CreatedAlbums | null> {
  const went = how === "move" ? await moveAlbums(items, phoneModel!, saveMade, onProgress, before) : null;
  if (how === "move" && !went) return null;
  const old = went?.made ?? before;
  const toCopy = went?.mustCopy ?? items;
  const made = toCopy.length ? await copyInto(toCopy, onProgress, old) : old!;
  // The app skips albums it made itself, because they hold copies. Moved photos are the originals, so they must stay in view.
  if (went?.moved) await forgetAlbums(went.made.names);
  const copied = made.copies.slice(old?.copies.length ?? 0);
  return {
    made,
    there: (went?.moved ?? 0) + (copied.length ? await photosInGallery(copied) : 0),
    moved: went?.moved ?? 0,
    mustCopy: copied.length,
    uris: went?.uris ?? {},
  };
}

/** The app reads these albums again from now on. */
async function forgetAlbums(names: string[]): Promise<void> {
  const albums = await MediaLibrary.getAlbumsAsync();
  await dropOwnAlbums(albums.filter((a) => names.includes(a.title)).map((a) => a.id));
}

/** Asks Android itself, so the app never says "done" about photos that did not arrive. */
export const photosInGallery = (ids: string[]): Promise<number> => phoneModel!.countPhotos(ids, false);
export const photosInTrash = (ids: string[]): Promise<number> => phoneModel!.countPhotos(ids, true);

/** Undo: puts moved photos back in their old folder and moves the copies the app made to the trash. Anything else in the album stays. */
export const undoMade = (made: MadeAlbums) => undoAlbums(made, phoneModel!, (ids) => phoneModel!.trashOwn(ids));

/** Gives taps and the screen a turn in the middle of long work. Not a timer: Android stops those while another app is on screen. */
export async function letOthersRun(): Promise<void> {
  await phoneModel?.battery();
}

export const openGallery = (): Promise<void> => phoneModel!.openGallery();

export const canRemove = phoneModel !== null;

/** Returns the photos that really went to the trash. */
export const removePhotos = (photos: Saved[]): Promise<string[]> =>
  moveToTrash(
    photos.map((p) => p.id),
    (part) => phoneModel?.trash(part) ?? Promise.resolve(false),
    (asked) => photosStillThere(photos.filter((p) => asked.includes(p.id))),
  );
