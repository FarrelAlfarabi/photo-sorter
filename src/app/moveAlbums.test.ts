import { describe, expect, it } from "vitest";
import type { MadeAlbums } from "./madeAlbums";
import { moveAlbums, putBack, undoAlbums, type FilePhone, type Spot } from "./moveAlbums";

/** A phone with these photos in its folders. */
function phone(files: Record<string, string>, over: Partial<FilePhone> = {}) {
  const spots = new Map<string, Spot>(Object.entries(files).map(([id, folder]) => [id, { id, folder, name: `${id}.jpg`, uri: `file:///${folder}${id}.jpg` }]));
  const asked: string[][] = [];
  const it: FilePhone = {
    spots: async (ids) => ids.flatMap((id) => spots.get(id) ?? []),
    askChange: async (ids) => (asked.push(ids), true),
    moveTo: async (id, folder, name) => {
      const now = spots.get(id)!;
      const next = name ?? now.name;
      spots.set(id, { id, folder, name: next, uri: `file:///${folder}${next}` });
    },
    ...over,
  };
  return { it, spots, asked };
}
const camera = "DCIM/Camera/";
const chat = "Android/media/com.whatsapp/WhatsApp/Media/WhatsApp Images/";
const plan = [{ name: "Bali - food", photoIds: ["1", "2"] }, { name: "Bali - beach", photoIds: ["3"] }];
const quiet = () => undefined;
const save = async () => undefined;

describe("moving photos into albums", () => {
  it("moves each photo after one question and remembers where it was", async () => {
    const p = phone({ 1: camera, 2: camera, 3: "Pictures/Old/" });
    const out = await moveAlbums(plan, p.it, save, quiet);
    expect(p.asked).toEqual([["1", "2", "3"]]);
    expect([...p.spots.values()].map((s) => s.folder)).toEqual(["Pictures/Bali - food/", "Pictures/Bali - food/", "Pictures/Bali - beach/"]);
    expect(out!.made).toEqual({
      names: ["Bali - food", "Bali - beach"],
      copies: [],
      moved: [{ id: "1", folder: camera, name: "1.jpg" }, { id: "2", folder: camera, name: "2.jpg" }, { id: "3", folder: "Pictures/Old/", name: "3.jpg" }],
    });
    expect(out!.uris["1"]).toBe("file:///Pictures/Bali - food/1.jpg");
    expect(out!.mustCopy).toEqual([]);
  });
  it("does nothing at all when the user says no", async () => {
    const p = phone({ 1: camera, 2: camera, 3: camera }, { askChange: async () => false, moveTo: async () => Promise.reject(new Error("must not move")) });
    expect(await moveAlbums(plan, p.it, save, quiet)).toBeNull();
  });
  it("leaves photos that Android would not let it put back, to be copied", async () => {
    const p = phone({ 1: camera, 2: chat, 3: chat });
    const out = await moveAlbums(plan, p.it, save, quiet);
    expect(p.asked).toEqual([["1"]]);
    expect(p.spots.get("2")!.folder).toBe(chat);
    expect(out!.mustCopy).toEqual([{ name: "Bali - food", photoIds: ["2"] }, { name: "Bali - beach", photoIds: ["3"] }]);
    expect(out!.made.names).toEqual(["Bali - food"]);
  });
  it("asks nothing when no photo can be moved", async () => {
    const p = phone({ 1: chat, 2: chat, 3: chat });
    expect((await moveAlbums(plan, p.it, save, quiet))!.mustCopy).toEqual(plan);
    expect(p.asked).toEqual([]);
  });
  it("writes the old folders down before the first photo moves, so nothing is lost when the app is closed halfway", async () => {
    const saved: MadeAlbums[] = [];
    let first: number | null = null;
    const p = phone({ 1: camera, 2: camera, 3: camera });
    const move = p.it.moveTo;
    await moveAlbums(plan, { ...p.it, moveTo: async (...a) => ((first ??= saved.length), move(...a)) }, async (m) => void saved.push(structuredClone(m)), quiet);
    expect(first).toBe(1);
    expect(saved[0].moved!.map((m) => m.id)).toEqual(["1", "2", "3"]);
  });
  it("only counts photos that Android really has in the new folder", async () => {
    const p = phone({ 1: camera, 2: camera, 3: camera });
    const move = p.it.moveTo;
    const steps: string[] = [];
    const out = await moveAlbums(plan, { ...p.it, moveTo: async (id, f, n) => (id === "1" ? undefined : id === "3" ? Promise.reject(new Error("full")) : move(id, f, n)) }, save, (d, t) => steps.push(`${d}/${t}`));
    expect(out!.made.moved!.map((m) => m.id)).toEqual(["2"]);
    expect(out!.made.names).toEqual(["Bali - food"]);
    expect(steps.at(-1)).toBe("3/3");
  });
  it("adds to albums made before, and leaves a photo that is already in the album", async () => {
    const p = phone({ 1: "Pictures/Bali - food/", 2: camera, 3: camera });
    const before = { names: ["Bali - sky"], copies: ["9"], moved: [{ id: "8", folder: camera, name: "8.jpg" }] };
    const out = await moveAlbums(plan, p.it, save, quiet, before);
    expect(out!.made.names).toEqual(["Bali - sky", "Bali - food", "Bali - beach"]);
    expect(out!.made.copies).toEqual(["9"]);
    expect(out!.made.moved!.map((m) => m.id)).toEqual(["8", "2", "3"]);
  });
  it("asks in parts of 500, and a no later on only leaves the rest where it is", async () => {
    const ids = Array.from({ length: 700 }, (_, i) => `${i}`);
    let n = 0;
    const p = phone(Object.fromEntries(ids.map((id) => [id, camera])), { askChange: async () => n++ === 0 });
    const out = await moveAlbums([{ name: "a", photoIds: ids }], p.it, save, quiet);
    expect(out!.made.moved).toHaveLength(500);
  });
});

