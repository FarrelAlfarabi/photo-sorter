import type { Vector } from "./match";
import type { Moment } from "./neighbours";

export interface Look {
  id: string;
  vector: Vector;
  moment?: Moment;
}

/** Looks this much alike: the same shot, whenever it was saved. */
const SAME = 0.95;
/** Within a few minutes, a small step aside or a blink is still the same picture to the user. */
const NEARLY_SAME = 0.9;
const CLOSE_MS = 10 * 60_000;

function isCopy(a: Look, b: Look): boolean {
  let alike = 0;
  for (let i = 0; i < a.vector.length; i++) alike += a.vector[i] * b.vector[i];
  const close = a.moment && b.moment && Math.abs(a.moment.takenAt - b.moment.takenAt) <= CLOSE_MS;
  return alike >= (close ? NEARLY_SAME : SAME);
}

/** Ids of photos that look like an earlier one in the list. So put the best photo first. */
export function nearCopies(photos: Look[]): string[] {
  const kept: Look[] = [];
  const copies: string[] = [];
  for (const p of photos) {
    if (kept.some((k) => isCopy(k, p))) copies.push(p.id);
    else kept.push(p);
  }
  return copies;
}
