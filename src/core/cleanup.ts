import { bitsApart, hashBits, sameDetail, type HashBits } from "./analysis";
import { isSameShot } from "./sameShot";
import { looksLikeScreenshot } from "./screenshots";
import type { PhotoAnalysis, PhotoMeta } from "./types";

export type CutReason = "blurry" | "screenshot" | "duplicate";

export interface Cut {
  id: string;
  reason: CutReason;
  /** For duplicates: the photo we suggest keeping instead. */
  keptId?: string;
}

export interface Burst {
  bestId: string;
  ids: string[];
}

export interface CleanupPlan {
  /** Nothing is deleted by the plan. The user reviews it first. */
  mode: "suggest-only";
  cuts: Cut[];
  bursts: Burst[];
}

/** Copies saved again by a chat app score 0.998 or more, different receipts and chats 0.995 or less. */
const SAME_DETAIL = 0.997;
/** Sharpness below this means there is almost nothing to see. */
const BLUR = 20;
/** Crispness below this means the photo is smeared or out of focus. */
const CRISP = 0.3;
/** Hashes this many bits apart or fewer are copies of one photo, whenever they were taken. */
const MAX_BITS = 3;
/** Shots taken this close together may differ by a small move of the hand, but nothing in them may have changed. */
const BURST_MS = 10_000;

export function buildCleanupPlan(photos: PhotoMeta[], analysis: Record<string, PhotoAnalysis>): CleanupPlan {
  const steps = cleanupSteps(photos, analysis);
  let step = steps.next();
  while (!step.done) step = steps.next();
  return step.value;
}

/** The same, one photo at a time. Gives the number of photos done. Send it true to stop early with what was found so far. */
export function* cleanupSteps(photos: PhotoMeta[], analysis: Record<string, PhotoAnalysis>): Generator<number, CleanupPlan, boolean | void> {
  const cutById = new Map<string, Cut>();
  const candidates: PhotoMeta[] = [];
  for (const p of photos) {
    if (looksLikeScreenshot(p)) cutById.set(p.id, { id: p.id, reason: "screenshot" });
    else if (analysis[p.id]) candidates.push(p);
  }

  const isBlurry = (p: PhotoMeta) =>
    analysis[p.id].sharpness < BLUR || analysis[p.id].crispness < CRISP;
  // Best photo first; each one claims the photos that match it directly. So a cut photo always looks like the kept one.
  const order = new Map(photos.map((p, i) => [p.id, i]));
  const byOrder = (a: { id: string }, b: { id: string }) => order.get(a.id)! - order.get(b.id)!;
  const ranked = [...candidates].sort(
    (a, b) => Number(isBlurry(a)) - Number(isBlurry(b)) || analysis[b.id].sharpness - analysis[a.id].sharpness,
  );
  const bits: HashBits[] = ranked.map((p) => hashBits(analysis[p.id].hash));
  // Plain pictures (sky, receipts, chats) have similar hashes, so the picture itself must always match too.
  const sameShot = (i: number, j: number) => {
    const [a, b] = [ranked[i], ranked[j]];
    const oneBurst = Math.abs(a.takenAt - b.takenAt) <= BURST_MS && !a.roughTime && !b.roughTime;
    const alike = bitsApart(bits[i], bits[j]) <= MAX_BITS;
    if (!oneBurst && !alike) return false;
    const [mine, theirs] = [analysis[a.id].detail, analysis[b.id].detail];
    return (alike && sameDetail(mine, theirs) >= SAME_DETAIL) || (oneBurst && isSameShot(mine, theirs));
  };

  const bursts: Burst[] = [];
  const claimed = new Uint8Array(ranked.length);
  const nearby = pairFinder(ranked, bits);
  const matchesOf = (i: number) => {
    const best = ranked[i];
    const matches: PhotoMeta[] = [];
    for (const j of nearby(i)) {
      if (j <= i || claimed[j] || !sameShot(i, j)) continue;
      claimed[j] = 1;
      matches.push(ranked[j]);
    }
    if (matches.length) {
      bursts.push({ bestId: best.id, ids: [best, ...matches].sort(byOrder).map((p) => p.id) });
      for (const m of matches) cutById.set(m.id, { id: m.id, reason: "duplicate", keptId: best.id });
    } else if (isBlurry(best)) {
      cutById.set(best.id, { id: best.id, reason: "blurry" });
    }
  };
  for (let i = 0; i < ranked.length; i++) {
    if (!claimed[i]) matchesOf(i);
    if (yield i + 1) break;
  }

  return {
    mode: "suggest-only",
    cuts: [...cutById.values()].sort(byOrder),
    bursts: bursts.sort((a, b) => order.get(a.ids[0])! - order.get(b.ids[0])!),
  };
}

/**
 * For each photo, the only ones that can match it, each once: taken seconds apart, or with nearly the same hash.
 * In a whole gallery, comparing every photo with every other one takes far too long.
 */
function pairFinder(photos: PhotoMeta[], bits: HashBits[]): (i: number) => Set<number> {
  // 3 different bits can spoil at most 3 of the 4 parts of a hash, so near hashes always share a part.
  const parts = ([a, b]: HashBits) => [a >>> 16, a & 0xffff, b >>> 16, b & 0xffff];
  const byPart = Array.from({ length: MAX_BITS + 1 }, () => new Map<number, number[]>());
  bits.forEach((hash, i) =>
    parts(hash).forEach((part, k) => {
      const list = byPart[k].get(part);
      if (list) list.push(i);
      else byPart[k].set(part, [i]);
    }),
  );
  const byTime = photos.map((_, i) => i).sort((a, b) => photos[a].takenAt - photos[b].takenAt);
  const spot = new Int32Array(photos.length);
  byTime.forEach((i, at) => (spot[i] = at));

  return (i) => {
    const found = new Set<number>();
    for (const step of [-1, 1]) {
      for (let at = spot[i] + step; at >= 0 && at < byTime.length; at += step) {
        if (Math.abs(photos[byTime[at]].takenAt - photos[i].takenAt) > BURST_MS) break;
        found.add(byTime[at]);
      }
    }
    parts(bits[i]).forEach((part, k) => {
      for (const j of byPart[k].get(part)!) if (bitsApart(bits[i], bits[j]) <= MAX_BITS) found.add(j);
    });
    return found;
  };
}
