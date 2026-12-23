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

export interface CleanupOptions {
  /** Sharpness below this means there is almost nothing to see. */
  blurThreshold?: number;
  /** Crispness below this means the photo is smeared or out of focus. */
  crispThreshold?: number;
  /** Hashes this many bits apart or fewer are copies of one photo, whenever they were taken. */
  maxHashDistance?: number;
  /** Shots taken this close together may differ by a small move of the hand, but nothing in them may have changed. */
  burstSeconds?: number;
}

/** Copies saved again by a chat app score 0.998 or more, different receipts and chats 0.995 or less. */
const SAME_DETAIL = 0.997;

export function buildCleanupPlan(
  photos: PhotoMeta[],
  analysis: Record<string, PhotoAnalysis>,
  opts: CleanupOptions = {},
): CleanupPlan {
  const blurThreshold = opts.blurThreshold ?? 20;
  const crispThreshold = opts.crispThreshold ?? 0.3;
  const maxDistance = opts.maxHashDistance ?? 3;
  const burstMs = (opts.burstSeconds ?? 10) * 1000;

  const cutById = new Map<string, Cut>();
  const candidates: PhotoMeta[] = [];
  for (const p of photos) {
    if (looksLikeScreenshot(p)) cutById.set(p.id, { id: p.id, reason: "screenshot" });
    else if (analysis[p.id]) candidates.push(p);
  }

  const isBlurry = (p: PhotoMeta) =>
    analysis[p.id].sharpness < blurThreshold || analysis[p.id].crispness < crispThreshold;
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
    const oneBurst = Math.abs(a.takenAt - b.takenAt) <= burstMs && !a.roughTime && !b.roughTime;
    const alike = bitsApart(bits[i], bits[j]) <= maxDistance;
    if (!oneBurst && !alike) return false;
    const [mine, theirs] = [analysis[a.id].detail, analysis[b.id].detail];
    return (alike && sameDetail(mine, theirs) >= SAME_DETAIL) || (oneBurst && isSameShot(mine, theirs));
  };

  const bursts: Burst[] = [];
  const claimed = new Uint8Array(ranked.length);
  // Compares every pair, so nothing slow may go in the inner loop.
  ranked.forEach((best, i) => {
    if (claimed[i]) return;
    const matches: PhotoMeta[] = [];
    for (let j = i + 1; j < ranked.length; j++) {
      if (claimed[j] || !sameShot(i, j)) continue;
      claimed[j] = 1;
      matches.push(ranked[j]);
    }
    if (matches.length) {
      bursts.push({ bestId: best.id, ids: [best, ...matches].sort(byOrder).map((p) => p.id) });
      for (const m of matches) cutById.set(m.id, { id: m.id, reason: "duplicate", keptId: best.id });
    } else if (isBlurry(best)) {
      cutById.set(best.id, { id: best.id, reason: "blurry" });
    }
  });

  return {
    mode: "suggest-only",
    cuts: [...cutById.values()].sort(byOrder),
    bursts: bursts.sort((a, b) => order.get(a.ids[0])! - order.get(b.ids[0])!),
  };
}
