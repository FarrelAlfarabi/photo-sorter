import { describe, expect, it } from "vitest";
import { describeWord, READY_GROUPS, toggleGroup } from "./describe";
import { parseGroups } from "./match";

describe("describeWord", () => {
  it("looks for several things when one word is too vague for the model", () => {
    expect(describeWord("City").phrases).toEqual(["city", "downtown", "urban buildings", "traffic in a city"]);
    expect(describeWord("city").headStart).toBe(0.5);
    expect(describeWord("museum")).toEqual(describeWord("museums"));
  });
  it("uses the word itself when that already works", () => {
    expect(describeWord("food")).toEqual({ phrases: ["food"], headStart: 0 });
    expect(describeWord("constructor")).toEqual({ phrases: ["constructor"], headStart: 0 });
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
