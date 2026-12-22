import { describe, expect, it } from "vitest";
import { describeWord, READY_GROUPS, toggleGroup } from "./describe";
import { parseGroups } from "./match";

describe("describeWord", () => {
  it("looks for several things when one word is not enough for the model", () => {
    expect(describeWord("City").phrases).toEqual(["city", "a city street", "city buildings", "a skyscraper"]);
    expect(describeWord("museum")).toEqual(describeWord("museums"));
  });
  it("knows what looks like a selfie but is not", () => {
    expect(describeWord("selfies").rivals).toContain("a professional portrait");
  });
  it("uses the word itself when that already works", () => {
    expect(describeWord("food")).toEqual({ phrases: ["food"], rivals: [] });
    expect(describeWord("constructor")).toEqual({ phrases: ["constructor"], rivals: [] });
  });
});

describe("ready made groups", () => {
  it("each stand for one group", () => {
    for (const g of READY_GROUPS) expect(parseGroups(g)).toHaveLength(1);
  });
  it("go in and out of the request with a tap", () => {
    expect(toggleGroup("", "Food")).toBe("Food");
    expect(toggleGroup("Food", "Beach")).toBe("Food, Beach");
    expect(toggleGroup("food, Beach", "Food")).toBe("Beach");
    expect(toggleGroup("Beach", "Beach")).toBe("");
  });
  it("replace 'by day', which is not a group", () => {
    expect(toggleGroup("by day", "Food")).toBe("Food");
  });
});
