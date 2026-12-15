import { describeAll } from "../ai/describeAll";
import { AiError, AiLimitError, type AiClient, type PreviewImage } from "../ai/client";
import type { CleanupPlan } from "../core/cleanup";
import { canUpload, type Consent } from "../core/consent";
import { fillFromBursts, planDescriptions } from "../core/describePlan";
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
    };

/** One trip, one request: describe what is missing (only if allowed), then sort by text. */
export async function sortTrip(inp: SortTripInput): Promise<SortTripResult> {
  const builtIn = builtInSort(inp.request, inp.photos, inp.tzOffsetMinutes);
  if (builtIn) return { kind: "done", groups: builtIn, source: "built-in", newlyDescribed: 0, notDescribed: 0, hitLimit: false };

  const ids = inp.photos.map((p) => p.id);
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

  const known = fillFromBursts(await inp.cache.getMany(ids), plan.borrow);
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
  return { kind: "done", groups, source, newlyDescribed: newly, notDescribed: skipped, hitLimit };
}
