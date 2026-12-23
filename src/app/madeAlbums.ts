/** A photo that was moved, and where it was before. */
export interface Moved {
  id: string;
  /** Such as "DCIM/Camera/". */
  folder: string;
  name: string;
}

/** The albums the app made last, so that Undo works later too. */
export interface MadeAlbums {
  names: string[];
  /** Ids of the copies the app made. Undo touches these and nothing else in the album. */
  copies: string[];
  /** Photos the app moved. Undo puts them back. */
  moved?: Moved[];
}

const isTexts = (x: unknown): x is string[] => Array.isArray(x) && x.every((y) => typeof y === "string");
const isMoved = (x: unknown): x is Moved[] => Array.isArray(x) && x.every((m: Partial<Moved> | null) => isTexts([m?.id, m?.folder, m?.name]));

/** How many photos Undo would touch. */
export const madeCount = (made: MadeAlbums): number => made.copies.length + (made.moved?.length ?? 0);

export function parseMade(stored: string | null): MadeAlbums | null {
  try {
    const { names, copies, moved } = JSON.parse(stored ?? "null") as Partial<MadeAlbums>;
    if (!isTexts(names) || !isTexts(copies) || !(moved === undefined || isMoved(moved))) return null;
    const made = { names, copies, ...(moved && { moved }) };
    return names.length && madeCount(made) ? made : null;
  } catch {
    return null;
  }
}
