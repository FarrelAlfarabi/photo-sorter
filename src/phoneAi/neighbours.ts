import { distanceKm } from "../core/places";

export interface Moment {
  takenAt: number;
  lat?: number;
  lon?: number;
}

export interface Placed {
  id: string;
  /** Index of the group, or -1 for Not sure. */
  group: number;
  /** Score per group, in spreads above everyday words. */
  scores: number[];
  /** Missing when the photo has no real date. */
  moment?: Moment;
}

const CLOSE_MS = 5 * 60_000;
const CLOSE_KM = 0.2;
/** The photo itself must nearly fit the group too. */
const NEARLY = 1.4;
/** Share of the photos around it that must be in that group. */
const AGREE = 0.6;

function together(a: Moment, b: Moment): boolean {
  if (Math.abs(a.takenAt - b.takenAt) > CLOSE_MS) return false;
  if (a.lat === undefined || a.lon === undefined || b.lat === undefined || b.lon === undefined) return true;
  return distanceKm(a.lat, a.lon, b.lat, b.lon) <= CLOSE_KM;
}

/** Gives each unclear photo the group of the photos taken around it, if most agree. Returns a group index per photo. */
export function askNeighbours(photos: Placed[]): number[] {
  return photos.map((p) => {
    if (p.group >= 0 || !p.moment) return p.group;
    const around = photos.filter((o) => o !== p && o.moment && together(p.moment!, o.moment));
    const best = p.scores.findIndex(
      (score, g) => score >= NEARLY && around.length > 0 && around.filter((o) => o.group === g).length / around.length >= AGREE,
    );
    return best;
  });
}
