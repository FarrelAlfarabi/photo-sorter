/** Free AI descriptions per user per calendar month (UTC). */
export const FREE_PHOTOS_PER_MONTH = 100;
/** Photos one $2.99 trip pack adds. Pack photos never expire. */
export const PACK_PHOTOS = 2000;

export interface Usage {
  /** YYYY-MM the freeUsed count belongs to. */
  month: string;
  freeUsed: number;
  packPhotosLeft: number;
  packsBought: number;
}

export function monthKey(ms: number): string {
  return new Date(ms).toISOString().slice(0, 7);
}

/** Free photos still unused this month. */
export const freeLeft = (u: Usage, month: string): number => (u.month === month ? Math.max(0, FREE_PHOTOS_PER_MONTH - u.freeUsed) : FREE_PHOTOS_PER_MONTH);

export function remaining(u: Usage, month: string): number {
  return freeLeft(u, month) + u.packPhotosLeft;
}

/** Takes up to `ask` photos from the allowance: free ones first, then pack ones. Pure: returns a new Usage. */
export function consumePhotos(u: Usage, ask: number, month: string): { granted: number; usage: Usage } {
  const want = Math.max(0, Math.floor(ask));
  const fromFree = Math.min(want, freeLeft(u, month));
  const fromPack = Math.min(want - fromFree, u.packPhotosLeft);
  const baseFree = u.month === month ? u.freeUsed : 0;
  return {
    granted: fromFree + fromPack,
    usage: { ...u, month, freeUsed: baseFree + fromFree, packPhotosLeft: u.packPhotosLeft - fromPack },
  };
}
