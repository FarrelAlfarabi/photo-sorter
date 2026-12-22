import type { PhotoMeta } from "../core/types";

/** The few fields we use from expo-media-library's Asset. */
export interface AssetLike {
  id: string;
  filename: string;
  width: number;
  height: number;
  /** 0 when the file has no capture time, as with most pictures from WhatsApp. */
  creationTime: number;
  modificationTime: number;
}

/** The few fields we use from expo-media-library's AssetInfo. */
export interface AssetInfoLike {
  location?: { latitude: number; longitude: number } | null;
  exif?: object | null;
}

/** Noon on the day in names like IMG-20260601-WA0007.jpg. Undefined when the name has no real date. */
function dayInName(filename: string): number | undefined {
  const m = /(?<!\d)(20\d\d)(\d\d)(\d\d)(?!\d)/.exec(filename);
  if (!m) return undefined;
  const [year, month, day] = m.slice(1).map(Number);
  const date = new Date(year, month - 1, day, 12);
  return date.getMonth() === month - 1 && date.getDate() === day ? date.getTime() : undefined;
}

export function whenTaken(asset: AssetLike): { takenAt: number; roughTime?: true } {
  if (asset.creationTime > 0) return { takenAt: asset.creationTime };
  return { takenAt: dayInName(asset.filename) ?? asset.modificationTime, roughTime: true };
}

/** Drops repeats and puts undated photos where they most likely belong. */
export function newestFirst<T extends AssetLike>(assets: T[], limit: number): T[] {
  const unique = [...new Map(assets.map((a) => [a.id, a])).values()];
  return unique.sort((a, b) => whenTaken(b).takenAt - whenTaken(a).takenAt).slice(0, limit);
}

export function toPhotoMeta(asset: AssetLike, info: AssetInfoLike): PhotoMeta {
  return {
    id: asset.id,
    filename: asset.filename,
    width: asset.width,
    height: asset.height,
    ...whenTaken(asset),
    lat: info.location?.latitude,
    lon: info.location?.longitude,
    hasCameraExif: Boolean(info.exif && (info.exif as Record<string, unknown>)["Make"]),
  };
}

/** Standard luma weights (ITU-R BT.601). Input is RGBA bytes, output one brightness per pixel. */
export function rgbaToGray(rgba: Uint8Array): number[] {
  const out: number[] = [];
  for (let i = 0; i + 3 < rgba.length; i += 4) {
    out.push(0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2]);
  }
  return out;
}

export function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
