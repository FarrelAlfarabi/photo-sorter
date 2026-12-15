import { describe, expect, it } from "vitest";
import { builtInSort, localSort, splitRequest } from "./localSort";
import type { PhotoMeta } from "./types";

describe("splitRequest", () => {
  it("splits on commas, 'and' and new lines", () => {
    expect(splitRequest("Food, views and selfies\nOutfits")).toEqual(["Food", "views", "selfies", "Outfits"]);
  });
  it("drops filler words like 'sort by' and empties", () => {
    expect(splitRequest("sort into food, , views")).toEqual(["food", "views"]);
  });
});

describe("localSort", () => {
  const photos = [
    { id: "a", description: "A bowl of ramen at a cafe", tags: ["food", "cafe"] },
    { id: "b", description: "Mountain view at sunrise", tags: ["view", "mountain"] },
    { id: "c", description: "Two friends taking a selfie", tags: ["selfie", "people"] },
    { id: "d", description: "A parked car", tags: ["car"] },
  ];

  it("matches request words to tags, ignoring plurals and case", () => {
    expect(localSort("Food, Views, Selfies", photos)).toEqual([
      { name: "Food", photoIds: ["a"] },
      { name: "Views", photoIds: ["b"] },
      { name: "Selfies", photoIds: ["c"] },
      { name: "Not sure", photoIds: ["d"] },
    ]);
  });

  it("knows a few common synonyms (meals are food, scenery is a view)", () => {
    const groups = localSort("meals, scenery", photos);
    expect(groups[0]).toEqual({ name: "meals", photoIds: ["a"] });
    expect(groups[1]).toEqual({ name: "scenery", photoIds: ["b"] });
  });

  it("puts each photo in only the first group that fits", () => {
    const groups = localSort("cafe, food", photos);
    expect(groups.find((g) => g.name === "food")).toBeUndefined();
  });

  it("returns everything as Not sure when nothing matches", () => {
    expect(localSort("dinosaurs", photos)).toEqual([{ name: "Not sure", photoIds: ["a", "b", "c", "d"] }]);
  });
});

describe("builtInSort", () => {
  const H = 3600_000;
  const T0 = Date.UTC(2026, 5, 1, 9);
  const meta = (id: string, h: number, extra: Partial<PhotoMeta> = {}): PhotoMeta => ({
    id, takenAt: T0 + h * H, width: 1, height: 1, filename: id, ...extra,
  });

  it("sorts by day without any AI", () => {
    const out = builtInSort("by day", [meta("a", 0), meta("b", 30)], 0);
    expect(out).toEqual([
      { name: "Day 1 (2026-06-01)", photoIds: ["a"] },
      { name: "Day 2 (2026-06-02)", photoIds: ["b"] },
    ]);
  });

  it("returns null for requests that need AI", () => {
    expect(builtInSort("food and views", [meta("a", 0)], 0)).toBeNull();
  });
});
