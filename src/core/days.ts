import { tripTitle } from "./albums";
import type { PhotoMeta } from "./types";

export interface DayGroup {
  /** Local calendar day as YYYY-MM-DD. */
  day: string;
  photoIds: string[];
}

/** Photos the user can sort together. */
export interface PhotoSet {
  title: string;
  start: number;
  end: number;
  photoIds: string[];
}

export interface PhotoSets {
  /** Everything the user chose, in one set. Missing when there are no photos. */
  all?: PhotoSet;
  /** The same photos by month, newest first. Empty when there is only one month. */
  months: PhotoSet[];
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** `name` is what the user called these photos. Without one the dates are the title. */
export function photoSets(photos: PhotoMeta[], tzOffsetMinutes: number, name = ""): PhotoSets {
  const sorted = [...photos].sort((a, b) => a.takenAt - b.takenAt);
  if (!sorted.length) return { months: [] };
  const months = new Map<string, PhotoSet>();
  for (const p of sorted) {
    const local = new Date(p.takenAt + tzOffsetMinutes * 60_000);
    const title = `${MONTHS[local.getUTCMonth()]} ${local.getUTCFullYear()}`;
    const month = months.get(title);
    if (month) {
      month.photoIds.push(p.id);
      month.end = p.takenAt;
    } else months.set(title, { title, start: p.takenAt, end: p.takenAt, photoIds: [p.id] });
  }
  const span = { start: sorted[0].takenAt, end: sorted[sorted.length - 1].takenAt };
  return {
    all: { ...span, title: name.trim() || tripTitle(span, tzOffsetMinutes), photoIds: sorted.map((p) => p.id) },
    months: months.size > 1 ? [...months.values()].reverse() : [],
  };
}

export function groupByDay(photos: PhotoMeta[], tzOffsetMinutes: number): DayGroup[] {
  const sorted = [...photos].sort((a, b) => a.takenAt - b.takenAt);
  const days = new Map<string, string[]>();
  for (const p of sorted) {
    const day = new Date(p.takenAt + tzOffsetMinutes * 60_000).toISOString().slice(0, 10);
    const ids = days.get(day);
    if (ids) ids.push(p.id);
    else days.set(day, [p.id]);
  }
  return [...days].map(([day, photoIds]) => ({ day, photoIds }));
}
