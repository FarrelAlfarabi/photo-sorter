import { describe, expect, it, vi } from "vitest";
import { AiLimitError, type AiClient } from "./client";
import { describeAll } from "./describeAll";

const fakeClient = (remainingStart = 1000): AiClient & { calls: string[][] } => {
  let remaining = remainingStart;
  const calls: string[][] = [];
  return {
    isDemo: true,
    calls,
    describe: vi.fn(async (images: { id: string }[]) => {
      calls.push(images.map((i) => i.id));
      if (remaining === 0) throw new AiLimitError(0);
      const granted = images.slice(0, remaining);
      remaining -= granted.length;
      return {
        results: granted.map((i) => ({ id: i.id, description: `d-${i.id}`, tags: ["t"] })),
        remaining,
        notDescribed: images.slice(granted.length).map((i) => i.id),
      };
    }),
    sort: vi.fn(),
    usage: vi.fn(),
  };
};

const preview = async (id: string) => ({ id, base64: "AA", mimeType: "image/jpeg" });

describe("describeAll", () => {
  it("sends photos in batches of 10", async () => {
    const client = fakeClient();
    const ids = Array.from({ length: 23 }, (_, i) => `p${i}`);
    const out = await describeAll(client, ids, preview);
    expect(client.calls.map((c) => c.length)).toEqual([10, 10, 3]);
    expect(Object.keys(out.described)).toHaveLength(23);
    expect(out.hitLimit).toBe(false);
  });

  it("stops at the limit and lists the photos left out", async () => {
    const client = fakeClient(12);
    const ids = Array.from({ length: 30 }, (_, i) => `p${i}`);
    const out = await describeAll(client, ids, preview);
    expect(Object.keys(out.described)).toHaveLength(12);
    expect(out.hitLimit).toBe(true);
    expect(out.skipped).toHaveLength(18);
  });

  it("skips a photo whose preview cannot be made, and carries on", async () => {
    const client = fakeClient();
    const flaky = async (id: string) => {
      if (id === "bad") throw new Error("no file");
      return preview(id);
    };
    const out = await describeAll(client, ["a", "bad", "c"], flaky);
    expect(Object.keys(out.described).sort()).toEqual(["a", "c"]);
    expect(out.failed).toEqual(["bad"]);
  });

  it("reports progress after each batch and saves each batch as it goes", async () => {
    const client = fakeClient();
    const onProgress = vi.fn();
    const onBatch = vi.fn();
    await describeAll(client, Array.from({ length: 15 }, (_, i) => `p${i}`), preview, { onProgress, onBatch });
    expect(onProgress.mock.calls.map((c) => c[0])).toEqual([10, 15]);
    expect(onBatch).toHaveBeenCalledTimes(2);
  });
});
