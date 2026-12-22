import { describe, expect, it } from "vitest";
import { createCorrections, groupKey, lift, MAX_CORRECTIONS, type Correction } from "./learn";

const memory = (start: string | null = null) => {
  let value = start;
  return { getItem: async () => value, setItem: async (_k: string, v: string) => void (value = v), read: () => value };
};
const x = Float32Array.from([1, 0, 0]);
const nearX = Float32Array.from([0.9, Math.sqrt(1 - 0.81), 0]);
const far = Float32Array.from([0, 0, 1]);
const toFood: Correction = { photoId: "p", vector: x, from: "beach", to: "food" };

describe("groupKey", () => {
  it("is the same for the same meaning in both languages", () => {
    expect(groupKey({ name: "Makanan", words: ["food"] })).toBe(groupKey({ name: "food", words: ["Food"] }));
  });
  it("tells people groups apart", () => {
    expect(groupKey({ name: "a", words: [], people: "with" })).not.toBe(groupKey({ name: "b", words: [], people: "without" }));
  });
});

describe("lift", () => {
  it("pulls look-alikes towards the new group and away from the old one", () => {
    expect(lift([toFood], nearX, "food")).toBeCloseTo(4 * 0.2);
    expect(lift([toFood], nearX, "beach")).toBeCloseTo(-4 * 0.2);
  });
  it("leaves other photos and other groups alone", () => {
    expect(lift([toFood], far, "food")).toBe(0);
    expect(lift([toFood], nearX, "city")).toBe(0);
  });
  it("ignores what an older model saw", () => {
    expect(lift([{ ...toFood, vector: Float32Array.from([1, 0]) }], nearX, "food")).toBe(0);
  });
  it("works without a picture vector", () => {
    expect(lift([{ ...toFood, vector: null }], nearX, "food")).toBe(0);
  });
});

describe("createCorrections", () => {
  it("remembers after the app is closed", async () => {
    const disk = memory();
    await createCorrections(disk).add(toFood);
    const [again] = await createCorrections(disk).all();
    expect(again).toMatchObject({ photoId: "p", from: "beach", to: "food" });
    expect(again.vector![0]).toBeCloseTo(1, 1);
  });
  it("keeps the last word when a photo is moved twice", async () => {
    const c = createCorrections(memory());
    await c.add(toFood);
    await c.add({ ...toFood, from: "food", to: "beach" });
    expect((await c.all()).map((k) => k.to)).toEqual(["beach"]);
  });
  it("forgets everything on reset", async () => {
    const disk = memory();
    const c = createCorrections(disk);
    await c.add(toFood);
    await c.clear();
    expect(await c.all()).toEqual([]);
    expect(await createCorrections(disk).all()).toEqual([]);
  });
  it("starts empty when the saved data is broken", async () => {
    expect(await createCorrections(memory("{oops")).all()).toEqual([]);
    expect(await createCorrections(memory('{"a":1}')).all()).toEqual([]);
  });
  it("drops the oldest when full", async () => {
    const c = createCorrections(memory());
    for (let i = 0; i <= MAX_CORRECTIONS; i++) await c.add({ ...toFood, photoId: `p${i}` });
    const all = await c.all();
    expect(all).toHaveLength(MAX_CORRECTIONS);
    expect(all[0].photoId).toBe("p1");
  });
});
