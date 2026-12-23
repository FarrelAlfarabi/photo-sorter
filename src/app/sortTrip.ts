import type { CleanupPlan, CutReason } from "../core/cleanup";
import { builtInSort, type Group } from "../core/groups";
import type { PhotoMeta } from "../core/types";
import type { PhonePhoto, PhoneSorter } from "../phoneAi/runSort";
import type { SpeedRun } from "../phoneAi/speed";

export type LeftOut = Record<CutReason | "copy", number>;

export interface SortTripInput {
  request: string;
  photos: PhotoMeta[];
  cleanup: CleanupPlan;
  /** Photo id -> file address on the phone. */
  uris: Record<string, string>;
  /** Null when this build has no model inside. */
  sorter: Pick<PhoneSorter, "sort"> | null;
  tzOffsetMinutes: number;
  onProgress?(done: number, total: number): void;
}

export interface SortTripResult {
  groups: Group[];
  source: "time" | "phone-ai";
  /** How long the phone model took. Missing when it was not needed. */
  speed?: SpeedRun;
  /** Photos the phone could not open. They are in "Not sure". */
  unread: number;
  /** This trip's photos that are in no group: clean up suggestions, and near copies of a photo that is in one. */
  leftOut: LeftOut;
}

/** One trip, one request. Everything happens on the phone. */
export async function sortTrip(inp: SortTripInput): Promise<SortTripResult> {
  const reasons = new Map(inp.cleanup.cuts.map((c) => [c.id, c.reason]));
  const leftOut: LeftOut = { duplicate: 0, blurry: 0, screenshot: 0, copy: 0 };
  const photos = inp.photos.filter((p) => {
    const reason = reasons.get(p.id);
    if (reason) leftOut[reason]++;
    return !reason;
  });

  const byTime = builtInSort(inp.request, photos, inp.tzOffsetMinutes);
  if (byTime) return { groups: byTime, source: "time", unread: 0, leftOut };

  if (!inp.sorter) throw new Error("The phone model is missing from this build.");
  const { groups, copies, speed } = await inp.sorter.sort(
    inp.request,
    photos.map((p) => toPhonePhoto(p, inp.uris[p.id])),
    inp.onProgress,
  );
  return { groups, source: "phone-ai", speed, unread: speed.failed, leftOut: { ...leftOut, copy: copies.length } };
}

/** Shared pictures lose their real date, and Android then gives the date they were saved. So that date is not used. */
function toPhonePhoto(p: PhotoMeta, uri: string): PhonePhoto {
  // Android can give the number of a deleted photo to a new one, and a photo can be edited. The key tells them apart.
  const key = p.changedAt === undefined ? {} : { key: [p.id, p.filename, p.takenAt, p.width, p.height, p.changedAt].join("|") };
  if (p.hasCameraExif === false || p.roughTime) return { id: p.id, uri, ...key };
  const place = p.lat !== undefined && p.lon !== undefined ? { lat: p.lat, lon: p.lon } : {};
  return { id: p.id, uri, ...key, moment: { takenAt: p.takenAt, ...place } };
}

/** One line for the result screen, so photos never vanish without a word. Empty when nothing was left out. */
export function leftOutText(leftOut: LeftOut): string {
  const count = (n: number, word: string, many?: string) => (n ? [`${n} ${n === 1 ? word : (many ?? `${word}s`)}`] : []);
  const parts = [
    ...count(leftOut.duplicate, "duplicate"),
    ...count(leftOut.blurry, "blurry photo"),
    ...count(leftOut.screenshot, "screenshot"),
    ...count(leftOut.copy, "near copy", "near copies"),
  ];
  if (!parts.length) return "";
  const one = Object.values(leftOut).reduce((a, b) => a + b, 0) === 1;
  return `Left out: ${parts.join(", ")}. ${one ? "It is" : "They are"} still on your phone.`;
}
