// Talks to the phone (photo library, image shrinking). Not unit tested: it needs a real device.
// All the decisions live in src/core, src/app and src/phoneAi, which are tested.
import * as MediaLibrary from "expo-media-library/legacy";
import { manipulateAsync, SaveFormat } from "expo-image-manipulator";
import jpeg from "jpeg-js";
import { analyseGray } from "../core/analysis";
import { collectPhotos } from "../core/ownAlbums";
import type { PhotoAnalysis, PhotoMeta } from "../core/types";
import { base64ToBytes, newestFirst, rgbaToGray, toPhotoMeta } from "./convert";
import { loadOwnAlbums, rememberAlbum } from "./storage";

const W = 180;
const H = 160;

export interface ScanResult {
  photos: PhotoMeta[];
  analysis: Record<string, PhotoAnalysis>;
  /** Asset id -> file uri, for thumbnails. */
  uris: Record<string, string>;
}

export async function ensurePermission(): Promise<boolean> {
  const res = await MediaLibrary.requestPermissionsAsync();
  return res.granted;
}

/** The newest photos, without the copies in albums this app made. */
export async function latestAssets(limit: number): Promise<MediaLibrary.Asset[]> {
  const own = new Set(await loadOwnAlbums());
  const newestBy = (time: MediaLibrary.SortByKey) =>
    collectPhotos(
      (after) => MediaLibrary.getAssetsAsync({ first: Math.min(limit, 500), after, mediaType: "photo", sortBy: [[time, false]] }),
      limit,
      own,
    );
  // Android lists photos without a capture time last, so ask by file date as well or they would be missed.
  const { creationTime, modificationTime } = MediaLibrary.SortBy;
  return newestFirst([...(await newestBy(creationTime)), ...(await newestBy(modificationTime))], limit);
}

/** Reads the most recent `limit` photos and works out time, place, hash and sharpness for each. */
export async function scanLibrary(limit: number, onProgress: (done: number, total: number) => void): Promise<ScanResult> {
  const assets = await latestAssets(limit);
  const photos: PhotoMeta[] = [];
  const analysis: Record<string, PhotoAnalysis> = {};
  const uris: Record<string, string> = {};

  let done = 0;
  for (const asset of assets) {
    const info = await MediaLibrary.getAssetInfoAsync(asset);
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
  return { photos, analysis, uris };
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
