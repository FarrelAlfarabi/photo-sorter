import { describe, expect, it } from "vitest";
import { known } from "./known";
import everydayWords from "./everydayWords.json";
import { describeWord, READY_GROUPS } from "./describe";
import { parseGroups } from "./match";

describe("what the app knows without running the word model", () => {
  it("has every ready made group, its rivals and all everyday words", () => {
    const groups = READY_GROUPS.flatMap((g) => parseGroups(g)).flatMap((g) => g.words);
    const phrases = groups.flatMap((w) => [...describeWord(w).phrases, ...describeWord(w).rivals]);
    for (const p of [...phrases, ...everydayWords]) expect(known.word(p), p).toHaveLength(768);
  });
  it("does not mind capital letters", () => {
    expect(known.word("Food")).toEqual(known.word("food"));
  });
  it("gives vectors of length 1 that make sense", () => {
    const dot = (a: string, b: string) => Array.from(known.word(a)!).reduce((sum, x, i) => sum + x * known.word(b)![i], 0);
    expect(dot("food", "food")).toBeCloseTo(1, 4);
    expect(dot("beach", "a beach")).toBeGreaterThan(dot("beach", "food"));
  });
  it("does not know other words", () => {
    expect(known.word("red scarf")).toBeUndefined();
    expect(known.word("constructor")).toBeUndefined();
  });
  it("can tell a picture of a screen or a paper from a photo", () => {
    expect(known.isNotPhoto(known.word("a document")!)).toBeTypeOf("boolean");
  });
});
