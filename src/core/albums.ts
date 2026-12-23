import type { Group } from "./groups";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const parts = (ms: number, tz: number) => {
  const d = new Date(ms + tz * 60_000);
  return { day: d.getUTCDate(), month: MONTHS[d.getUTCMonth()], year: d.getUTCFullYear() };
};

/** "1 Jun 2026" or "1 to 3 Jun 2026" or "30 Jun to 2 Jul 2026". */
export function tripTitle(trip: { start: number; end: number }, tzOffsetMinutes: number): string {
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

const many = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const photosIn = (plan: AlbumPlanItem[]) => plan.reduce((sum, a) => sum + a.photoIds.length, 0);

/** Opens the choice between copy and move. `more`: some albums were made already. */
export const createLabel = (plan: AlbumPlanItem[], more: boolean): string =>
  plan.length ? `Create ${many(plan.length, more ? "more album" : "album")}` : "Tick an album first";

/** The last tap says what happens to how many photos. */
export const goLabel = (plan: AlbumPlanItem[], how: "copy" | "move"): string => `${how === "copy" ? "Copy" : "Move"} ${many(photosIn(plan), "photo")}`;

/** Album names for one line of text. */
export const shortList = (names: string[]): string => names.slice(0, 3).join(", ") + (names.length > 3 ? ` and ${names.length - 3} more` : "");

/** What to tell the user after making albums. `photos` was counted in the gallery afterwards. */
export function albumsText(plan: AlbumPlanItem[], albums: number, photos: number, went: { moved: number; mustCopy: number } = { moved: 0, mustCopy: 0 }): string {
  const wanted = photosIn(plan);
  return [
    ...(photos < wanted ? [`Only ${photos} of ${wanted} photos could be ${went.moved ? "moved or copied" : "copied"}.`] : []),
    `Your gallery now has ${many(albums, "new album")} with ${many(photos, "photo")}, such as "${plan[0].name}".`,
    ...(went.moved
      ? [
          `${many(went.moved, "photo")} ${went.moved === 1 ? "was" : "were"} moved out of ${went.moved === 1 ? "its" : "their"} old folder.`,
          ...(went.mustCopy ? [`${many(went.mustCopy, "photo")} ${went.mustCopy === 1 ? "was" : "were"} copied instead, because Android would not let the app put ${went.mustCopy === 1 ? "it" : "them"} back later.`] : []),
        ]
      : ["The photos were copied, so the originals are still where they were."]),
    `Some gallery apps put new albums further down the list. Tap Undo to ${went.moved ? "put everything back" : "remove them"}.`,
  ].join(" ");
}
