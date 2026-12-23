import { describe, expect, it } from "vitest";
import { describeWord, READY_GROUPS, toggleGroup } from "./describe";
import { parseGroups } from "./match";

describe("describeWord", () => {
  it("looks for several things when one word is not enough for the model", () => {
    expect(describeWord("City").phrases).toEqual(["city", "a city street", "city buildings", "a skyscraper", "the outside of a building"]);
    expect(describeWord("museum")).toEqual(describeWord("museums"));
  });
  it("knows what looks like a selfie but is not", () => {
    expect(describeWord("selfies").rivals).toContain("a professional portrait");
    expect(describeWord("selfies").rivals).toContain("a person looking at a phone");
  });
  it("does not take any old or white building for a temple, or a hotel's outside for its room", () => {
    expect(describeWord("temples").rivals).toEqual(expect.arrayContaining(["a white building", "an old colonial building"]));
    expect(describeWord("hotel room").rivals).toContain("a hotel building");
    expect(describeWord("hotel room").phrases).not.toContain("hotel room");
  });
  it("knows wide views as nature or mountains", () => {
    expect(describeWord("nature").phrases).toEqual(expect.arrayContaining(["a grassy field", "a river"]));
    expect(describeWord("mountains").phrases).toContain("a view of mountains in the distance");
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
