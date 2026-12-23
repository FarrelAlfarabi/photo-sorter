import { describe, expect, it } from "vitest";
import type { CleanupPlan } from "./cleanup";
import { junkCounts, junkFound, junkOnly, nothingTicked, onlyReason, tickAll } from "./junk";
import { withoutKept } from "./review";
import type { PhotoMeta } from "./types";

const photo = (id: string): PhotoMeta => ({ id, takenAt: 5, width: 1, height: 1, filename: `${id}.jpg` });
const plan: CleanupPlan = {
  mode: "suggest-only",
  cuts: [
    { id: "s1", reason: "screenshot" },
    { id: "s2", reason: "screenshot" },
    { id: "b1", reason: "blurry" },
    { id: "d1", reason: "duplicate", keptId: "best" },
  ],
  bursts: [{ bestId: "best", ids: ["best", "d1"] }],
};

describe("junk in the whole gallery", () => {
  it("ticks nothing in advance, so nothing can be removed without a choice", () => {
    expect(withoutKept(plan, nothingTicked(plan)).cuts).toEqual([]);
  });

  it("ticks or unticks one kind at once and leaves the others alone", () => {
    const shots = tickAll(plan, nothingTicked(plan), "screenshot", true);
    expect(withoutKept(plan, shots).cuts.map((c) => c.id)).toEqual(["s1", "s2"]);
    const both = tickAll(plan, shots, "blurry", true);
    expect(withoutKept(plan, tickAll(plan, both, "screenshot", false)).cuts.map((c) => c.id)).toEqual(["b1"]);
  });

  it("counts each kind and how many are ticked", () => {
    expect(junkCounts(plan, new Set(["s1", "b1", "d1"]))).toEqual([
      { reason: "blurry", count: 1, ticked: 0 },
      { reason: "screenshot", count: 2, ticked: 1 },
      { reason: "duplicate", count: 1, ticked: 0 },
    ]);
  });

  it("shows one kind at a time, or all", () => {
    expect(onlyReason(plan, "duplicate").cuts.map((c) => c.id)).toEqual(["d1"]);
    expect(onlyReason(plan, null)).toEqual(plan);
  });

  it("remembers only the suggested photos and the ones that stay, not the whole gallery", () => {
    const ids = ["x", "s1", "s2", "b1", "best", "d1", "y"];
    const small = junkOnly({ photos: ids.map(photo), uris: Object.fromEntries(ids.map((id) => [id, `file://${id}`])), plan });
    expect(small.photos.map((p) => p.id)).toEqual(["s1", "s2", "b1", "best", "d1"]);
    expect(Object.keys(small.uris)).toEqual(["s1", "s2", "b1", "best", "d1"]);
    expect(small.plan).toBe(plan);
  });

  it("says what it found", () => {
    expect(junkFound(plan, 812)).toBe("Looked at 812 photos and found 4 that may be junk.");
    expect(junkFound({ ...plan, cuts: [plan.cuts[0]] }, 1)).toBe("Looked at 1 photo and found 1 that may be junk.");
    expect(junkFound({ ...plan, cuts: [] }, 812)).toBe("Looked at 812 photos and found no junk.");
  });
});
