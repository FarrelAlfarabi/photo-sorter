import type { CleanupPlan, Cut, CutReason } from "./cleanup";
import { NOT_SURE, type Group } from "./groups";
import type { PhotoMeta } from "./types";

const WHY: Record<CutReason, string> = { duplicate: "duplicate", blurry: "blurry", screenshot: "screenshot" };

/** Every photo of a moment, also the ones that are in no album. The first taken comes first. */
export const wholeSet = (photos: PhotoMeta[]): string[] => [...photos].sort((a, b) => a.takenAt - b.takenAt).map((p) => p.id);

/** Where a photo went, for the line under it. */
export function whereIs(id: string, groups: Group[], cuts: Cut[]): string {
  const group = groups.find((g) => g.photoIds.includes(id));
  if (group) return group.name;
  const cut = cuts.find((c) => c.id === id);
  return `Left out: ${cut ? WHY[cut.reason] : "near copy of another photo"}`;
}

/** The groups these photos can move to. Empty when none of them is in a group. `order` is the group names as typed. */
export function movesFor(ids: string[], groups: Group[], order: string[]): string[] {
  const homes = new Set(groups.filter((g) => g.photoIds.some((id) => ids.includes(id))).map((g) => g.name));
  if (!homes.size) return [];
  return [...order, NOT_SURE].filter((name) => homes.size > 1 || !homes.has(name));
}

/** What to look at together with one suggested photo: the photo that stays first, or all junk of the same kind. */
export function reviewSet(plan: CleanupPlan, id: string): string[] {
  const cut = plan.cuts.find((c) => c.id === id);
  if (!cut) return [id];
  const alike = plan.cuts.filter((c) => c.reason === cut.reason && c.keptId === cut.keptId).map((c) => c.id);
  return cut.keptId ? [cut.keptId, ...alike] : alike;
}

/** Which photo to show when the list got shorter. Null when there is none. */
export const stayAt = (index: number | null, count: number): number | null => (index === null || !count ? null : Math.min(index, count - 1));
