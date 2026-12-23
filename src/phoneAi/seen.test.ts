import { describe, expect, it } from "vitest";
import { createSeenStore, type SeenFile } from "./seen";

function file(start = new Uint8Array(0)) {
  const f = { bytes: start, cleared: 0 };
  const disk: SeenFile = {
    readSeen: async () => f.bytes,
    addSeen: async (more) => {
      const next = new Uint8Array(f.bytes.length + more.length);
      next.set(f.bytes);
      next.set(more, f.bytes.length);
      f.bytes = next;
    },
    clearSeen: async () => {
      f.cleared++;
      f.bytes = new Uint8Array(0);
    },
  };
  return { f, disk };
}
const vector = Float32Array.from([0.1, -0.25, 1 / 3]);

describe("the store of what the model saw", () => {
  it("gives back exactly the same numbers", async () => {
    const { disk } = file();
    await createSeenStore(disk).add("12|IMG é.jpg|5", { vector, share: 0.123456789 });
    await createSeenStore(disk).add("13|b|6", { vector });
    const back = await createSeenStore(disk).load();
    expect([...back.keys()]).toEqual(["12|IMG é.jpg|5", "13|b|6"]);
    expect(back.get("12|IMG é.jpg|5")).toEqual({ vector, share: 0.123456789 });
    expect(back.get("13|b|6")).toEqual({ vector });
  });
  it("uses the last record of a photo", async () => {
    const { disk } = file();
    const s = createSeenStore(disk);
    await s.add("1", { vector });
    await s.add("1", { vector, share: 0.5 });
    expect((await s.load()).get("1")!.share).toBe(0.5);
  });
  it("starts over when the file is broken, such as after the phone died halfway", async () => {
    const { f, disk } = file();
    await createSeenStore(disk).add("1", { vector });
    f.bytes = f.bytes.slice(0, -3);
    expect((await createSeenStore(disk).load()).size).toBe(0);
    expect(f.cleared).toBe(1);
    f.bytes = Uint8Array.from({ length: 50 }, (_, i) => (i * 91) % 256);
    expect((await createSeenStore(disk).load()).size).toBe(0);
  });
  it("starts over when the file gets very big", async () => {
    const { f, disk } = file();
    const s = createSeenStore(disk, 100);
    for (let i = 0; i < 5; i++) await s.add(`${i}`, { vector });
    expect((await s.load()).size).toBe(0);
    expect(f.cleared).toBe(1);
  });
});
