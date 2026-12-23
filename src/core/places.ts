import { dayNumber, type Day } from "./choice";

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

/** Everything within this distance counts as the same area. A big city is about this wide. */
const AREA_KM = 30;
/** Further than this from every usual place is away. */
const AWAY_KM = 50;
/** Days between the first and last photo in one area before it counts as home. */
const HOME_SPAN = 14;
/** One stay without leaving could be a long trip, unless it is at least this many days. */
const LONG_STAY = 60;
/** Coming back this many separate times makes a place usual too. */
const USUAL_VISITS = 3;
const VISIT_GAP = 4;
/** Days with a time zone before the most common one counts as usual. */
const ZONE_DAYS = 10;

interface Place {
  lat: number;
  lon: number;
}
const near = (a: Place, b: Place, km: number) => distanceKm(a.lat, a.lon, b.lat, b.lon) <= km;

/** Places where the user normally is, worked out from their own photos and kept only in memory. Empty when unclear. */
function usualPlaces(spots: (Place & { day: number })[]): Place[] {
  const areas = spots.map((spot) => ({
    spot,
    days: [...new Set(spots.filter((o) => near(spot, o, AREA_KM)).map((o) => o.day))].sort((a, b) => a - b),
  }));
  const span = (days: number[]) => days[days.length - 1] - days[0];
  const visits = (days: number[]) => 1 + days.filter((d, i) => i > 0 && d - days[i - 1] > VISIT_GAP).length;

  const home = areas.reduce((best, a) => (a.days.length > (best?.days.length ?? 0) ? a : best), areas[0]);
  if (!home || span(home.days) < HOME_SPAN) return [];
  const [first, last] = [home.days[0], home.days[home.days.length - 1]];
  const cameBack = spots.some((o) => o.day > first && o.day < last && !near(home.spot, o, AWAY_KM));
  if (!cameBack && span(home.days) < LONG_STAY) return [];
  return [home, ...areas.filter((a) => visits(a.days) >= USUAL_VISITS)].map((a) => a.spot);
}

/** What one photo says about where the user was that day. Many photos say nothing. */
export interface Clue {
  lat?: number;
  lon?: number;
  /** Time zone of the camera, in minutes from UTC. */
  offset?: number;
}

/** True for days away from the usual places, or in another time zone. A day is missing when nothing is known about it. */
export function awayDays(clues: ReadonlyMap<Day, Clue>): Map<Day, boolean> {
  const spots = [...clues].flatMap(([day, { lat, lon }]) => (lat === undefined || lon === undefined ? [] : [{ lat, lon, day: dayNumber(day) }]));
  const usual = usualPlaces(spots);

  const zones = new Map<number, number>();
  for (const { offset } of clues.values()) if (offset !== undefined) zones.set(offset, (zones.get(offset) ?? 0) + 1);
  const [zone, days] = [...zones].sort((a, b) => b[1] - a[1])[0] ?? [0, 0];

  const out = new Map<Day, boolean>();
  for (const [day, { lat, lon, offset }] of clues) {
    if (lat !== undefined && lon !== undefined && usual.length) out.set(day, !usual.some((u) => near(u, { lat, lon }, AWAY_KM)));
    else if (offset !== undefined && days >= ZONE_DAYS) out.set(day, offset !== zone);
  }
  return out;
}

/** The time zone as cameras write it: "+07:00". */
export function zoneMinutes(written: string | null | undefined): number | undefined {
  if (written === "Z") return 0;
  const m = /^([+-])([01]\d):([0-5]\d)$/.exec(written ?? "");
  return m ? (m[1] === "-" ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) : undefined;
}
