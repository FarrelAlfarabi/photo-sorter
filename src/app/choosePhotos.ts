import { dayRange, type Choice } from "../core/choice";
import { collectPhotos, type Page } from "../core/ownAlbums";
import { newestFirst, whenTaken, type AssetLike } from "../device/convert";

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

export interface Chosen<T> {
  photos: T[];
  /** True when the choice holds more photos than the limit. The newest are kept. */
  more: boolean;
}

/** Only what the user chose, newest first. Whatever is not in here is never opened, sorted or suggested for removal. */
export async function photosFor<T extends LibraryPhoto>(
  choice: Choice,
  library: Library<T>,
  ownAlbums: ReadonlySet<string>,
  limit: number,
): Promise<Chosen<T>> {
  const found = await find(choice, library, ownAlbums, limit + 1);
  const photos = newestFirst(found, limit + 1);
  return { photos: photos.slice(0, limit), more: choice.kind !== "recent" && photos.length > limit };
}

async function find<T extends LibraryPhoto>(choice: Choice, library: Library<T>, own: ReadonlySet<string>, limit: number): Promise<T[]> {
  const collect = (f: Find) => collectPhotos((after) => library.page(f, after), limit, own);
  switch (choice.kind) {
    case "recent":
      // Android lists photos without a capture time last, so ask by file date as well or they would be missed.
      return [...(await collect({ sortBy: "creationTime" })), ...(await collect({ sortBy: "modificationTime" }))];
    case "dates": {
      if (!choice.from || !choice.to) return [];
      const between = dayRange(choice.from, choice.to);
      const guessed = (await undated(library, own)).filter((a) => {
        const { takenAt } = whenTaken(a);
        return takenAt >= between.start && takenAt < between.end;
      });
      return [...(await collect({ sortBy: "creationTime", between })), ...guessed];
    }
    case "albums": {
      const out: T[] = [];
      for (const album of choice.ids) {
        out.push(...(await collect({ sortBy: "creationTime", album })), ...(await collect({ sortBy: "modificationTime", album })));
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
