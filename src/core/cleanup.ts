import { hammingDistance } from "./analysis";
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
  /** A looser limit for shots taken within `burstSeconds` of each other. */
  maxBurstDistance?: number;
  burstSeconds?: number;
}

export function buildCleanupPlan(
  photos: PhotoMeta[],
  analysis: Record<string, PhotoAnalysis>,
  opts: CleanupOptions = {},
): CleanupPlan {
  const blurThreshold = opts.blurThreshold ?? 20;
  const crispThreshold = opts.crispThreshold ?? 0.3;
  const maxDistance = opts.maxHashDistance ?? 3;
  const maxBurstDistance = opts.maxBurstDistance ?? 12;
  const burstMs = (opts.burstSeconds ?? 10) * 1000;

  const cutById = new Map<string, Cut>();
  const candidates: PhotoMeta[] = [];
  for (const p of photos) {
    if (looksLikeScreenshot(p)) cutById.set(p.id, { id: p.id, reason: "screenshot" });
    else if (analysis[p.id]) candidates.push(p);
  }

  const isBlurry = (p: PhotoMeta) =>
    analysis[p.id].sharpness < blurThreshold || analysis[p.id].crispness < crispThreshold;
  // Plain pictures (sky, sunset, night) have similar hashes, so a loose match only counts within one burst.
  const sameShot = (a: PhotoMeta, b: PhotoMeta) => {
    const oneBurst = !a.roughTime && !b.roughTime && Math.abs(a.takenAt - b.takenAt) <= burstMs;
    const limit = oneBurst ? maxBurstDistance : maxDistance;
    return hammingDistance(analysis[a.id].hash, analysis[b.id].hash) <= limit;
  };

  // Best photo first; each one claims the photos that match it directly. So a cut photo always looks like the kept one.
  // Pairwise is fine for a demo (a few thousand photos).
  const order = new Map(photos.map((p, i) => [p.id, i]));
  const byOrder = (a: { id: string }, b: { id: string }) => order.get(a.id)! - order.get(b.id)!;
  let left = [...candidates].sort(
    (a, b) => Number(isBlurry(a)) - Number(isBlurry(b)) || analysis[b.id].sharpness - analysis[a.id].sharpness,
  );
  const bursts: Burst[] = [];
  while (left.length) {
    const [best, ...rest] = left;
    const matches = rest.filter((p) => sameShot(best, p));
    if (matches.length) {
      bursts.push({ bestId: best.id, ids: [best, ...matches].sort(byOrder).map((p) => p.id) });
      for (const m of matches) cutById.set(m.id, { id: m.id, reason: "duplicate", keptId: best.id });
    } else if (isBlurry(best)) {
      cutById.set(best.id, { id: best.id, reason: "blurry" });
    }
    const claimed = new Set(matches);
    left = rest.filter((p) => !claimed.has(p));
  }

  return {
    mode: "suggest-only",
    cuts: [...cutById.values()].sort(byOrder),
    bursts: bursts.sort((a, b) => order.get(a.ids[0])! - order.get(b.ids[0])!),
  };
}
