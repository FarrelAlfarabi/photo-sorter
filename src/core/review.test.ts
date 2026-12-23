import { describe, expect, it } from "vitest";
import type { CleanupPlan } from "./cleanup";
import { reviewRows, reviewSections, toggleKept, withoutKept } from "./review";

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

describe("reviewRows", () => {
  it("puts the photo that is kept in front of its duplicates, so the user can compare", () => {
    const two: CleanupPlan = { ...plan, cuts: [...plan.cuts, { id: "e1", reason: "duplicate", keptId: "other" }] };
    expect(reviewRows(two, 3).filter((r) => r.reason === "duplicate")).toEqual([
      { reason: "duplicate", keptId: "best", cells: [{ id: "d1", number: 1 }, { id: "d2", number: 2 }], title: true },
      { reason: "duplicate", keptId: "other", cells: [{ id: "e1", number: 3 }], title: false },
    ]);
  });
  it("shows the kept photo again on every row of a long set", () => {
    const cuts = ["a", "b", "c"].map((id) => ({ id, reason: "duplicate" as const, keptId: "best" }));
    expect(reviewRows({ ...plan, cuts }, 3).map((r) => [r.keptId, r.cells.map((c) => c.id)])).toEqual([["best", ["a", "b"]], ["best", ["c"]]]);
  });
  it("fills rows for the other reasons and loses no photo", () => {
    const cuts = Array.from({ length: 7 }, (_, i) => ({ id: `p${i}`, reason: "blurry" as const }));
    const rows = reviewRows({ ...plan, cuts }, 3);
    expect(rows.map((r) => r.cells.length)).toEqual([3, 3, 1]);
    expect(rows.map((r) => r.title)).toEqual([true, false, false]);
    expect(rows.flatMap((r) => r.cells.map((c) => c.number))).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });
});
