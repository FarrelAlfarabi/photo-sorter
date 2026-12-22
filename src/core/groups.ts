import { groupByDay } from "./trips";
import type { PhotoMeta } from "./types";

export interface Group {
  name: string;
  photoIds: string[];
}

export const NOT_SURE = "Not sure";

const BY_DAY = /^\s*((please\s+)?(sort\s+)?by\s+day|day\s+by\s+day|((tolong\s+)?urutkan\s+)?(per\s+hari|harian|berdasarkan\s+hari))\s*$/i;

/** Requests the phone can answer from time alone. Returns null when the pictures must be looked at. */
export function builtInSort(request: string, photos: PhotoMeta[], tzOffsetMinutes: number): Group[] | null {
  if (!BY_DAY.test(request)) return null;
  return groupByDay(photos, tzOffsetMinutes).map((d, i) => ({ name: `Day ${i + 1} (${d.day})`, photoIds: d.photoIds }));
}
