import type { SavedMoment } from "../core/moments";

const isDay = (x: unknown): boolean => typeof x === "string" && /^\d{4}-\d\d-\d\d$/.test(x);

/** The names and hidden periods the user saved. Broken entries are skipped. */
export function parseMoments(stored: string | null): SavedMoment[] {
  try {
    const value: unknown = JSON.parse(stored ?? "[]");
    return Array.isArray(value) ? value.filter((m) => isDay(m?.from) && isDay(m?.to)) : [];
  } catch {
    return [];
  }
}
