import { tripTitle } from "./albums";
import { looksLikeScreenshot } from "./screenshots";
import type { PhotoMeta } from "./types";

export interface Trip {
  start: number;
  end: number;
  photoIds: string[];
}

export interface DayGroup {
  /** Local calendar day as YYYY-MM-DD. */
  day: string;
  photoIds: string[];
}

const EARTH_RADIUS_KM = 6371;
const toRad = (deg: number) => (deg * Math.PI) / 180;

/** Straight-line distance over the earth's surface (haversine). */
export function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(a));
}

const HOUR = 3600_000;
const DAY = 24 * HOUR;
/** Everything within this distance counts as the same area. A big city is about this wide. */
const AREA_KM = 30;
/** Further than this from every usual place is away. */
const AWAY_KM = 50;
/** Photos must show the user in one area over at least this long before it counts as home. */
const HOME_SPAN = 14 * DAY;
/** One stay without leaving could be a long trip, unless it is at least this long. */
const LONG_STAY = 60 * DAY;
/** Coming back this many separate times makes a place usual too. */
const USUAL_VISITS = 3;
const VISIT_GAP = 4 * DAY;
/** A trip is this long and has this many photos taken away. */
const MIN_AWAY = 6 * HOUR;
const MIN_PHOTOS = 5;

interface Place {
  lat: number;
  lon: number;
}
const near = (a: Place, b: Place, km: number) => distanceKm(a.lat, a.lon, b.lat, b.lon) <= km;

/** Places where the user normally is, worked out from their own photos and kept only in memory. Empty when unclear. */
function usualPlaces(located: (PhotoMeta & Place)[]): Place[] {
  // One entry per day and spot (about 10 km) keeps this quick for thousands of photos.
  const seen = new Map<string, Place & { day: number }>();
  for (const p of located) {
    const day = Math.floor(p.takenAt / DAY);
    const key = `${day} ${p.lat.toFixed(1)} ${p.lon.toFixed(1)}`;
    if (!seen.has(key)) seen.set(key, { lat: p.lat, lon: p.lon, day });
  }
  const spots = [...seen.values()];
  const areas = spots.map((spot) => ({
    spot,
    days: [...new Set(spots.filter((o) => near(spot, o, AREA_KM)).map((o) => o.day))].sort((a, b) => a - b),
  }));
  const span = (days: number[]) => (days[days.length - 1] - days[0]) * DAY;
  const visits = (days: number[]) => 1 + days.filter((d, i) => i > 0 && (d - days[i - 1]) * DAY > VISIT_GAP).length;

  const home = areas.reduce((best, a) => (a.days.length > (best?.days.length ?? 0) ? a : best), areas[0]);
  if (!home || span(home.days) < HOME_SPAN) return [];
  const [first, last] = [home.days[0], home.days[home.days.length - 1]];
  const cameBack = spots.some((o) => o.day > first && o.day < last && !near(home.spot, o, AWAY_KM));
  if (!cameBack && span(home.days) < LONG_STAY) return [];
  return [home, ...areas.filter((a) => visits(a.days) >= USUAL_VISITS)].map((a) => a.spot);
}

/** A photo from this phone's camera with a real time. Screenshots and saved pictures say nothing about where the user was. */
const fromCamera = (p: PhotoMeta) => p.hasCameraExif !== false && !p.roughTime && !looksLikeScreenshot(p);
const hasPlace = (p: PhotoMeta): p is PhotoMeta & Place => p.lat !== undefined && p.lon !== undefined;

/**
 * Times the user was clearly away from their usual places. Without saved places nothing is a trip: we do not guess.
 * `others` are photos the user did not choose. They only help to learn the usual places and never end up in a trip.
 */
export function findTrips(photos: PhotoMeta[], others: PhotoMeta[] = []): Trip[] {
  const camera = photos.filter(fromCamera).sort((a, b) => a.takenAt - b.takenAt);
  const located = camera.filter(hasPlace);
  const usual = usualPlaces([...located, ...others.filter(fromCamera).filter(hasPlace)]);
  if (!usual.length) return [];

  const runs: PhotoMeta[][] = [];
  let run: PhotoMeta[] | null = null;
  for (const p of located) {
    if (usual.some((u) => near(u, p, AWAY_KM))) run = null;
    else if (run && p.takenAt - run[run.length - 1].takenAt <= VISIT_GAP) run.push(p);
    else runs.push((run = [p]));
  }
  return runs.flatMap((away) => {
    const start = away[0].takenAt;
    const end = away[away.length - 1].takenAt;
    if (away.length < MIN_PHOTOS || end - start < MIN_AWAY) return [];
    return [{ start, end, photoIds: camera.filter((p) => p.takenAt >= start && p.takenAt <= end).map((p) => p.id) }];
  });
}

/** Photos the user can sort together. */
export interface PhotoSet extends Trip {
  title: string;
}

export interface PhotoSets {
  /** Everything the user chose, in one set. */
  all?: PhotoSet;
  /** Newest first, like `everyday`. */
  trips: PhotoSet[];
  /** The rest, by month. */
  everyday: PhotoSet[];
  /** False when no photo has a place, so trips cannot be found. */
  hasPlaces: boolean;
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export function photoSets(
  photos: PhotoMeta[],
  notTrips: { start: number; end: number }[],
  tzOffsetMinutes: number,
  others: PhotoMeta[] = [],
): PhotoSets {
  const sorted = [...photos].sort((a, b) => a.takenAt - b.takenAt);
  const rejected = (t: Trip) => notTrips.some((n) => n.start <= t.end && t.start <= n.end);
  const trips = findTrips(sorted, others)
    .filter((t) => !rejected(t))
    .map((t) => ({ ...t, title: tripTitle(t, tzOffsetMinutes) }))
    .reverse();

  const inTrip = new Set(trips.flatMap((t) => t.photoIds));
  const months = new Map<string, PhotoSet>();
  for (const p of sorted) {
    if (inTrip.has(p.id)) continue;
    const local = new Date(p.takenAt + tzOffsetMinutes * 60_000);
    const title = `${MONTHS[local.getUTCMonth()]} ${local.getUTCFullYear()}`;
    const month = months.get(title);
    if (month) {
      month.photoIds.push(p.id);
      month.end = p.takenAt;
    } else months.set(title, { title, start: p.takenAt, end: p.takenAt, photoIds: [p.id] });
  }
  const everyday = [...months.values()].reverse();
  const hasPlaces = photos.some(hasPlace);
  if (!sorted.length) return { trips, everyday, hasPlaces };

  const whole = { start: sorted[0].takenAt, end: sorted[sorted.length - 1].takenAt, photoIds: sorted.map((p) => p.id) };
  const all = { ...whole, title: tripTitle(whole, tzOffsetMinutes) };
  // One month and nothing else would be the same photos twice.
  return { all, trips, everyday: trips.length || everyday.length > 1 ? everyday : [], hasPlaces };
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
