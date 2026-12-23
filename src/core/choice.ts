
/** A calendar day on this phone, as YYYY-MM-DD. */
export type Day = string;

export interface Days {
  from: Day;
  to: Day;
}

/** Which photos the user lets the app scan. "all" is only for finding junk. */
export type Choice = { kind: "all" } | ({ kind: "dates" } & Days) | { kind: "albums"; ids: string[] } | { kind: "picked"; ids: string[] };

export function toDay(ms: number): Day {
  const d = new Date(ms);
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
}

/** Days since 1970, to count days without clock changes getting in the way. */
export const dayNumber = (day: Day): number => Date.parse(`${day}T00:00:00Z`) / 86_400_000;
export const dayFromNumber = (n: number): Day => new Date(n * 86_400_000).toISOString().slice(0, 10);

const midnight = (day: Day, plusDays = 0) => {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d + plusDays).getTime();
};

/** From the start of the first day up to, not including, the day after the last. */
export const dayRange = (from: Day, to: Day) => ({ start: midnight(from), end: midnight(to, 1) });

export function lastDays(count: number, now: number): Days {
  const d = new Date(now);
  return { from: toDay(new Date(d.getFullYear(), d.getMonth(), d.getDate() - count + 1).getTime()), to: toDay(now) };
}

/** Changes one end. The other end moves along when the two would cross. */
export function setDay(days: Days, end: keyof Days, day: Day): Days {
  const next = { ...days, [end]: day };
  return next.from > next.to ? { from: day, to: day } : next;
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

export const isReady = (c: Choice): boolean => c.kind === "all" || c.kind === "dates" || c.ids.length > 0;

const many = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function chosenText(c: Extract<Choice, { ids: string[] }>): string {
  if (c.kind === "albums") return c.ids.length ? `${many(c.ids.length, "album")}.` : "Tap the albums to scan.";
  return c.ids.length ? `${many(c.ids.length, "photo")} you picked.` : "No photos picked yet.";
}

export interface Found {
  count: number;
  /** Photos without a date taken. */
  guessedDates: number;
}

/** What a scan will take, before it starts. */
export function scanText({ count, guessedDates }: Found, msPerPhoto: number): string {
  if (!count) return "No photos found.";
  const seconds = (count * msPerPhoto) / 1000;
  const time =
    seconds < 10 ? "a few seconds" : seconds < 90 ? `about ${Math.round(seconds / 10) * 10} seconds` : `about ${many(Math.ceil(seconds / 60), "minute")}`;
  const one = guessedDates === 1;
  const dates = guessedDates
    ? ` ${guessedDates} ${one ? "has" : "have"} no date taken, so the day in ${one ? "its" : "their"} name or ${one ? "its" : "their"} file date is used.`
    : "";
  return `${many(count, "photo")}, ${time} to scan.${dates}`;
}
