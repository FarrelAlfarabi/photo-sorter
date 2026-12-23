import type { CleanupPlan, CutReason } from "./cleanup";
import { reviewSections, type Kept } from "./review";
import type { PhotoMeta } from "./types";

// Finding junk in the whole gallery. A review works with the photos that are unticked, so "nothing ticked" is all of them.

export const nothingTicked = (plan: CleanupPlan): Kept => new Set(plan.cuts.map((c) => c.id));

export function tickAll(plan: CleanupPlan, kept: Kept, reason: CutReason, tick: boolean): Kept {
  const next = new Set(kept);
  for (const c of plan.cuts) {
    if (c.reason !== reason) continue;
    if (tick) next.delete(c.id);
    else next.add(c.id);
  }
  return next;
}

export const junkCounts = (plan: CleanupPlan, kept: Kept): { reason: CutReason; count: number; ticked: number }[] =>
  reviewSections(plan).map(({ reason, ids }) => ({ reason, count: ids.length, ticked: ids.filter((id) => !kept.has(id)).length }));

/** Null means every kind. */
export const onlyReason = (plan: CleanupPlan, reason: CutReason | null): CleanupPlan =>
  reason ? { ...plan, cuts: plan.cuts.filter((c) => c.reason === reason) } : plan;

/** What is needed to show and remove the junk. The rest of the gallery is not written down. */
export function junkOnly<S extends { photos: PhotoMeta[]; uris: Record<string, string>; plan: CleanupPlan }>(scan: S): S {
  const needed = new Set(scan.plan.cuts.flatMap((c) => (c.keptId ? [c.id, c.keptId] : [c.id])));
  const photos = scan.photos.filter((p) => needed.has(p.id));
  return { ...scan, photos, uris: Object.fromEntries(photos.map((p) => [p.id, scan.uris[p.id]])) };
}

export function junkFound(plan: CleanupPlan, looked: number): string {
  const n = plan.cuts.length;
  return `Looked at ${looked} photo${looked === 1 ? "" : "s"} and found ${n ? `${n} that may be` : "no"} junk.`;
}