describe("putting moved photos back", () => {
  const moved = [{ id: "1", folder: camera, name: "1.jpg" }, { id: "2", folder: camera, name: "2.jpg" }];
  it("gives each photo its old folder and name", async () => {
    const p = phone({ 1: "Pictures/a/", 2: "Pictures/a/" });
    p.spots.set("1", { ...p.spots.get("1")!, name: "1 (1).jpg" });
    const out = await putBack(moved, p.it);
    expect(out.left).toEqual([]);
    expect(p.spots.get("1")).toMatchObject({ folder: camera, name: "1.jpg" });
    expect(out.uris["1"]).toBe("file:///DCIM/Camera/1.jpg");
  });
  it("skips photos that are back or deleted already", async () => {
    const p = phone({ 1: camera });
    expect((await putBack(moved, p.it)).left).toEqual([]);
    expect(p.asked).toEqual([]);
  });
  it("keeps what could not be put back, so the user can try again", async () => {
    const no = phone({ 1: "Pictures/a/", 2: "Pictures/a/" }, { askChange: async () => false });
    expect((await putBack(moved, no.it)).left).toEqual(moved);
    const p = phone({ 1: "Pictures/a/", 2: "Pictures/a/" });
    const move = p.it.moveTo;
    expect((await putBack(moved, { ...p.it, moveTo: async (id, f, n) => (id === "1" ? Promise.reject(new Error("x")) : move(id, f, n)) })).left).toEqual([moved[0]]);
  });
});

describe("undo", () => {
  const made: MadeAlbums = { names: ["a"], copies: ["7", "8"], moved: [{ id: "1", folder: camera, name: "1.jpg" }] };
  it("trashes the copies and puts the moved photos back", async () => {
    const p = phone({ 1: "Pictures/a/" });
    const trashed: string[][] = [];
    const out = await undoAlbums(made, p.it, async (ids) => (trashed.push(ids), ids.length));
    expect(out.left).toBeNull();
    expect(trashed).toEqual([["7", "8"]]);
    expect(out.uris).toEqual({ 1: "file:///DCIM/Camera/1.jpg" });
  });
  it("keeps the record of what is not undone yet", async () => {
    const p = phone({ 1: "Pictures/a/" }, { askChange: async () => false });
    expect((await undoAlbums(made, p.it, async () => 2)).left).toEqual({ ...made, copies: [] });
    expect((await undoAlbums(made, phone({}).it, async () => 0)).left).toEqual({ names: ["a"], copies: ["7", "8"], moved: [] });
  });
});
