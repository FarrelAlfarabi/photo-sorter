import { describe, expect, it } from "vitest";
import { averageUnit, matchPhotos, parseGroups, promptsFor, type WordGroup } from "./match";

const f = (...n: number[]) => Float32Array.from(n);

describe("parseGroups", () => {
  it("makes one group per comma item", () => {
    expect(parseGroups("food, beach, selfies")).toEqual([
      { name: "food", words: ["food"] },
      { name: "beach", words: ["beach"] },
      { name: "selfies", words: ["selfies"] },
    ]);
  });
  it("keeps 'food and drinks' as one group that matches either word", () => {
    expect(parseGroups("food and drinks, beach")[0]).toEqual({ name: "food and drinks", words: ["food", "drinks"] });
  });
  it("splits the last 'and' of a list into two groups", () => {
    expect(parseGroups("sort into food, views and selfies").map((g) => g.name)).toEqual(["food", "views", "selfies"]);
    expect(parseGroups("beach and food").map((g) => g.name)).toEqual(["beach", "food"]);
    expect(parseGroups("food, beach, and selfies").map((g) => g.name)).toEqual(["food", "beach", "selfies"]);
  });
  it("always joins words around &", () => {
    expect(parseGroups("beach, food & drinks")[1]).toEqual({ name: "food & drinks", words: ["food", "drinks"] });
  });
  it("drops repeats and empty items", () => {
    expect(parseGroups("Food,, food , ")).toEqual([{ name: "Food", words: ["Food"] }]);
    expect(parseGroups("  ")).toEqual([]);
  });
});

describe("promptsFor", () => {
  it("asks each word two ways, as tested", () => {
    expect(promptsFor("food")).toEqual(["food", "a photo of food"]);
  });
});

describe("averageUnit", () => {
  it("averages directions, ignoring length", () => {
    const v = averageUnit([f(10, 0), f(0, 1)]);
    expect(v[0]).toBeCloseTo(Math.SQRT1_2);
    expect(v[1]).toBeCloseTo(Math.SQRT1_2);
  });
});

describe("matchPhotos", () => {
  const everyday = [f(0.2, 0, 0.98), f(0, 0.2, 0.98), f(0, 0, 1), f(0.1, 0.1, 0.99)];
  const groups: WordGroup[] = [
    { name: "food and drinks", words: ["food", "drinks"] },
    { name: "beach", words: ["beach"] },
  ];
  const words = { food: f(1, 0, 0), drinks: f(0.6, 0, 0.8), beach: f(0, 1, 0) };

  it("puts each photo in its closest group, in the order typed", () => {
    const out = matchPhotos(groups, words, everyday, { a: f(0, 1, 0), b: f(1, 0, 0) });
    expect(out).toEqual([
      { name: "food and drinks", photoIds: ["b"] },
      { name: "beach", photoIds: ["a"] },
    ]);
  });
  it("sends a photo to Not sure when everyday words fit as well", () => {
    expect(matchPhotos(groups, words, everyday, { x: f(0, 0.05, 1) }, 100)).toEqual([{ name: "Not sure", photoIds: ["x"] }]);
  });
  it("puts unreadable photos in Not sure", () => {
    expect(matchPhotos(groups, words, everyday, { x: null })).toEqual([{ name: "Not sure", photoIds: ["x"] }]);
  });
});
