import { describe, expect, it } from "vitest";
import type { Choice } from "../core/choice";
import { whenTaken } from "../device/convert";
import { daysAround, newestPhotos, photosFor, stillThere, type Find, type Library, type LibraryPhoto } from "./choosePhotos";

const at = (day: number, hour = 12) => new Date(2026, 5, day, hour).getTime();
const p = (id: string, creationTime: number, extra: Partial<LibraryPhoto> = {}): LibraryPhoto => ({
  id, filename: `${id}.jpg`, width: 1, height: 1, creationTime, modificationTime: creationTime, albumId: "camera", ...extra,
});

/** Behaves like Android's photo list: pages of 2, and undated photos (time 0) never match a date search. */
function phone(all: LibraryPhoto[]) {
  const handedOut = new Set<string>();
  const library: Library = {
    async page(find: Find, after?: string) {
      const hits = all
        .filter((x) => !find.album || x.albumId === find.album)
        .filter((x) => !find.between || (x.creationTime > 0 && x.creationTime >= find.between.start && x.creationTime < find.between.end))
        .sort((a, b) => (find.oldestFirst ? 1 : -1) * (a[find.sortBy] - b[find.sortBy]));
      const from = Number(after ?? 0);
      const assets = hits.slice(from, from + 2);
      assets.forEach((a) => handedOut.add(a.id));
      return { assets, endCursor: String(from + 2), hasNextPage: from + 2 < hits.length };
    },
    async byId(id: string) {
      return all.find((x) => x.id === id) ?? null;
    },
  };
  return { library, handedOut };
}

const run = async (all: LibraryPhoto[], choice: Choice, own: string[] = []) =>
  (await photosFor(choice, phone(all).library, new Set(own))).map((x) => x.id);

describe("photosFor", () => {
  const all = [
    p("new", at(20)),
    p("late", at(3, 23)),
    p("early", at(1, 0)),
    p("before", at(1, 0) - 1),
    p("IMG-20260602-WA0001", 0, { modificationTime: at(25), albumId: "whatsapp" }),
    p("IMG-20260615-WA0002", 0, { modificationTime: at(25), albumId: "whatsapp" }),
  ];

  it("dates: gives only photos from those days, first and last day in full", async () => {
    expect(await run(all, { kind: "dates", from: "2026-06-01", to: "2026-06-03" })).toEqual(["late", "IMG-20260602-WA0001", "early"]);
  });

  it("albums: gives only photos in those albums", async () => {
    expect(await run(all, { kind: "albums", ids: ["whatsapp"] })).toEqual(["IMG-20260615-WA0002", "IMG-20260602-WA0001"]);
    expect(await run(all, { kind: "albums", ids: ["whatsapp", "camera"] })).toHaveLength(6);
  });

  it("picked: gives only the picked ones, and skips any that were deleted since", async () => {
    expect(await run(all, { kind: "picked", ids: ["early", "gone", "new"] })).toEqual(["new", "early"]);
  });

  it("an unfinished choice gives nothing, never the whole library", async () => {
    for (const choice of [{ kind: "albums", ids: [] }, { kind: "picked", ids: [] }] as Choice[]) {
      expect(await run(all, choice)).toEqual([]);
    }
  });

  it("never gives copies from albums the app made", async () => {
    const withCopy = [...all, p("copy", at(2), { albumId: "mine" })];
    expect(await run(withCopy, { kind: "dates", from: "2026-06-01", to: "2026-06-03" }, ["mine"])).not.toContain("copy");
  });

  it("has no hidden limit", async () => {
    const many = Array.from({ length: 1201 }, (_, i) => p(`m${i}`, at(2) + i));
    expect(await run(many, { kind: "dates", from: "2026-06-02", to: "2026-06-02" })).toHaveLength(1201);
  });
});

describe("newestPhotos", () => {
  it("gives the newest ones for the picking screen, undated photos included, without copies the app made", async () => {
    const all = [p("new", at(20)), p("copy", at(21), { albumId: "mine" }), p("late", at(3)), p("old", at(1)), p("IMG-20260615-WA0002", 0, { modificationTime: at(25) })];
    const out = await newestPhotos(phone(all).library, new Set(["mine"]), 3);
    expect(out.map((x) => x.id)).toEqual(["new", "IMG-20260615-WA0002", "late"]);
  });
});

describe("daysAround", () => {
  const all = [p("a1", at(1, 9)), p("a2", at(1, 15)), p("b", at(2)), p("trip", at(10)), p("c", at(12)), p("far", at(28)),
    p("Screenshot_1", at(11)), p("chat", 0), p("mine", at(9), { albumId: "own" })];
  const around = async (limit: number) =>
    (await daysAround([at(10)], phone(all).library, new Set(["own"]), limit)).map((x) => x.id);

  it("gives one other photo per day, to learn where the user normally is", async () => {
    expect((await around(99)).sort()).toEqual(["a2", "b", "c", "far"]);
  });
  it("takes the nearest days when there are more than it may read", async () => {
    expect(await around(2)).toEqual(["c", "b"]);
  });
  it("gives nothing when nothing was chosen", async () => {
    expect(await daysAround([], phone(all).library, new Set(), 99)).toEqual([]);
  });
});

describe("stillThere", () => {
  const all = [p("a", at(1)), p("b", at(2)), p("c", at(3)), p("undated", 0)];
  const saved = (x: LibraryPhoto) => ({ id: x.id, filename: x.filename, ...whenTaken(x) });
  it("gives the photos that are still on the phone", async () => {
    const gone = saved(p("gone", at(1)));
    expect(await stillThere([saved(all[0]), gone, saved(all[3])], phone(all).library)).toEqual(new Set(["a", "undated"]));
  });
  it("is not fooled when Android gave the number of a deleted photo to another one", async () => {
    const renamed = { ...saved(all[0]), filename: "other.jpg" };
    const redated = { ...saved(all[1]), takenAt: at(9) };
    expect(await stillThere([renamed, redated], phone(all).library)).toEqual(new Set());
  });
  it("stops reading the list once it has them all", async () => {
    const { library, handedOut } = phone(all);
    await stillThere([saved(all[2])], library);
    expect(handedOut.has("a")).toBe(false);
  });
});
