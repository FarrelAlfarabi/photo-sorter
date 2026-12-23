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

export interface ReviewRow {
  reason: CutReason;
  /** For duplicates: the photo that stays, shown first in the row. */
  keptId?: string;
  /** `number` counts within the section, for screen readers. */
  cells: { id: string; number: number }[];
  /** True for the first row of a section. */
  title: boolean;
}

/** The review screen, row by row, `columns` pictures wide. Each duplicate stands next to the photo that is kept. */
export function reviewRows(plan: CleanupPlan, columns: number): ReviewRow[] {
  const keptFor = new Map(plan.cuts.map((c) => [c.id, c.keptId]));
  return reviewSections(plan).flatMap(({ reason, ids }) => {
    const sets = new Map<string | undefined, string[]>();
    for (const id of ids) sets.set(keptFor.get(id), [...(sets.get(keptFor.get(id)) ?? []), id]);
    const rows: ReviewRow[] = [];
    let number = 0;
    for (const [keptId, set] of sets) {
      const room = keptId ? columns - 1 : columns;
      for (let i = 0; i < set.length; i += room) {
        const cells = set.slice(i, i + room).map((id) => ({ id, number: ++number }));
        rows.push({ reason, ...(keptId && { keptId }), cells, title: rows.length === 0 });
      }
    }
    return rows;
  });
}
