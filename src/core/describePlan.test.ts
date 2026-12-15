import { describe, expect, it } from "vitest";
import { fillFromBursts, planDescriptions } from "./describePlan";
import type { CleanupPlan } from "./cleanup";

const plan = (extra: Partial<CleanupPlan> = {}): CleanupPlan => ({ mode: "suggest-only", cuts: [], bursts: [], ...extra });

describe("planDescriptions", () => {
  it("describes every photo when nothing is junk or cached", () => {
    expect(planDescriptions(["a", "b"], plan(), new Set()).toDescribe).toEqual(["a", "b"]);
  });

  it("skips photos already described (re-sorting is free)", () => {
    expect(planDescriptions(["a", "b"], plan(), new Set(["a"])).toDescribe).toEqual(["b"]);
  });

  it("skips blurry shots and screenshots", () => {
    const p = plan({ cuts: [{ id: "a", reason: "blurry" }, { id: "b", reason: "screenshot" }] });
    expect(planDescriptions(["a", "b", "c"], p, new Set()).toDescribe).toEqual(["c"]);
  });

  it("describes only the best shot of a burst; the others borrow its description", () => {
    const p = plan({
      bursts: [{ bestId: "b", ids: ["a", "b", "c"] }],
      cuts: [{ id: "a", reason: "duplicate", keptId: "b" }, { id: "c", reason: "duplicate", keptId: "b" }],
    });
    const out = planDescriptions(["a", "b", "c"], p, new Set());
    expect(out.toDescribe).toEqual(["b"]);
    expect(out.borrow).toEqual({ a: "b", c: "b" });
  });

  it("can include junk when the user asks to sort everything", () => {
    const p = plan({ cuts: [{ id: "a", reason: "blurry" }] });
    expect(planDescriptions(["a"], p, new Set(), { includeJunk: true }).toDescribe).toEqual(["a"]);
  });
});

describe("fillFromBursts", () => {
  it("copies the best shot's description to its burst mates", () => {
    const d = { b: { description: "Beach", tags: ["beach"] } };
    expect(fillFromBursts(d, { a: "b", z: "missing" })).toEqual({
      b: { description: "Beach", tags: ["beach"] },
      a: { description: "Beach", tags: ["beach"] },
    });
  });
});
