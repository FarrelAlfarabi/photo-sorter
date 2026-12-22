import { tripTitle } from "./albums";
import { groupIntoTrips, type Trip } from "./trips";
import type { PhotoMeta } from "./types";

/** A calendar day on this phone, as YYYY-MM-DD. */
export type Day = string;

export interface Days {
  from?: Day;
  to?: Day;
}

/** Which photos the user lets the app scan. */
export type Choice =
  | { kind: "recent" }
  | ({ kind: "dates" } & Days)
  | { kind: "albums"; ids: string[] }
  | { kind: "picked"; ids: string[] };

export const RECENT: Choice = { kind: "recent" };

export function toDay(ms: number): Day {
  const d = new Date(ms);
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
}

const midnight = (day: Day, plusDays = 0) => {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d + plusDays).getTime();
};

/** From the start of the first day up to, not including, the day after the last. */
export const dayRange = (from: Day, to: Day) => ({ start: midnight(from), end: midnight(to, 1) });

/** First tap sets one day, second tap makes it a range, third tap starts over. */
export function pickDay({ from, to }: Days, day: Day): Days {
  if (!from || !to || from !== to) return { from: day, to: day };
  return day < from ? { from: day, to: from } : { from, to: day };
}

/** The days of a month (0 = January), with blanks so that every row starts on Monday. */
export function calendar(year: number, month: number): (Day | null)[] {
  const blanks = (new Date(year, month, 1).getDay() + 6) % 7;
  const count = new Date(year, month + 1, 0).getDate();
  return [
    ...Array<null>(blanks).fill(null),
    ...Array.from({ length: count }, (_, i) => toDay(new Date(year, month, i + 1).getTime())),
  ];
}

export function isReady(c: Choice): boolean {
  if (c.kind === "recent") return true;
  return c.kind === "dates" ? Boolean(c.from && c.to) : c.ids.length > 0;
}

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function chosenText(c: Choice, recentLimit: number): string {
  switch (c.kind) {
    case "recent":
      return `Your latest ${recentLimit} photos.`;
    case "dates": {
      if (!c.from || !c.to) return "Tap the first day, then the last day.";
      const { start, end } = dayRange(c.from, c.to);
      const tz = (ms: number) => ms - new Date(ms).getTimezoneOffset() * 60_000;
      return `Photos from ${tripTitle({ start: tz(start), end: tz(end - 1), photoIds: [] }, 0)}.`;
    }
    case "albums":
      return c.ids.length ? `${count(c.ids.length, "album")}.` : "Tap the albums to scan.";
    case "picked":
      return c.ids.length ? `${count(c.ids.length, "photo")} you picked.` : "No photos picked yet.";
  }
}

export interface SortableTrip extends Trip {
  /** True for the one entry that holds all chosen photos. */
  everything?: true;
}

const MIN_TRIP = 5;

/** What the user can sort. Small trips are only hidden when the user did not choose the photos. */
export function sortableTrips(photos: PhotoMeta[], choice: Choice): SortableTrip[] {
  const trips = groupIntoTrips(photos);
  if (choice.kind === "recent") return trips.filter((t) => t.photoIds.length >= MIN_TRIP);
  if (trips.length < 2) return trips;
  return [
    { start: trips[0].start, end: trips[trips.length - 1].end, photoIds: trips.flatMap((t) => t.photoIds), everything: true },
    ...trips,
  ];
}
