/** The albums the app made last, so that Undo works later too. */
export interface MadeAlbums {
  names: string[];
  /** Ids of the copies the app made. Undo touches these and nothing else in the album. */
  copies: string[];
}

const isTexts = (x: unknown): x is string[] => Array.isArray(x) && x.length > 0 && x.every((y) => typeof y === "string");

export function parseMade(stored: string | null): MadeAlbums | null {
  try {
    const value = JSON.parse(stored ?? "null") as Partial<MadeAlbums> | null;
    return isTexts(value?.names) && isTexts(value.copies) ? { names: value.names, copies: value.copies } : null;
  } catch {
    return null;
  }
}
