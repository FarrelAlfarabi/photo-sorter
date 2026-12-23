import { describe, expect, it } from "vitest";
import type { Cut } from "./cleanup";
import type { PhotoMeta } from "./types";
import { movesFor, reviewSet, stayAt, whereIs, wholeSet } from "./viewer";

const meta = (id: string, takenAt: number): PhotoMeta => ({ id, takenAt, width: 1, height: 1, filename: id });
const groups = [{ name: "food", photoIds: ["b"] }, { name: "Not sure", photoIds: ["a"] }];
const cuts: Cut[] = [{ id: "c", reason: "blurry" }, { id: "d", reason: "duplicate", keptId: "a" }, { id: "e", reason: "screenshot" }];

describe("the view of all photos", () => {
  it("shows every photo of a moment, also the left out ones, the first taken first", () => {
    expect(wholeSet([meta("c", 30), meta("a", 10), meta("b", 20)])).toEqual(["a", "b", "c"]);
  });
  it("says where each photo went", () => {
    const say = (id: string) => whereIs(id, groups, cuts);
    expect(say("b")).toBe("food");
    expect(say("a")).toBe("Not sure");
    expect(say("c")).toBe("Left out: blurry");
    expect(say("d")).toBe("Left out: duplicate");
    expect(say("e")).toBe("Left out: screenshot");
    expect(say("x")).toBe("Left out: near copy of another photo");
  });
  it("opens a duplicate next to the photo that stays, and other junk with its own kind", () => {
    const plan = { mode: "suggest-only" as const, cuts: [...cuts, { id: "f", reason: "duplicate" as const, keptId: "a" }, { id: "g", reason: "blurry" as const }], bursts: [] };
    expect(reviewSet(plan, "d")).toEqual(["a", "d", "f"]);
    expect(reviewSet(plan, "c")).toEqual(["c", "g"]);
  });
  it("offers every group except the one all picked photos are in, and nothing for left out photos", () => {
    const names = ["food", "beach"];
    expect(movesFor(["b"], groups, names)).toEqual(["beach", "Not sure"]);
    expect(movesFor(["a", "b"], groups, names)).toEqual(["food", "beach", "Not sure"]);
    expect(movesFor(["c"], groups, names)).toEqual([]);
    expect(movesFor([], groups, names)).toEqual([]);
  });
  it("shows the next photo after one was moved away, or the last one, or nothing", () => {
    expect(stayAt(1, 3)).toBe(1);
    expect(stayAt(3, 3)).toBe(2);
    expect(stayAt(0, 0)).toBeNull();
    expect(stayAt(null, 3)).toBeNull();
  });
});
