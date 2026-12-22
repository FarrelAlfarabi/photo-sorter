export interface Page<T> {
  assets: T[];
  endCursor: string;
  hasNextPage: boolean;
}

/**
 * Reads photos page by page until `limit` is reached, skipping copies inside albums this app made.
 * Without this, a second scan would call every album copy a duplicate of its original.
 */
export async function collectPhotos<T extends { albumId?: string }>(
  readPage: (after?: string) => Promise<Page<T>>,
  limit: number,
  ownAlbums: ReadonlySet<string>,
): Promise<T[]> {
  const out: T[] = [];
  let after: string | undefined;
  while (out.length < limit) {
    const page = await readPage(after);
    out.push(...page.assets.filter((a) => !a.albumId || !ownAlbums.has(a.albumId)));
    if (!page.hasNextPage || !page.assets.length) break;
    after = page.endCursor;
  }
  return out.slice(0, limit);
}

export const addAlbums = (known: string[], made: string[]): string[] => [...new Set([...known, ...made])];

export function parseAlbumIds(stored: string | null): string[] {
  try {
    const value: unknown = JSON.parse(stored ?? "[]");
    return Array.isArray(value) ? value.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}
