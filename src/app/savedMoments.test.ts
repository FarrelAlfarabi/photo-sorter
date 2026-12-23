import { describe, expect, it } from "vitest";
import { parseMoments } from "./savedMoments";

describe("parseMoments", () => {
  it("reads back what was saved", () => {
    const list = [{ from: "2026-10-24", to: "2026-10-30", name: "Hong Kong" }, { from: "2026-11-01", to: "2026-11-01", hidden: true }];
    expect(parseMoments(JSON.stringify(list))).toEqual(list);
  });
  it("skips what is broken", () => {
    for (const text of [null, "", "{oops", "{}", "null", '[1,null,{"from":1,"to":2},{"from":"x","to":"2026-01-01"}]']) expect(parseMoments(text)).toEqual([]);
  });
});
