import { describe, expect, it } from "vitest";
import { createCorrections } from "./learn";
import type { Known } from "./known";
import type { Seen } from "./seen";
import { createPhoneSorter, type PhoneModel, type PhonePhoto } from "./runSort";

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
      return ids.includes(627) ? [1, 0, 0] : ids.includes(2178) ? [0, 1, 0] : [ids[0] % 3 ? 0.1 : 0, 0.05, 1];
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
/** Nothing is known up front, and pictures whose third number is -1 are screens. */
const none: Known = { word: () => undefined, isNotPhoto: (v) => v[2] < -0.5 };
const photos = [{ id: "1", uri: "food.jpg" }, { id: "2", uri: "beach.jpg" }];
let t = 0;
const now = () => (t += 10);

describe("createPhoneSorter", () => {
  it("sorts photos on the phone and times each one", async () => {
    const { model } = fake();
    const r = await createPhoneSorter(model, now, undefined, none).sort("food, beach", photos);
    expect(r.groups).toEqual([{ name: "food", photoIds: ["1"] }, { name: "beach", photoIds: ["2"] }]);
    expect(r.speed.perPhotoMs).toEqual([10, 10]);
  });
  it("does not read photos again for a new request", async () => {
    const { model, calls } = fake();
    const s = createPhoneSorter(model, now, undefined, none);
    await s.sort("food", photos);
    const r = await s.sort("beach", photos);
    expect(calls.image).toBe(2);
    expect(calls.load).toBe(1);
    expect(r.speed.perPhotoMs).toEqual([]);
  });
  it("puts a photo it cannot read in Not sure and carries on", async () => {
    const { model } = fake();
    const r = await createPhoneSorter(model, now, undefined, none).sort("food", [{ id: "x", uri: "bad" }, photos[0]]);
    expect(r.groups).toEqual([{ name: "food", photoIds: ["1"] }, { name: "Not sure", photoIds: ["x"] }]);
    expect(r.speed.failed).toBe(1);
  });
  it("refuses an empty request before doing any work", async () => {
    const { model, calls } = fake();
    await expect(createPhoneSorter(model, now, undefined, none).sort(" ", photos)).rejects.toThrow("Type at least one group");
    expect(calls.load).toBe(0);
  });
  it("reports progress", async () => {
    const { model } = fake();
    const seen: string[] = [];
    await createPhoneSorter(model, now, undefined, none).sort("food", photos, (d, n) => seen.push(`${d}/${n}`));
    expect(seen).toEqual(["1/2", "2/2"]);
  });
  it("looks for people only when asked, and once per photo", async () => {
    const { model, calls } = fake();
    const s = createPhoneSorter(model, now, undefined, none);
    await s.sort("food", photos);
    expect(calls.people).toBe(0);
    const r = await s.sort("people, no people", photos);
    expect(r.groups).toEqual([{ name: "people", photoIds: ["2"] }, { name: "no people", photoIds: ["1"] }]);
    await s.sort("orang", photos);
    expect(calls.people).toBe(2);
  });
  it("looks at the picture for a people request too, so a screenshot with a face stays out", async () => {
    const { model, calls } = fake({ imageVector: async () => [0, 0, -1], personBoxes: async () => [[0.9, 0.4]] });
    const r = await createPhoneSorter(model, now, undefined, none).sort("people", photos);
    expect(r.groups).toEqual([{ name: "Not sure", photoIds: ["1", "2"] }]);
    expect(calls.text).toBe(0);
  });
  it("does not run the word model for words the app already knows", async () => {
    const { model, calls } = fake();
    const all: Known = { ...none, word: (w) => (w === "food" ? [1, 0, 0] : [0, 0.05, 1]) };
    const r = await createPhoneSorter(model, now, undefined, all).sort("food", [photos[0]]);
    expect(r.groups).toEqual([{ name: "food", photoIds: ["1"] }]);
    expect(calls.text).toBe(0);
  });
  it("puts a photo in Not sure when the people check fails, and counts it once", async () => {
    const { model } = fake({ personBoxes: async () => Promise.reject(new Error("cannot decode")) });
    const r = await createPhoneSorter(model, now, undefined, none).sort("food, people", [{ id: "x", uri: "bad" }]);
    expect(r.groups).toEqual([{ name: "Not sure", photoIds: ["x"] }]);
    expect(r.speed.failed).toBe(1);
  });

  describe("opening photos ahead", () => {
    const list = ["a", "b", "c", "d"].map((id) => ({ id, uri: `${id}.jpg` }));
    it("opens the next photos while the model reads this one", async () => {
      const log: string[] = [];
      const { model } = fake({
        openAhead: (uri, people) => void log.push(`open ${uri}${people ? " people" : ""}`),
        imageVector: async (uri) => (log.push(`read ${uri}`), [1, 0, 0]),
      });
      await createPhoneSorter(model, now, undefined, none).sort("food", list);
      expect(log).toEqual(["open a.jpg", "open b.jpg", "open c.jpg", "read a.jpg", "open d.jpg", "read b.jpg", "read c.jpg", "read d.jpg"]);
    });
    it("opens nothing that was read before", async () => {
      const opened: string[] = [];
      const { model } = fake({ openAhead: (uri, people) => void opened.push(`${uri} ${people}`) });
      const s = createPhoneSorter(model, now, undefined, none);
      await s.sort("food, people", [list[1]]);
      opened.length = 0;
      await s.sort("food, people", list.slice(0, 3));
      expect(opened).toEqual(["a.jpg true", "c.jpg true"]);
    });
  });
  it("does not look for people in a picture that goes in no group anyway", async () => {
    const { model, calls } = fake({ imageVector: async () => [0, 0, -1] });
    const r = await createPhoneSorter(model, now, undefined, none).sort("people, no people", photos);
    expect(r.groups).toEqual([{ name: "Not sure", photoIds: ["1", "2"] }]);
    expect(calls.people).toBe(0);
  });
  it("does not open such a picture again for the next request about people", async () => {
    const opened: string[] = [];
    const { model } = fake({ imageVector: async () => [0, 0, -1], openAhead: (uri) => void opened.push(uri) });
    const s = createPhoneSorter(model, now, undefined, none);
    await s.sort("people", photos);
    opened.length = 0;
    await s.sort("people", photos);
    expect(opened).toEqual([]);
  });

  describe("remembering what the model saw", () => {
    const keyed = photos.map((p) => ({ ...p, key: `${p.id}|name` }));
    const shelf = () => {
      const saved = new Map<string, Seen>();
      return { saved, load: async () => new Map(saved), add: async (key: string, seen: Seen) => void saved.set(key, seen) };
    };
    it("does not read a photo again after the app was closed", async () => {
      const store = shelf();
      const first = fake();
      const a = await createPhoneSorter(first.model, now, undefined, none, store).sort("food, beach, people", keyed);
      const later = fake();
      const b = await createPhoneSorter(later.model, now, undefined, none, store).sort("food, beach, people", keyed);
      expect(b.groups).toEqual(a.groups);
      expect([later.calls.image, later.calls.people]).toEqual([0, 0]);
    });
    it("reads a photo again when another photo got its number", async () => {
      const store = shelf();
      await createPhoneSorter(fake().model, now, undefined, none, store).sort("food", keyed);
      const later = fake();
      await createPhoneSorter(later.model, now, undefined, none, store).sort("food", [{ ...keyed[0], key: "1|other" }]);
      expect(later.calls.image).toBe(1);
    });
    it("adds the people check later when only the picture was read before", async () => {
      const store = shelf();
      await createPhoneSorter(fake().model, now, undefined, none, store).sort("food", keyed);
      const later = fake();
      const s = createPhoneSorter(later.model, now, undefined, none, store);
      expect((await s.sort("people", keyed)).groups[0]).toEqual({ name: "people", photoIds: ["2"] });
      expect([later.calls.image, later.calls.people]).toEqual([0, 2]);
      expect(store.saved.get("2|name")!.share).toBe(0.3);
    });
    it("still sorts when the phone cannot save", async () => {
      const broken = { load: async () => Promise.reject(new Error("x")), add: async () => Promise.reject(new Error("full")) };
      const r = await createPhoneSorter(fake().model, now, undefined, none, broken).sort("food", keyed);
      expect(r.groups[0]).toEqual({ name: "food", photoIds: ["1"] });
    });
    it("does not save a photo without a key", async () => {
      const store = shelf();
      await createPhoneSorter(fake().model, now, undefined, none, store).sort("food", photos);
      expect(store.saved.size).toBe(0);
    });
  });

  describe("near copies", () => {
    const looks: Record<string, number[]> = { a: [1, 0, 0], b: [0.99, 0.14, 0], c: [0.93, 0.37, 0], beach: [0, 1, 0] };
    const copies = { imageVector: async (uri: string) => looks[uri] };
    const at = (id: string, minutes?: number): PhonePhoto => ({ id, uri: id, ...(minutes !== undefined && { moment: { takenAt: minutes * 60_000 } }) });
    const sort = (list: PhonePhoto[], corrections = createCorrections({ getItem: async () => null, setItem: async () => undefined })) =>
      createPhoneSorter(fake(copies).model, now, corrections, none).sort("food, beach", list);

    it("shows only the best one of a set and says which were left out", async () => {
      const r = await sort([at("b"), at("a"), at("beach")]);
      expect(r.groups).toEqual([{ name: "food", photoIds: ["a"] }, { name: "beach", photoIds: ["beach"] }]);
      expect(r.copies).toEqual(["b"]);
    });
    it("is less strict for photos taken within ten minutes", async () => {
      expect((await sort([at("a", 0), at("c", 9)])).copies).toEqual(["c"]);
      expect((await sort([at("a", 0), at("c", 60)])).copies).toEqual([]);
      expect((await sort([at("a"), at("c")])).copies).toEqual([]);
    });
    it("never hides a photo the user placed", async () => {
      const corrections = createCorrections({ getItem: async () => null, setItem: async () => undefined });
      await corrections.add({ photoId: "b", vector: null, from: null, to: "food" });
      expect((await sort([at("a"), at("b")], corrections)).groups).toEqual([{ name: "food", photoIds: ["b"] }]);
    });
    it("leaves Not sure as it is", async () => {
      const r = await createPhoneSorter(fake({ imageVector: async () => [0, 0, 1] }).model, now, undefined, none).sort("food", [at("a"), at("b")]);
      expect(r.groups).toEqual([{ name: "Not sure", photoIds: ["a", "b"] }]);
      expect(r.copies).toEqual([]);
    });
  });

  describe("learning from the user", () => {
    const disk = () => {
      let v: string | null = null;
      return { getItem: async () => v, setItem: async (_: string, next: string) => void (v = next) };
    };
    it("keeps a moved photo where the user put it, also after a restart and in the other language", async () => {
      const store = disk();
      const s = createPhoneSorter(fake().model, now, createCorrections(store), none);
      await s.sort("food, beach", photos);
      await s.move("food, beach", [{ id: "1", from: "food" }], "beach");
      expect((await s.sort("food, beach", photos)).groups).toEqual([{ name: "beach", photoIds: ["1", "2"] }]);
      const later = createPhoneSorter(fake().model, now, createCorrections(store), none);
      expect((await later.sort("makanan, pantai", photos)).groups).toEqual([{ name: "pantai", photoIds: ["1", "2"] }]);
    });
    it("learns from several photos moved at once, and saves them in one go", async () => {
      let writes = 0;
      const store = { getItem: async () => null, setItem: async () => void writes++ };
      const s = createPhoneSorter(fake().model, now, createCorrections(store), none);
      await s.sort("food, beach", photos);
      await s.move("food, beach", [{ id: "1", from: "food" }, { id: "2", from: "beach" }], "Not sure");
      expect((await s.sort("food, beach", photos)).groups).toEqual([{ name: "Not sure", photoIds: ["1", "2"] }]);
      expect(writes).toBe(1);
    });
    it("remembers 'Not sure' as an answer too", async () => {
      const s = createPhoneSorter(fake().model, now, createCorrections(disk()), none);
      await s.sort("food", photos);
      await s.move("food", [{ id: "1", from: "food" }], "Not sure");
      expect((await s.sort("food", photos)).groups).toEqual([{ name: "Not sure", photoIds: ["1", "2"] }]);
    });
    it("works for people groups", async () => {
      const s = createPhoneSorter(fake().model, now, createCorrections(disk()), none);
      await s.sort("people, no people", photos);
      await s.move("people, no people", [{ id: "1", from: "no people" }], "people");
      expect((await s.sort("orang, tanpa orang", photos)).groups).toEqual([{ name: "orang", photoIds: ["1", "2"] }]);
    });
  });
});
