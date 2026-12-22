import { dayRange, type Choice } from "../core/choice";
import { collectPhotos, type Page } from "../core/ownAlbums";
import { looksLikeScreenshot } from "../core/screenshots";
import type { PhotoMeta } from "../core/types";
import { newestFirst, toPhotoMeta, whenTaken, type AssetLike } from "../device/convert";

export interface LibraryPhoto extends AssetLike {
  albumId?: string;
}

export interface Find {
  sortBy: "creationTime" | "modificationTime";
  oldestFirst?: boolean;
  album?: string;
  /** Capture time. Photos without one never match. */
  between?: { start: number; end: number };
}

/** The phone's photo list. It gives names and dates, not the pictures. */
export interface Library<T extends LibraryPhoto = LibraryPhoto> {
  page(find: Find, after?: string): Promise<Page<T>>;
  /** Null when the photo is gone. */
  byId(id: string): Promise<T | null>;
}

const collect = <T extends LibraryPhoto>(library: Library<T>, f: Find, own: ReadonlySet<string>, limit = Infinity) =>
  collectPhotos((after) => library.page(f, after), limit, own);

/** For the screen where the user picks photos by hand. */
export async function newestPhotos<T extends LibraryPhoto>(library: Library<T>, own: ReadonlySet<string>, limit: number): Promise<T[]> {
  // Android lists photos without a capture time last, so ask by file date as well or they would be missed.
  const byTaken = await collect(library, { sortBy: "creationTime" }, own, limit);
  return newestFirst([...byTaken, ...(await collect(library, { sortBy: "modificationTime" }, own, limit))], limit);
}

/** All the photos the user chose, newest first. Whatever is not in here is never sorted or suggested for removal, and its picture is never opened. */
export async function photosFor<T extends LibraryPhoto>(choice: Choice, library: Library<T>, own: ReadonlySet<string>): Promise<T[]> {
  return newestFirst(await find(choice, library, own), Infinity);
}

const localDay = (ms: number) => new Date(ms).toDateString();

/**
 * One photo from each day on which no chosen photo was taken, nearest days first, to learn where the user normally is.
 * Only their date and place are read. The pictures stay closed.
 */
export async function daysAround<T extends LibraryPhoto>(chosen: number[], library: Library<T>, own: ReadonlySet<string>, limit: number): Promise<T[]> {
  if (!chosen.length) return [];
  const times = [...chosen].sort((a, b) => a - b);
  const [first, last] = [times[0], times[times.length - 1]];
  const away = (a: T) => Math.max(first - a.creationTime, a.creationTime - last, 0);
  const days = new Set(times.map(localDay));
  return (await collect(library, { sortBy: "creationTime" }, own))
    .filter((a) => a.creationTime > 0 && !looksLikeScreenshot(toPhotoMeta(a, {})))
    .sort((a, b) => away(a) - away(b))
    .filter((a) => !days.has(localDay(a.creationTime)) && days.add(localDay(a.creationTime)))
    .slice(0, limit);
}

export type Saved = Pick<PhotoMeta, "id" | "filename" | "takenAt">;

/**
 * Which of these photos were not deleted. Reads the list only, newest first, and stops when it has them all.
 * Android can give the number of a deleted photo to another one, so the name and date must match too.
 */
export async function stillThere(photos: Saved[], library: Library): Promise<Set<string>> {
  const missing = new Map(photos.map((p) => [p.id, p]));
  const there = new Set<string>();
  let after: string | undefined;
  while (missing.size) {
    const page = await library.page({ sortBy: "creationTime" }, after);
    for (const asset of page.assets) {
      const saved = missing.get(asset.id);
      if (!saved) continue;
      missing.delete(asset.id);
      if (saved.filename === asset.filename && saved.takenAt === whenTaken(asset).takenAt) there.add(asset.id);
    }
    if (!page.hasNextPage || !page.assets.length) break;
    after = page.endCursor;
  }
  return there;
}

async function find<T extends LibraryPhoto>(choice: Choice, library: Library<T>, own: ReadonlySet<string>): Promise<T[]> {
  switch (choice.kind) {
    case "dates": {
      const between = dayRange(choice.from, choice.to);
      const guessed = (await undated(library, own)).filter((a) => {
        const { takenAt } = whenTaken(a);
        return takenAt >= between.start && takenAt < between.end;
      });
      return [...(await collect(library, { sortBy: "creationTime", between }, own)), ...guessed];
    }
    case "albums": {
      const out: T[] = [];
      for (const album of choice.ids) {
        out.push(...(await collect(library, { sortBy: "creationTime", album }, own)));
      }
      return out;
    }
    case "picked": {
      const out = await Promise.all(choice.ids.map((id) => library.byId(id)));
      return out.filter((a) => a !== null);
    }
  }
}

/** Photos without a capture time. They come first when the oldest are asked for first. */
async function undated<T extends LibraryPhoto>(library: Library<T>, own: ReadonlySet<string>): Promise<T[]> {
  const out: T[] = [];
  let after: string | undefined;
  for (;;) {
    const page = await library.page({ sortBy: "creationTime", oldestFirst: true }, after);
    const hits = page.assets.filter((a) => !(a.creationTime > 0));
    out.push(...hits.filter((a) => !a.albumId || !own.has(a.albumId)));
    if (hits.length < page.assets.length || !page.hasNextPage || !page.assets.length) return out;
    after = page.endCursor;
  }
}
