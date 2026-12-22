import { describe, expect, it } from "vitest";
import { createCorrections } from "./learn";
import { createPhoneSorter, type PhoneModel } from "./runSort";

function fake(over: Partial<PhoneModel> = {}) {
  const calls = { image: 0, text: 0, load: 0, people: 0 };
  const model: PhoneModel = {
    load: async () => void calls.load++,
    imageVector: async (uri) => {
      calls.image++;
      if (uri === "bad") throw new Error("cannot decode");
      return uri === "beach.jpg" ? [0, 1, 0] : [1, 0, 0];
    },
    textVector: async (ids) => {
      calls.text++;
      return ids.includes(1559) ? [1, 0, 0] : ids.includes(2117) ? [0, 1, 0] : [ids.length % 3 ? 0.1 : 0, 0.05, 1];
    },
    personBoxes: async (uri) => {
      calls.people++;
      return uri === "beach.jpg" ? [[0.9, 0.3]] : [];
    },
    battery: async () => ({ percent: 50, microAmpHours: null, charging: false }),
    ...over,
  };
  return { model, calls };
}
const photos = [{ id: "1", uri: "food.jpg" }, { id: "2", uri: "beach.jpg" }];
let t = 0;
const now = () => (t += 10);

describe("createPhoneSorter", () => {
  it("sorts photos on the phone and times each one", async () => {
    const { model } = fake();
    const r = await createPhoneSorter(model, now).sort("food, beach", photos);
    expect(r.groups).toEqual([{ name: "food", photoIds: ["1"] }, { name: "beach", photoIds: ["2"] }]);
    expect(r.speed.perPhotoMs).toEqual([10, 10]);
  });
  it("does not read photos again for a new request", async () => {
    const { model, calls } = fake();
    const s = createPhoneSorter(model, now);
    await s.sort("food", photos);
    const r = await s.sort("beach", photos);
    expect(calls.image).toBe(2);
    expect(calls.load).toBe(1);
    expect(r.speed.perPhotoMs).toEqual([]);
  });
  it("puts a photo it cannot read in Not sure and carries on", async () => {
    const { model } = fake();
    const r = await createPhoneSorter(model, now).sort("food", [{ id: "x", uri: "bad" }, photos[0]]);
    expect(r.groups).toEqual([{ name: "food", photoIds: ["1"] }, { name: "Not sure", photoIds: ["x"] }]);
    expect(r.speed.failed).toBe(1);
  });
  it("refuses an empty request before doing any work", async () => {
    const { model, calls } = fake();
    await expect(createPhoneSorter(model, now).sort(" ", photos)).rejects.toThrow("Type at least one group");
    expect(calls.load).toBe(0);
  });
  it("reports progress", async () => {
    const { model } = fake();
    const seen: string[] = [];
    await createPhoneSorter(model, now).sort("food", photos, (d, n) => seen.push(`${d}/${n}`));
    expect(seen).toEqual(["1/2", "2/2"]);
  });
  it("looks for people only when asked, and once per photo", async () => {
    const { model, calls } = fake();
    const s = createPhoneSorter(model, now);
    await s.sort("food", photos);
    expect(calls.people).toBe(0);
    const r = await s.sort("people, no people", photos);
    expect(r.groups).toEqual([{ name: "people", photoIds: ["2"] }, { name: "no people", photoIds: ["1"] }]);
    await s.sort("orang", photos);
    expect(calls.people).toBe(2);
  });
  it("does not run the picture model when only people were asked for", async () => {
    const { model, calls } = fake();
    await createPhoneSorter(model, now).sort("people", photos);
    expect(calls.image).toBe(0);
    expect(calls.text).toBe(0);
  });
  it("puts a photo in Not sure when the people check fails, and counts it once", async () => {
    const { model } = fake({ personBoxes: async () => Promise.reject(new Error("cannot decode")) });
    const r = await createPhoneSorter(model, now).sort("food, people", [{ id: "x", uri: "bad" }]);
    expect(r.groups).toEqual([{ name: "Not sure", photoIds: ["x"] }]);
    expect(r.speed.failed).toBe(1);
  });

  describe("learning from the user", () => {
    const disk = () => {
      let v: string | null = null;
      return { getItem: async () => v, setItem: async (_: string, next: string) => void (v = next) };
    };
    it("keeps a moved photo where the user put it, also after a restart and in the other language", async () => {
      const store = disk();
      const s = createPhoneSorter(fake().model, now, createCorrections(store));
      await s.sort("food, beach", photos);
      await s.move("food, beach", "1", "food", "beach");
      expect((await s.sort("food, beach", photos)).groups).toEqual([{ name: "beach", photoIds: ["1", "2"] }]);
      const later = createPhoneSorter(fake().model, now, createCorrections(store));
      expect((await later.sort("makanan, pantai", photos)).groups).toEqual([{ name: "pantai", photoIds: ["1", "2"] }]);
    });
    it("remembers 'Not sure' as an answer too", async () => {
      const s = createPhoneSorter(fake().model, now, createCorrections(disk()));
      await s.sort("food", photos);
      await s.move("food", "1", "food", "Not sure");
      expect((await s.sort("food", photos)).groups).toEqual([{ name: "Not sure", photoIds: ["1", "2"] }]);
    });
    it("works for people groups", async () => {
      const s = createPhoneSorter(fake().model, now, createCorrections(disk()));
      await s.sort("people, no people", photos);
      await s.move("people, no people", "1", "no people", "people");
      expect((await s.sort("orang, tanpa orang", photos)).groups).toEqual([{ name: "orang", photoIds: ["1", "2"] }]);
    });
  });
});
