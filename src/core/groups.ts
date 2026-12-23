import { groupByDay } from "./days";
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

/** The groups after the user moves photos. `order` is the group names as typed; Not sure always comes last. */
export function movePhotos(groups: Group[], photoIds: string[], to: string, order: string[]): Group[] {
  const place = (name: string) => (order.includes(name) ? order.indexOf(name) : order.length);
  const all = groups.some((g) => g.name === to) ? groups : [...groups, { name: to, photoIds: [] }];
  const moved = new Set(photoIds);
  return all
    .map((g) => {
      const others = g.photoIds.filter((id) => !moved.has(id));
      return { name: g.name, photoIds: g.name === to ? [...others, ...photoIds] : others };
    })
    .filter((g) => g.photoIds.length)
    .sort((a, b) => place(a.name) - place(b.name));
}
