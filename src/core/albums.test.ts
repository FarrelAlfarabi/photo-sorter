import { describe, expect, it } from "vitest";
import { albumPlan, albumsText, createLabel, safeAlbumName, shortList, tripTitle } from "./albums";

describe("tripTitle", () => {
  it("shows one date for a one-day trip and a range otherwise", () => {
    const d = (day: number) => Date.UTC(2026, 5, day, 10);
    expect(tripTitle({ start: d(1), end: d(1) }, 0)).toBe("1 Jun 2026");
    expect(tripTitle({ start: d(1), end: d(3) }, 0)).toBe("1 to 3 Jun 2026");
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

describe("createLabel", () => {
  const album = (name: string, n: number) => ({ name, photoIds: Array.from({ length: n }, (_, i) => `${i}`) });
  it("says how much will be copied", () => {
    expect(createLabel([album("a", 3), album("b", 9)], false)).toBe("Create 2 albums, copy 12 photos");
    expect(createLabel([album("a", 1)], false)).toBe("Create 1 album, copy 1 photo");
  });
  it("says more when some albums were made already", () => {
    expect(createLabel([album("a", 2)], true)).toBe("Create 1 more album, copy 2 photos");
  });
  it("says move when the photos will move", () => {
    expect(createLabel([album("a", 2)], false, "move")).toBe("Create 1 album, move 2 photos");
  });
  it("asks for a tick when there is nothing to create", () => {
    expect(createLabel([], false)).toBe("Tick an album to create it");
  });
});

describe("shortList", () => {
  it("names the first few and counts the rest", () => {
    expect(shortList(["a", "b"])).toBe("a, b");
    expect(shortList(["a", "b", "c", "d", "e"])).toBe("a, b, c and 2 more");
  });
});

describe("albumsText", () => {
  const plan = [{ name: "1 to 3 Jun 2026 - food", photoIds: ["a", "b"] }, { name: "1 to 3 Jun 2026 - beach", photoIds: ["c"] }];
  it("says what is in the gallery now, and under which name", () => {
    expect(albumsText(plan, 2, 3)).toBe(
      'Your gallery now has 2 new albums with 3 photos, such as "1 to 3 Jun 2026 - food". The photos were copied, so the originals are still where they were. Some gallery apps put new albums further down the list. Tap Undo to remove them.',
    );
  });
  it("says what was moved, and what was copied because it could not be put back", () => {
    expect(albumsText(plan, 2, 3, { moved: 3, mustCopy: 0 })).toBe(
      'Your gallery now has 2 new albums with 3 photos, such as "1 to 3 Jun 2026 - food". 3 photos were moved out of their old folder. Some gallery apps put new albums further down the list. Tap Undo to put everything back.',
    );
    expect(albumsText(plan, 2, 3, { moved: 2, mustCopy: 1 })).toContain("2 photos were moved out of their old folder. 1 photo was copied instead, because Android would not let the app put it back later.");
  });
  it("is honest when some photos could not be copied", () => {
    expect(albumsText(plan, 2, 2)).toMatch(/^Only 2 of 3 photos could be copied\. Your gallery now has 2 new albums with 2 photos/);
  });
});
