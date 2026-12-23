import { describe, expect, it } from "vitest";
import type { PhotoMeta } from "../core/types";
import { createSavedScan, withoutPhotos, type SavedScan } from "./savedScan";

function disk(limit = Infinity) {
  const data = new Map<string, string>();
  return {
    data,
    getItem: async (k: string) => data.get(k) ?? null,
    setItem: async (k: string, v: string) => {
      if (v.length > limit) throw new Error("too big");
      data.set(k, v);
    },
    removeItem: async (k: string) => void data.delete(k),
  };
}
const photo = (id: string): PhotoMeta => ({ id, takenAt: 5, width: 1, height: 1, filename: `${id}.jpg`, lat: 1, lon: 2 });
const scan: SavedScan = {
  choice: { kind: "dates", from: "2026-12-01", to: "2026-12-22" },
  photos: ["a", "b", "c"].map(photo),
  uris: { a: "file://a", b: "file://b", c: "file://c" },
  notes: ["Stopped."],
  plan: {
    mode: "suggest-only",
    cuts: [{ id: "b", reason: "duplicate", keptId: "a" }, { id: "c", reason: "screenshot" }],
    bursts: [{ bestId: "a", ids: ["a", "b"] }],
  },
};
const all = async (photos: PhotoMeta[]) => new Set(photos.map((p) => p.id));

describe("the last scan", () => {
  it("is still there after the app was closed", async () => {
    const d = disk();
    await createSavedScan(d).save(scan);
    expect(await createSavedScan(d).load(all)).toEqual(scan);
  });
  it("leaves out photos that were deleted since", async () => {
    const d = disk();
    await createSavedScan(d).save(scan);
    const back = await createSavedScan(d).load(async () => new Set(["a", "b"]));
    expect(back!.photos.map((p) => p.id)).toEqual(["a", "b"]);
    expect(back!.uris).toEqual({ a: "file://a", b: "file://b" });
    expect(back!.plan.cuts.map((c) => c.id)).toEqual(["b"]);
  });
  it("no longer calls a photo a duplicate when the one to keep is gone", async () => {
    const d = disk();
    await createSavedScan(d).save(scan);
    const back = await createSavedScan(d).load(async () => new Set(["b", "c"]));
    expect(back!.plan.cuts.map((c) => c.id)).toEqual(["c"]);
    expect(back!.plan.bursts).toEqual([]);
  });
  it("keeps a scan from an older app, but not its duplicates, since that check was too easy to fool", async () => {
    const d = disk();
    d.data.set("lastScan.v1", "1");
    d.data.set("lastScan.v1.0", JSON.stringify(scan));
    const back = (await createSavedScan(d).load(all))!;
    expect(back.photos).toHaveLength(3);
    expect(back.plan.cuts.map((c) => c.id)).toEqual(["c"]);
    expect(back.plan.bursts).toEqual([]);
    expect(back.notes).toEqual(["Stopped.", "Scan again to find duplicates. This version checks them better."]);
    await createSavedScan(d).save(back);
    expect((await createSavedScan(d).load(all))!.notes).toEqual(back.notes);
  });
  it("is gone when every photo is gone, or after clear", async () => {
    const d = disk();
    const s = createSavedScan(d);
    await s.save(scan);
    expect(await s.load(async () => new Set())).toBeNull();
    await s.save(scan);
    await s.clear();
    expect(await s.load(all)).toBeNull();
    expect(d.data.size).toBe(0);
  });
  it("is cut in parts, since the phone cannot read one very long text", async () => {
    const d = disk(400_000);
    const big = { ...scan, photos: Array.from({ length: 9000 }, (_, i) => photo(`p${i}`)) };
    await createSavedScan(d).save(big);
    expect(d.data.size).toBeGreaterThan(2);
    expect((await createSavedScan(d).load(all))!.photos).toHaveLength(9000);
    await createSavedScan(d).save(scan);
    expect((await createSavedScan(d).load(all))!.photos).toHaveLength(3);
    expect(d.data.size).toBe(2);
  });
  it("never breaks the app: no room or broken data means no saved scan", async () => {
    const full = disk(10);
    await createSavedScan(full).save(scan);
    expect(await createSavedScan(full).load(all)).toBeNull();
    const d = disk();
    await createSavedScan(d).save(scan);
    for (const k of d.data.keys()) if (k.includes("v1.")) d.data.set(k, "{oops");
    expect(await createSavedScan(d).load(all)).toBeNull();
  });
});

describe("two saved scans", () => {
  it("do not touch each other, so finding junk never costs the user the last scan", async () => {
    const store = disk();
    const [last, junk] = [createSavedScan(store), createSavedScan(store, "junk")];
    await last.save(scan);
    await junk.save({ ...scan, name: "junk" });
    expect((await last.load(all))?.name).toBeUndefined();
    await last.clear();
    expect((await junk.load(all))?.name).toBe("junk");
  });
});

describe("withoutPhotos", () => {
  it("keeps the scan after photos went to the trash, minus those photos", () => {
    const left = withoutPhotos(scan, new Set(["b"]));
    expect(left.photos.map((p) => p.id)).toEqual(["a", "c"]);
    expect(left.plan.cuts.map((c) => c.id)).toEqual(["c"]);
    expect(left.plan.bursts).toEqual([]);
    expect(left.uris).toEqual({ a: "file://a", c: "file://c" });
    expect(left.choice).toEqual(scan.choice);
  });
  it("also drops them from photos picked by hand", () => {
    const left = withoutPhotos({ ...scan, choice: { kind: "picked", ids: ["a", "b", "c"] } }, new Set(["b", "c"]));
    expect(left.choice).toEqual({ kind: "picked", ids: ["a"] });
  });
});
