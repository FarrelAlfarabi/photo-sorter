import type { Description } from "../core/describePlan";
import { AiLimitError, type AiClient, type PreviewImage } from "./client";

export const BATCH_SIZE = 10;

export interface DescribeAllResult {
  described: Record<string, Description>;
  /** Photos not sent because the allowance ran out. */
  skipped: string[];
  /** Photos whose preview or description failed. */
  failed: string[];
  hitLimit: boolean;
}

/** Sends photos to the AI in batches of 10, stopping cleanly when the allowance runs out. */
export async function describeAll(
  client: AiClient,
  ids: string[],
  loadPreview: (id: string) => Promise<PreviewImage>,
  hooks: { onProgress?: (done: number, total: number) => void; onBatch?: (batch: Record<string, Description>) => Promise<void> | void } = {},
): Promise<DescribeAllResult> {
  const out: DescribeAllResult = { described: {}, skipped: [], failed: [], hitLimit: false };
  let done = 0;
  for (let i = 0; i < ids.length; i += BATCH_SIZE) {
    const chunk = ids.slice(i, i + BATCH_SIZE);
    if (out.hitLimit) {
      out.skipped.push(...chunk);
      continue;
    }
    const previews: PreviewImage[] = [];
    for (const id of chunk) {
      try {
        previews.push(await loadPreview(id));
      } catch {
        out.failed.push(id);
      }
    }
    if (previews.length) {
      try {
        const res = await client.describe(previews);
        const batch: Record<string, Description> = {};
        for (const r of res.results) {
          if ("error" in r) out.failed.push(r.id);
          else batch[r.id] = { description: r.description, tags: r.tags };
        }
        Object.assign(out.described, batch);
        await hooks.onBatch?.(batch);
        if (res.notDescribed.length) {
          out.skipped.push(...res.notDescribed);
          out.hitLimit = true;
        } else if (res.remaining === 0 && i + BATCH_SIZE < ids.length) {
          out.hitLimit = true;
        }
      } catch (e) {
        if (!(e instanceof AiLimitError)) throw e;
        out.skipped.push(...previews.map((p) => p.id));
        out.hitLimit = true;
      }
    }
    done += chunk.length;
    hooks.onProgress?.(done, ids.length);
  }
  return out;
}
