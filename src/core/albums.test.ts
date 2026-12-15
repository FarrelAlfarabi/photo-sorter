import { describe, expect, it } from "vitest";
import { albumPlan, safeAlbumName, tripTitle } from "./albums";

describe("tripTitle", () => {
  it("shows one date for a one-day trip and a range otherwise", () => {
    const d = (day: number) => Date.UTC(2026, 5, day, 10);
    expect(tripTitle({ start: d(1), end: d(1), photoIds: [] }, 0)).toBe("1 Jun 2026");
    expect(tripTitle({ start: d(1), end: d(3), photoIds: [] }, 0)).toBe("1 to 3 Jun 2026");
  });
});

describe("safeAlbumName", () => {
  it("removes characters Android folders cannot hold", () => {
    expect(safeAlbumName('Food/drinks: "best"?')).toBe("Food drinks best");
  });
  it("never returns an empty name", () => {
    expect(safeAlbumName("///")).toBe("Album");
  });
});

describe("albumPlan", () => {
  it("names albums after the trip and group, and skips empty groups", () => {
    const plan = albumPlan("1 Jun 2026", [
      { name: "Food", photoIds: ["a", "b"] },
      { name: "Empty", photoIds: [] },
    ]);
    expect(plan).toEqual([{ name: "1 Jun 2026 - Food", photoIds: ["a", "b"] }]);
  });

  it("keeps names unique", () => {
    const plan = albumPlan("T", [
      { name: "Food", photoIds: ["a"] },
      { name: "food", photoIds: ["b"] },
    ]);
    expect(plan.map((p) => p.name)).toEqual(["T - Food", "T - food (2)"]);
  });

  it("can leave out the Not sure group", () => {
    const plan = albumPlan("T", [{ name: "Not sure", photoIds: ["a"] }], { skip: ["Not sure"] });
    expect(plan).toEqual([]);
  });
});
