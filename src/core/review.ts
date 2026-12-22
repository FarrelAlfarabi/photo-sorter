import type { CleanupPlan, CutReason } from "./cleanup";

/** Photos the user unticked on the review screen. They are kept. */
export type Kept = ReadonlySet<string>;

export function toggleKept(kept: Kept, id: string): Kept {
  const next = new Set(kept);
  if (!next.delete(id)) next.add(id);
  return next;
}

/** The plan with only the photos that stay ticked. Kept photos count as normal photos again. */
export function withoutKept(plan: CleanupPlan, kept: Kept): CleanupPlan {
  return {
    ...plan,
    cuts: plan.cuts.filter((c) => !kept.has(c.id)),
    bursts: plan.bursts
      .map((b) => ({ ...b, ids: b.ids.filter((id) => !kept.has(id)) }))
      .filter((b) => b.ids.length > 1),
  };
}

const ORDER: CutReason[] = ["blurry", "screenshot", "duplicate"];

/** Every suggested photo, by reason. Never shortened: the user must see each photo that could be deleted. */
export function reviewSections(plan: CleanupPlan): { reason: CutReason; ids: string[] }[] {
  return ORDER.map((reason) => ({ reason, ids: plan.cuts.filter((c) => c.reason === reason).map((c) => c.id) })).filter(
    (section) => section.ids.length > 0,
  );
}
