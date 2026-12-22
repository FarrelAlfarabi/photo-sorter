import { describe, expect, it, vi } from "vitest";
import { AiError, demoAiClient, type AiClient } from "../ai/client";
import type { CleanupPlan } from "../core/cleanup";
import { CONSENT_VERSION } from "../core/consent";
import { createDescriptionCache } from "../core/descriptionCache";
import type { PhotoMeta } from "../core/types";
import { leftOutText, sortTrip, type SortTripInput, type SortTripResult } from "./sortTrip";

const T0 = Date.UTC(2026, 5, 1, 9);
const meta = (id: string, h = 0): PhotoMeta => ({ id, takenAt: T0 + h * 3600_000, width: 1, height: 1, filename: id });
const noCuts: CleanupPlan = { mode: "suggest-only", cuts: [], bursts: [] };
const memoryStorage = () => {
  const m = new Map<string, string>();
  return { getItem: async (k: string) => m.get(k) ?? null, setItem: async (k: string, v: string) => void m.set(k, v) };
};
const agreed = { version: CONSENT_VERSION, agreed: true };

function input(extra: Partial<SortTripInput> = {}): SortTripInput {
  return {
    request: "food",
    photos: [meta("a"), meta("b")],
    cleanup: noCuts,
    cache: createDescriptionCache(memoryStorage()),
    client: { ...demoAiClient(), isDemo: false },
    loadPreview: async (id) => ({ id, base64: "AA", mimeType: "image/jpeg" }),
    consent: agreed,
    tzOffsetMinutes: 0,
    ...extra,
  };
}

describe("sortTrip", () => {
  it("answers 'by day' on the phone with no AI and no consent needed", async () => {
    const client = { ...demoAiClient(), describe: vi.fn() };
    const out = await sortTrip(input({ request: "by day", client, consent: null, photos: [meta("a"), meta("b", 30)] }));
    expect(out.kind).toBe("done");
    if (out.kind === "done") {
      expect(out.source).toBe("built-in");
      expect(out.groups).toHaveLength(2);
    }
    expect(client.describe).not.toHaveBeenCalled();
  });

  it("asks for consent before sending any photo to a real server", async () => {
    const client = { ...demoAiClient(), isDemo: false, describe: vi.fn() };
    const out = await sortTrip(input({ client, consent: null }));
    expect(out).toEqual({ kind: "needs-consent", toDescribe: 2 });
    expect(client.describe).not.toHaveBeenCalled();
  });

  it("does not need consent in demo mode (nothing leaves the phone)", async () => {
    const out = await sortTrip(input({ client: demoAiClient(), consent: null }));
    expect(out.kind).toBe("done");
  });

  it("describes only new photos, saves them, then sorts by text", async () => {
    const cache = createDescriptionCache(memoryStorage());
    await cache.saveMany({ a: { description: "ramen", tags: ["food"] } });
    const base = demoAiClient();
    const client: AiClient = { ...base, isDemo: false, describe: vi.fn(base.describe), sort: vi.fn(base.sort) };
    const out = await sortTrip(input({ cache, client }));
    expect((client.describe as any).mock.calls[0][0].map((i: any) => i.id)).toEqual(["b"]);
    expect(await cache.knownIds()).toEqual(new Set(["a", "b"]));
    expect(out.kind === "done" && out.source).toBe("ai");
    expect((client.sort as any).mock.calls[0][1].map((p: any) => p.id).sort()).toEqual(["a", "b"]);
  });

  it("puts photos that could not be described into Not sure", async () => {
    const client: AiClient = {
      ...demoAiClient(),
      describe: async (images) => ({
        results: [{ id: images[0].id, description: "x", tags: ["food"] }],
        remaining: 0,
        notDescribed: images.slice(1).map((i) => i.id),
      }),
    };
    const out = await sortTrip(input({ client }));
    if (out.kind !== "done") throw new Error("expected done");
    expect(out.groups.find((g) => g.name === "Not sure")?.photoIds).toContain("b");
  });

  describe("photos the clean up suggests removing", () => {
    const cleanup: CleanupPlan = {
      mode: "suggest-only",
      cuts: [
        { id: "copy", reason: "duplicate", keptId: "a" },
        { id: "smear", reason: "blurry" },
        { id: "shot", reason: "screenshot" },
      ],
      bursts: [{ bestId: "a", ids: ["a", "copy"] }],
    };
    const photos = [meta("a"), meta("copy"), meta("smear"), meta("shot"), meta("b", 30)];
    const placed = (out: SortTripResult) => (out.kind === "done" ? out.groups.flatMap((g) => g.photoIds).sort() : null);

    it("stay out of 'by day'", async () => {
      const out = await sortTrip(input({ request: "by day", photos, cleanup }));
      expect(placed(out)).toEqual(["a", "b"]);
      expect(out.kind === "done" && out.leftOut).toEqual({ duplicate: 1, blurry: 1, screenshot: 1 });
    });

    it("stay out of requested groups and out of Not sure, even when described before", async () => {
      const cache = createDescriptionCache(memoryStorage());
      const food = { description: "ramen", tags: ["food"] };
      await cache.saveMany({ a: food, copy: food, smear: food });
      const out = await sortTrip(input({ photos, cleanup, cache, client: demoAiClient() }));
      expect(placed(out)).toEqual(["a", "b"]);
      expect(out.kind === "done" && out.leftOut).toEqual({ duplicate: 1, blurry: 1, screenshot: 1 });
    });

    it("counts only this trip's photos as left out", async () => {
      const out = await sortTrip(input({ request: "by day", photos: [meta("a"), meta("copy")], cleanup }));
      expect(out.kind === "done" && out.leftOut).toEqual({ duplicate: 1, blurry: 0, screenshot: 0 });
    });
  });

  it("falls back to the free offline sort when the AI sort fails", async () => {
    const cache = createDescriptionCache(memoryStorage());
    await cache.saveMany({ a: { description: "ramen", tags: ["food"] }, b: { description: "hill", tags: ["view"] } });
    const client: AiClient = { ...demoAiClient(), isDemo: false, sort: vi.fn().mockRejectedValue(new AiError("down")) };
    const out = await sortTrip(input({ cache, client }));
    if (out.kind !== "done") throw new Error("expected done");
    expect(out.source).toBe("offline");
    expect(out.groups[0]).toEqual({ name: "food", photoIds: ["a"] });
  });

  it("reports when the allowance ran out part way", async () => {
    const client: AiClient = {
      ...demoAiClient(),
      isDemo: false,
      describe: async (images) => ({
        results: [{ id: images[0].id, description: "x", tags: ["food"] }],
        remaining: 0,
        notDescribed: images.slice(1).map((i) => i.id),
      }),
    };
    const out = await sortTrip(input({ client }));
    if (out.kind !== "done") throw new Error("expected done");
    expect(out.hitLimit).toBe(true);
    expect(out.notDescribed).toBe(1);
  });
});

describe("leftOutText", () => {
  it("says what was left out and that nothing was deleted", () => {
    expect(leftOutText({ duplicate: 3, blurry: 1, screenshot: 2 })).toBe(
      "Left out: 3 duplicates, 1 blurry photo, 2 screenshots. They are still on your phone.",
    );
  });
  it("skips empty kinds and uses the right word for one", () => {
    expect(leftOutText({ duplicate: 1, blurry: 0, screenshot: 0 })).toBe("Left out: 1 duplicate. It is still on your phone.");
  });
  it("is empty when nothing was left out", () => {
    expect(leftOutText({ duplicate: 0, blurry: 0, screenshot: 0 })).toBe("");
  });
});
