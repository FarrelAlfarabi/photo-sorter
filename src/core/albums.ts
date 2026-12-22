import type { Group } from "./groups";
import type { Trip } from "./trips";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const parts = (ms: number, tz: number) => {
  const d = new Date(ms + tz * 60_000);
  return { day: d.getUTCDate(), month: MONTHS[d.getUTCMonth()], year: d.getUTCFullYear() };
};

/** "1 Jun 2026" or "1 to 3 Jun 2026" or "30 Jun to 2 Jul 2026". */
export function tripTitle(trip: Trip, tzOffsetMinutes: number): string {
  const a = parts(trip.start, tzOffsetMinutes);
  const b = parts(trip.end, tzOffsetMinutes);
  if (a.year !== b.year) return `${a.day} ${a.month} ${a.year} to ${b.day} ${b.month} ${b.year}`;
  if (a.month !== b.month) return `${a.day} ${a.month} to ${b.day} ${b.month} ${b.year}`;
  if (a.day !== b.day) return `${a.day} to ${b.day} ${b.month} ${b.year}`;
  return `${a.day} ${a.month} ${a.year}`;
}

/** Android album names are folder names: no / \ : * ? " < > |. */
export function safeAlbumName(name: string): string {
  const clean = name.replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
  return clean || "Album";
}

export interface AlbumPlanItem {
  name: string;
  photoIds: string[];
}

export function albumPlan(tripName: string, groups: Group[], opts: { skip?: string[] } = {}): AlbumPlanItem[] {
  const skip = new Set(opts.skip ?? []);
  const seen = new Map<string, number>();
  const out: AlbumPlanItem[] = [];
  for (const g of groups) {
    if (!g.photoIds.length || skip.has(g.name)) continue;
    let name = safeAlbumName(`${tripName} - ${g.name}`);
    const key = name.toLowerCase();
    const n = (seen.get(key) ?? 0) + 1;
    seen.set(key, n);
    if (n > 1) name = `${name} (${n})`;
    out.push({ name, photoIds: g.photoIds });
  }
  return out;
}

/** What to tell the user after making albums. `photos` was counted in the gallery afterwards. */
export function albumsText(plan: AlbumPlanItem[], albums: number, photos: number): string {
  const wanted = plan.reduce((sum, a) => sum + a.photoIds.length, 0);
  const many = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
  return [
    ...(photos < wanted ? [`Only ${photos} of ${wanted} photos could be copied.`] : []),
    `Your gallery now has ${many(albums, "new album")} with ${many(photos, "photo")}, such as "${plan[0].name}".`,
    "The photos were copied, so the originals are still where they were.",
    "Some gallery apps put new albums further down the list. Tap Undo to remove them.",
  ].join(" ");
}
