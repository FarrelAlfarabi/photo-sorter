import { describe, expect, it, vi } from "vitest";
import { describeHandler, sortHandler, usageHandler, type Deps } from "./handlers.ts";
import { memoryStore } from "./memoryStore.ts";
import { fakeModel, type VisionModel } from "./model.ts";
import { FREE_PHOTOS_PER_MONTH } from "./quota.ts";

const NOW = Date.UTC(2026, 11, 15);

function deps(extra: Partial<Deps> = {}): Deps {
  return {
    model: fakeModel(),
    store: memoryStore(),
    userId: async (req) => (req.headers.get("Authorization") === "Bearer good" ? "user-1" : null),
    now: () => NOW,
    ...extra,
  };
}

const post = (body: unknown, auth = "Bearer good") =>
  new Request("https://x.test/fn", { method: "POST", headers: { Authorization: auth, "Content-Type": "application/json" }, body: JSON.stringify(body) });

const img = (id: string) => ({ id, base64: "AAAA", mimeType: "image/jpeg" });

describe("describeHandler", () => {
  it("refuses callers who are not signed in", async () => {
    const res = await describeHandler(deps())(post({ images: [img("a")] }, "Bearer bad"));
    expect(res.status).toBe(401);
  });

  it("refuses anything but POST", async () => {
    const res = await describeHandler(deps())(new Request("https://x.test/fn"));
    expect(res.status).toBe(405);
  });

  it("refuses an empty or too large batch", async () => {
    expect((await describeHandler(deps())(post({ images: [] }))).status).toBe(400);
    const many = Array.from({ length: 11 }, (_, i) => img(`p${i}`));
    expect((await describeHandler(deps())(post({ images: many }))).status).toBe(400);
  });

  it("refuses an image that is too big (we only accept small previews)", async () => {
    const res = await describeHandler(deps())(post({ images: [{ id: "a", base64: "A".repeat(400_001), mimeType: "image/jpeg" }] }));
    expect(res.status).toBe(400);
  });

  it("describes each image and reports what is left", async () => {
    const res = await describeHandler(deps())(post({ images: [img("a"), img("b")] }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.results.map((r: any) => r.id)).toEqual(["a", "b"]);
    expect(body.results[0].description).toBeTruthy();
    expect(body.remaining).toBe(FREE_PHOTOS_PER_MONTH - 2);
    expect(body.notDescribed).toEqual([]);
  });

  it("stops at the limit and says which photos were skipped", async () => {
    const store = memoryStore({ "user-1": { month: "2026-12", freeUsed: FREE_PHOTOS_PER_MONTH - 1, packPhotosLeft: 0, packsBought: 0 } });
    const res = await describeHandler(deps({ store }))(post({ images: [img("a"), img("b")] }));
    const body = await res.json();
    expect(body.results.map((r: any) => r.id)).toEqual(["a"]);
    expect(body.notDescribed).toEqual(["b"]);
    expect(body.remaining).toBe(0);
  });

  it("answers 402 when nothing is left", async () => {
    const store = memoryStore({ "user-1": { month: "2026-12", freeUsed: FREE_PHOTOS_PER_MONTH, packPhotosLeft: 0, packsBought: 0 } });
    const res = await describeHandler(deps({ store }))(post({ images: [img("a")] }));
    expect(res.status).toBe(402);
  });

  it("gives the allowance back for photos the model failed on", async () => {
    const flaky: VisionModel = {
      ...fakeModel(),
      describeImage: vi.fn().mockResolvedValueOnce({ description: "ok", tags: [] }).mockRejectedValueOnce(new Error("boom")),
    };
    const store = memoryStore();
    const res = await describeHandler(deps({ model: flaky, store }))(post({ images: [img("a"), img("b")] }));
    const body = await res.json();
    expect(body.results[1]).toEqual({ id: "b", error: "failed" });
    expect(body.remaining).toBe(FREE_PHOTOS_PER_MONTH - 1);
  });

  it("never sends model error text (which could hold secrets) back to the phone", async () => {
    const bad: VisionModel = { ...fakeModel(), describeImage: vi.fn().mockRejectedValue(new Error("key=secret-123")) };
    const res = await describeHandler(deps({ model: bad }))(post({ images: [img("a")] }));
    expect(await res.text()).not.toContain("secret-123");
  });
});

describe("sortHandler", () => {
  const photos = [
    { id: "a", description: "ramen", tags: ["food"] },
    { id: "b", description: "hill", tags: ["view"] },
  ];

  it("returns groups for a request", async () => {
    const res = await sortHandler(deps())(post({ request: "food", photos }));
    expect(res.status).toBe(200);
    expect((await res.json()).groups).toEqual([
      { name: "food", photoIds: ["a"] },
      { name: "Other", photoIds: ["b"] },
    ]);
  });

  it("refuses a missing or very long request", async () => {
    expect((await sortHandler(deps())(post({ request: "", photos }))).status).toBe(400);
    expect((await sortHandler(deps())(post({ request: "x".repeat(301), photos }))).status).toBe(400);
  });

  it("refuses too many photos in one sort", async () => {
    const many = Array.from({ length: 1001 }, (_, i) => ({ id: `p${i}`, description: "x", tags: [] }));
    expect((await sortHandler(deps())(post({ request: "food", photos: many }))).status).toBe(400);
  });

  it("does not cost photo allowance (re-sorting is text only)", async () => {
    const store = memoryStore();
    await sortHandler(deps({ store }))(post({ request: "food", photos }));
    const usage = await usageHandler(deps({ store }))(new Request("https://x.test/fn", { headers: { Authorization: "Bearer good" } }));
    expect((await usage.json()).remaining).toBe(FREE_PHOTOS_PER_MONTH);
  });

  it("limits re-sorts per day to stop abuse", async () => {
    const d = deps();
    for (let i = 0; i < 50; i++) await sortHandler(d)(post({ request: "food", photos }));
    expect((await sortHandler(d)(post({ request: "food", photos }))).status).toBe(429);
  });

  it("refuses callers who are not signed in", async () => {
    expect((await sortHandler(deps())(post({ request: "food", photos }, "Bearer bad"))).status).toBe(401);
  });
});

describe("usageHandler", () => {
  it("reports free and pack photos and whether ads are off", async () => {
    const store = memoryStore({ "user-1": { month: "2026-12", freeUsed: 10, packPhotosLeft: 2000, packsBought: 1 } });
    const res = await usageHandler(deps({ store }))(new Request("https://x.test/fn", { headers: { Authorization: "Bearer good" } }));
    expect(await res.json()).toEqual({ remaining: 2090, freeLeft: 90, packPhotosLeft: 2000, packsBought: 1, adsOff: true });
  });
});
