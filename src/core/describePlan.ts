import type { CleanupPlan } from "./cleanup";

export interface Description {
  description: string;
  tags: string[];
}

export interface DescribePlan {
  /** Photos to send to the AI, in input order. */
  toDescribe: string[];
  /** Burst mates that reuse the best shot's description: photo id -> best shot id. */
  borrow: Record<string, string>;
}

/**
 * Decides which photos are worth paying to describe:
 * skip ones already described, skip junk (blurry, screenshots), and describe only the best shot of each burst.
 */
export function planDescriptions(
  photoIds: string[],
  plan: CleanupPlan,
  known: Set<string>,
  opts: { includeJunk?: boolean } = {},
): DescribePlan {
  const borrow: Record<string, string> = {};
  const skip = new Set<string>();
  for (const cut of plan.cuts) {
    if (cut.reason === "duplicate" && cut.keptId) {
      borrow[cut.id] = cut.keptId;
      skip.add(cut.id);
    } else if (!opts.includeJunk) {
      skip.add(cut.id);
    }
  }
  return { toDescribe: photoIds.filter((id) => !skip.has(id) && !known.has(id)), borrow };
}

/** Gives each burst mate the description of its best shot, when that one is known. */
export function fillFromBursts(
  descriptions: Record<string, Description>,
  borrow: Record<string, string>,
): Record<string, Description> {
  const out = { ...descriptions };
  for (const [id, bestId] of Object.entries(borrow)) {
    if (descriptions[bestId] && !out[id]) out[id] = descriptions[bestId];
  }
  return out;
}
