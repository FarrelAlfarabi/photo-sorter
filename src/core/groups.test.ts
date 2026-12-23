import { describe, expect, it } from "vitest";
import { builtInSort, movePhotos } from "./groups";
import type { PhotoMeta } from "./types";

const H = 3600_000;
const T0 = Date.UTC(2026, 5, 1, 9);
const meta = (id: string, h: number): PhotoMeta => ({ id, takenAt: T0 + h * H, width: 1, height: 1, filename: id });

describe("builtInSort", () => {
  it.each(["by day", "Sort by day", "day by day", "per hari", "urutkan per hari", "berdasarkan hari"])(
    "sorts by day without looking at the pictures: %s",
    (request) => {
      expect(builtInSort(request, [meta("a", 0), meta("b", 30)], 0)).toEqual([
        { name: "Day 1 (2026-06-01)", photoIds: ["a"] },
        { name: "Day 2 (2026-06-02)", photoIds: ["b"] },
      ]);
    },
  );
  it("returns null for requests about what is in the photo", () => {
    expect(builtInSort("food and views", [meta("a", 0)], 0)).toBeNull();
  });
});

describe("movePhotos", () => {
  const groups = [{ name: "food", photoIds: ["a", "b"] }, { name: "Not sure", photoIds: ["c"] }];
  const order = ["food", "beach"];
  it("moves a photo to another group", () => {
    expect(movePhotos(groups, ["c"], "food", order)).toEqual([{ name: "food", photoIds: ["a", "b", "c"] }]);
  });
  it("moves several at once, from any group, and keeps the ones that were there", () => {
    expect(movePhotos(groups, ["c", "b"], "beach", order)).toEqual([{ name: "food", photoIds: ["a"] }, { name: "beach", photoIds: ["c", "b"] }]);
  });
  it("can fill a group that had no photos yet, in the order typed", () => {
    expect(movePhotos(groups, ["a"], "beach", order)).toEqual([
      { name: "food", photoIds: ["b"] },
      { name: "beach", photoIds: ["a"] },
      { name: "Not sure", photoIds: ["c"] },
    ]);
  });
  it("can send a photo to Not sure", () => {
    expect(movePhotos(groups, ["a"], "Not sure", order)[1]).toEqual({ name: "Not sure", photoIds: ["c", "a"] });
  });
});
