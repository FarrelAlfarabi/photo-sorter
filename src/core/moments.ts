import { tripTitle } from "./albums";
import { dayFromNumber, dayNumber, type Day, type Days } from "./choice";
import { looksLikeScreenshotName } from "./screenshots";

/** What Android's photo list says about one photo. The picture itself is not opened. */
export interface Shot {
  id: string;
  uri: string;
  filename: string;
  takenAt: number;
  /** True when no capture time was saved, as with most pictures from WhatsApp. */
  roughTime?: true;
  day: Day;
}

/** A busy period. The app never says what it was: that is up to the user. */
export interface Moment extends Days {
  /** Every photo on these days, chat pictures and screenshots too. */
  count: number;
  /** True when most days were away from the usual area. */
  away: boolean;
  previews: Shot[];
}

/** What the user said about a period: a name for it, or that it must not be suggested. */
export interface SavedMoment extends Days {
  name?: string;
  hidden?: true;
}

/** "Usual" is the middle day of about four months around it. Quiet days count too. */
const AROUND = 60;
/** A day with this many photos stands out, for someone who takes few. */
const BUSY = 20;
const TIMES_USUAL = 3;
/** Next to a busy day, a calmer day still belongs to the moment. */
const CALM = 5;
const CALM_TIMES_USUAL = 2;
/** One day without photos does not end a moment. */
const MAX_STEP = 2;
/** Away from home fewer photos are enough. */
const AWAY_CALM = 3;
const AWAY_DAYS = 2;
const AWAY_PHOTOS = 10;
const PREVIEWS = 4;

/** Chat pictures have the date they arrived, and screenshots say nothing about where the user was. */
const fromCamera = (s: Shot) => !s.roughTime && !looksLikeScreenshotName(s.filename);

/** For each day from the first photo to the last: the middle number of photos a day around it. */
function usualPerDay(counts: number[]): number[] {
  const wide = 2 * AROUND + 1;
  return counts.map((_, i) => {
    // Near the start and end the window moves inwards. A phone with only a few days on it has quiet days added.
    const start = Math.max(0, Math.min(i - AROUND, counts.length - wide));
    const around = counts.slice(start, start + wide);
    while (around.length < wide) around.push(0);
    return around.sort((a, b) => a - b)[AROUND];
  });
}

/**
 * Busy periods, newest first. Dates alone are enough.
 * `away` only adds: it finds calm days away from home that would not stand out by themselves.
 */
export function findMoments(photos: Shot[], away: ReadonlyMap<Day, boolean> = new Map()): Moment[] {
  const camera = photos.filter(fromCamera);
  if (!camera.length) return [];
  const numbers = camera.map((p) => dayNumber(p.day));
  const first = numbers.reduce((a, b) => Math.min(a, b));
  const last = numbers.reduce((a, b) => Math.max(a, b));
  const counts = Array<number>(last - first + 1).fill(0);
  for (const n of numbers) counts[n - first]++;
  const usual = usualPerDay(counts);
  const isAway = (i: number) => away.get(dayFromNumber(first + i)) === true;

  const runs: number[][] = [];
  for (let i = 0; i < counts.length; i++) {
    if (counts[i] < Math.max(CALM, CALM_TIMES_USUAL * usual[i]) && !(isAway(i) && counts[i] >= AWAY_CALM)) continue;
    const run = runs[runs.length - 1];
    if (run && i - run[run.length - 1] <= MAX_STEP) run.push(i);
    else runs.push([i]);
  }
  return runs
    .filter((run) => {
      const awayRun = run.filter(isAway);
      return (
        run.some((i) => counts[i] >= Math.max(BUSY, TIMES_USUAL * usual[i])) ||
        (awayRun.length >= AWAY_DAYS && awayRun.reduce((sum, i) => sum + counts[i], 0) >= AWAY_PHOTOS)
      );
    })
    .map((run) => ({ from: dayFromNumber(first + run[0]), to: dayFromNumber(first + run[run.length - 1]) }))
    .map((days) => describe(days, photos, away))
    .reverse();
}

function describe({ from, to }: Days, photos: Shot[], away: ReadonlyMap<Day, boolean>): Moment {
  const inside = photosIn(photos, { from, to });
  const known = [...away].filter(([day]) => day >= from && day <= to);
  return {
    from,
    to,
    count: inside.length,
    away: known.length > 0 && known.filter(([, x]) => x).length * 2 > known.length,
    previews: spread(inside, PREVIEWS),
  };
}

/** At most `max` photos from the whole period, in order. Camera photos only, when there are any. */
export function spread(photos: Shot[], max: number): Shot[] {
  const camera = photos.filter(fromCamera);
  const pick = (camera.length ? camera : [...photos]).sort((a, b) => a.takenAt - b.takenAt);
  const count = Math.min(max, pick.length);
  const step = count > 1 ? (pick.length - 1) / (count - 1) : 0;
  return Array.from({ length: count }, (_, i) => pick[Math.round(i * step)]);
}

export const photosIn = (photos: Shot[], { from, to }: Days): Shot[] => photos.filter((p) => p.day >= from && p.day <= to);

/** One camera photo for each of the newest days, to ask where that day was. */
export function cluePhotos(photos: Shot[], days: number): Map<Day, string> {
  const byDay = new Map<Day, Shot[]>();
  for (const p of photos.filter(fromCamera)) {
    const shots = byDay.get(p.day);
    if (shots) shots.push(p);
    else byDay.set(p.day, [p]);
  }
  return new Map(
    [...byDay]
      .sort(([a], [b]) => (a < b ? 1 : -1))
      .slice(0, days)
      .map(([day, shots]) => [day, shots[Math.floor(shots.length / 2)].id]),
  );
}

/** How much of `days` is inside `other`, from 0 to 1. */
function shared(days: Days, other: Days): number {
  const from = Math.max(dayNumber(days.from), dayNumber(other.from));
  const to = Math.min(dayNumber(days.to), dayNumber(other.to));
  return Math.max(0, to - from + 1) / (dayNumber(days.to) - dayNumber(days.from) + 1);
}
const same = (days: Days, other: Days) => shared(days, other) >= 0.5;

/** The suggestions, with what the user said about them before: names and dates kept, hidden ones gone. */
export function momentCards(photos: Shot[], away: ReadonlyMap<Day, boolean>, saved: SavedMoment[]): (Moment & { name?: string })[] {
  const named = saved.filter((m) => !m.hidden).map((m) => ({ ...describe(m, photos, away), name: m.name }));
  const suggested = findMoments(photos, away).filter((m) => !saved.some((x) => same(m, x)));
  return [...named.filter((m) => m.count > 0), ...suggested].sort((a, b) => (a.to < b.to ? 1 : a.to > b.to ? -1 : 0));
}

/** Adds what the user said, in place of what was said before about the same days. */
export const saveMoment = (saved: SavedMoment[], next: SavedMoment): SavedMoment[] => [...saved.filter((m) => !same(m, next)), next];

/** The user's name for it, or else the dates. */
export function momentTitle({ from, to, name }: Days & { name?: string }): string {
  return name?.trim() || tripTitle({ start: dayNumber(from) * 86_400_000, end: dayNumber(to) * 86_400_000 }, 0);
}
