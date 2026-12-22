import { describe, expect, it } from "vitest";
import type { CleanupPlan } from "./cleanup";
import { reviewSections, toggleKept, withoutKept } from "./review";

const plan: CleanupPlan = {
  mode: "suggest-only",
  cuts: [
    { id: "b1", reason: "blurry" },
    { id: "s1", reason: "screenshot" },
    { id: "d1", reason: "duplicate", keptId: "best" },
    { id: "d2", reason: "duplicate", keptId: "best" },
  ],
  bursts: [{ bestId: "best", ids: ["best", "d1", "d2"] }],
};

describe("toggleKept", () => {
  it("unticks a photo, and ticks it again on the second tap", () => {
    const once = toggleKept(new Set(), "b1");
    expect([...once]).toEqual(["b1"]);
    expect([...toggleKept(once, "b1")]).toEqual([]);
  });
  it("does not change the set it was given", () => {
    const before = new Set(["b1"]);
    toggleKept(before, "s1");
    expect([...before]).toEqual(["b1"]);
  });
});

describe("withoutKept", () => {
  it("leaves only the photos that stay ticked, so only those can be deleted", () => {
    expect(withoutKept(plan, new Set(["s1", "d1"])).cuts.map((c) => c.id)).toEqual(["b1", "d2"]);
  });
  it("suggests nothing when everything is unticked", () => {
    const out = withoutKept(plan, new Set(["b1", "s1", "d1", "d2"]));
    expect(out.cuts).toEqual([]);
    expect(out.bursts).toEqual([]);
  });
  it("takes a kept photo out of its burst", () => {
    expect(withoutKept(plan, new Set(["d1"])).bursts).toEqual([{ bestId: "best", ids: ["best", "d2"] }]);
  });
  it("changes nothing when nothing was unticked", () => {
    expect(withoutKept(plan, new Set())).toEqual(plan);
  });
});

describe("reviewSections", () => {
  it("lists every suggested photo, however many there are", () => {
    const many: CleanupPlan = {
      ...plan,
      cuts: Array.from({ length: 200 }, (_, i) => ({ id: `p${i}`, reason: "blurry" as const })),
    };
    expect(reviewSections(many)).toEqual([{ reason: "blurry", ids: many.cuts.map((c) => c.id) }]);
  });
  it("groups by reason and skips empty ones", () => {
    expect(reviewSections(plan)).toEqual([
      { reason: "blurry", ids: ["b1"] },
      { reason: "screenshot", ids: ["s1"] },
      { reason: "duplicate", ids: ["d1", "d2"] },
    ]);
    expect(reviewSections({ ...plan, cuts: [] })).toEqual([]);
  });
});
