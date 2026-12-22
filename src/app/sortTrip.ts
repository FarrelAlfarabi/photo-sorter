import { describeAll } from "../ai/describeAll";
import { AiError, AiLimitError, type AiClient, type PreviewImage } from "../ai/client";
import type { CleanupPlan, CutReason } from "../core/cleanup";
import { canUpload, type Consent } from "../core/consent";
import { planDescriptions } from "../core/describePlan";
import type { DescriptionCache } from "../core/descriptionCache";
import { builtInSort, localSort, NOT_SURE, type DescribedPhoto, type Group } from "../core/localSort";
import type { PhotoMeta } from "../core/types";

export interface SortTripInput {
  request: string;
  photos: PhotoMeta[];
  cleanup: CleanupPlan;
  cache: DescriptionCache;
  client: AiClient;
  loadPreview(id: string): Promise<PreviewImage>;
  consent: Consent | null;
  tzOffsetMinutes: number;
  onProgress?(done: number, total: number): void;
}

export type SortTripResult =
  | { kind: "needs-consent"; toDescribe: number }
  | {
      kind: "done";
      groups: Group[];
      /** built-in: time only. ai: server sort. offline: free word matching on the phone. */
      source: "built-in" | "ai" | "offline";
      newlyDescribed: number;
      notDescribed: number;
      hitLimit: boolean;
      /** This trip's photos that the clean up suggests removing. They are in no group. */
      leftOut: Record<CutReason, number>;
    };

/** One trip, one request: describe what is missing (only if allowed), then sort by text. */
export async function sortTrip(inp: SortTripInput): Promise<SortTripResult> {
  const reasons = new Map(inp.cleanup.cuts.map((c) => [c.id, c.reason]));
  const leftOut: Record<CutReason, number> = { duplicate: 0, blurry: 0, screenshot: 0 };
  const photos = inp.photos.filter((p) => {
    const reason = reasons.get(p.id);
    if (reason) leftOut[reason]++;
    return !reason;
  });

  const builtIn = builtInSort(inp.request, photos, inp.tzOffsetMinutes);
  if (builtIn) return { kind: "done", groups: builtIn, source: "built-in", newlyDescribed: 0, notDescribed: 0, hitLimit: false, leftOut };

  const ids = photos.map((p) => p.id);
  const plan = planDescriptions(ids, inp.cleanup, await inp.cache.knownIds());
  if (plan.toDescribe.length && !inp.client.isDemo && !canUpload(inp.consent)) {
    return { kind: "needs-consent", toDescribe: plan.toDescribe.length };
  }

  let newly = 0;
  let skipped = 0;
  let hitLimit = false;
  if (plan.toDescribe.length) {
    const res = await describeAll(inp.client, plan.toDescribe, inp.loadPreview, {
      onProgress: inp.onProgress,
      onBatch: (batch) => inp.cache.saveMany(batch),
    });
    newly = Object.keys(res.described).length;
    skipped = res.skipped.length;
    hitLimit = res.hitLimit;
  }

  const known = await inp.cache.getMany(ids);
  const described: DescribedPhoto[] = ids.filter((id) => known[id]).map((id) => ({ id, ...known[id] }));
  const missing = ids.filter((id) => !known[id]);

  let groups: Group[] = [];
  let source: "ai" | "offline" = "ai";
  if (described.length) {
    try {
      groups = await inp.client.sort(inp.request, described);
    } catch (e) {
      if (!(e instanceof AiError) || e instanceof AiLimitError) throw e;
      groups = localSort(inp.request, described);
      source = "offline";
    }
  }
  if (missing.length) {
    const unsure = groups.find((g) => g.name === NOT_SURE || g.name === "Other");
    if (unsure) unsure.photoIds.push(...missing);
    else groups.push({ name: NOT_SURE, photoIds: missing });
  }
  return { kind: "done", groups, source, newlyDescribed: newly, notDescribed: skipped, hitLimit, leftOut };
}

/** One line for the result screen, so photos never vanish without a word. Empty when nothing was left out. */
export function leftOutText(leftOut: Record<CutReason, number>): string {
  const count = (n: number, word: string) => (n ? [`${n} ${word}${n === 1 ? "" : "s"}`] : []);
  const parts = [
    ...count(leftOut.duplicate, "duplicate"),
    ...count(leftOut.blurry, "blurry photo"),
    ...count(leftOut.screenshot, "screenshot"),
  ];
  if (!parts.length) return "";
  const one = leftOut.duplicate + leftOut.blurry + leftOut.screenshot === 1;
  return `Left out: ${parts.join(", ")}. ${one ? "It is" : "They are"} still on your phone.`;
}
