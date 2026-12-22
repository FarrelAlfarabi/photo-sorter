// Talks to the phone (photo library, image shrinking). Not unit tested: it needs a real device.
// All the decisions live in src/core, src/app and src/phoneAi, which are tested.
import * as MediaLibrary from "expo-media-library/legacy";
import { manipulateAsync, SaveFormat } from "expo-image-manipulator";
import jpeg from "jpeg-js";
import { analyseGray } from "../core/analysis";
import { photosFor, type Chosen, type Library } from "../app/choosePhotos";
import type { Choice } from "../core/choice";
import type { PhotoAnalysis, PhotoMeta } from "../core/types";
import { base64ToBytes, rgbaToGray, toPhotoMeta } from "./convert";
import { loadOwnAlbums, rememberAlbum } from "./storage";

const W = 180;
const H = 160;
const PAGE = 500;

export interface ScanResult {
  photos: PhotoMeta[];
  analysis: Record<string, PhotoAnalysis>;
  /** Asset id -> file uri, for thumbnails. */
  uris: Record<string, string>;
  /** True when the choice held more photos than the limit. */
  more: boolean;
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

export async function chosenAssets(choice: Choice, limit: number): Promise<Chosen<MediaLibrary.Asset>> {
  return photosFor(choice, library, new Set(await loadOwnAlbums()), limit);
}

export interface AlbumInfo {
  id: string;
  title: string;
  count: number;
}

/** Albums with photos in them, biggest first, without the ones this app made. */
export async function photoAlbums(): Promise<AlbumInfo[]> {
  const own = new Set(await loadOwnAlbums());
  const out: AlbumInfo[] = [];
  for (const { id, title } of await MediaLibrary.getAlbumsAsync()) {
    if (own.has(id)) continue;
    // Android's own count also has videos and music in it.
    const { totalCount } = await MediaLibrary.getAssetsAsync({ album: id, mediaType: "photo", first: 1 });
    if (totalCount) out.push({ id, title, count: totalCount });
  }
  return out.sort((a, b) => b.count - a.count);
}

/** Reads the chosen photos, and no others, and works out time, place, hash and sharpness for each. */
export async function scanLibrary(choice: Choice, limit: number, onProgress: (done: number, total: number) => void): Promise<ScanResult> {
  const { photos: assets, more } = await chosenAssets(choice, limit);
  const photos: PhotoMeta[] = [];
  const analysis: Record<string, PhotoAnalysis> = {};
  const uris: Record<string, string> = {};

  let done = 0;
  for (const asset of assets) {
    const info = await photoInfo(asset.id);
    if (!info) {
      onProgress(++done, assets.length);
      continue; // Deleted while the scan was running.
    }
    photos.push(toPhotoMeta(asset, info));
    uris[asset.id] = asset.uri;
    try {
      const small = await manipulateAsync(info.localUri ?? asset.uri, [{ resize: { width: W, height: H } }], {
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
  return { photos, analysis, uris, more };
}

/** Creates one album per item, copying (never moving) photos. Returns album ids so the user can undo. */
export async function createAlbums(items: { name: string; photoIds: string[] }[]): Promise<string[]> {
  const ids: string[] = [];
  for (const item of items) {
    const [first, ...rest] = item.photoIds;
    if (!first) continue;
    const album = await MediaLibrary.createAlbumAsync(item.name, first, true);
    await rememberAlbum(album.id);
    if (rest.length) await MediaLibrary.addAssetsToAlbumAsync(rest, album, true);
    ids.push(album.id);
  }
  return ids;
}

/** Undo: removes the albums the app made. On Android this deletes the copies inside them; originals stay. */
export async function removeAlbums(albumIds: string[]): Promise<boolean> {
  if (!albumIds.length) return true;
  return MediaLibrary.deleteAlbumsAsync(albumIds, false);
}

/** Android asks the user to confirm. Returns false if they decline. */
export async function deletePhotos(assetIds: string[]): Promise<boolean> {
  return MediaLibrary.deleteAssetsAsync(assetIds);
}
