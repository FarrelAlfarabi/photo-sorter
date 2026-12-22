import { describe, expect, it } from "vitest";
import { addAlbums, collectPhotos, parseAlbumIds } from "./ownAlbums";

/** A library that hands out photos in pages of two. */
const library = (items: { id: string; albumId?: string }[]) => {
  let calls = 0;
  const page = async (after?: string) => {
    calls++;
    const from = after ? Number(after) : 0;
    return { assets: items.slice(from, from + 2), endCursor: String(from + 2), hasNextPage: from + 2 < items.length };
  };
  return { page, calls: () => calls };
};

describe("collectPhotos", () => {
  it("skips copies in albums the app made, so they do not come back as duplicates", async () => {
    const lib = library([{ id: "copy", albumId: "mine" }, { id: "a", albumId: "camera" }, { id: "b" }]);
    expect((await collectPhotos(lib.page, 10, new Set(["mine"]))).map((x) => x.id)).toEqual(["a", "b"]);
  });
  it("still fills the limit when copies take up the first pages, then stops reading", async () => {
    const lib = library([
      { id: "c1", albumId: "mine" }, { id: "c2", albumId: "mine" }, { id: "a" }, { id: "b" }, { id: "c" }, { id: "d" },
    ]);
    expect((await collectPhotos(lib.page, 2, new Set(["mine"]))).map((x) => x.id)).toEqual(["a", "b"]);
    expect(lib.calls()).toBe(2);
  });
  it("never returns more than the limit", async () => {
    const lib = library([{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }]);
    expect(await collectPhotos(lib.page, 3, new Set())).toHaveLength(3);
  });
});

describe("remembered albums", () => {
  it("adds new album ids once", () => {
    expect(addAlbums(["1"], ["1", "2"])).toEqual(["1", "2"]);
  });
  it("reads broken or missing storage as no albums", () => {
    expect(parseAlbumIds(null)).toEqual([]);
    expect(parseAlbumIds("{oops")).toEqual([]);
    expect(parseAlbumIds('{"a":1}')).toEqual([]);
    expect(parseAlbumIds('["1",2]')).toEqual(["1"]);
  });
});
