import { describe, expect, it } from "vitest";
import { createDescriptionCache, type KeyValueStorage } from "./descriptionCache";

const memory = (): KeyValueStorage & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return { data, getItem: async (k) => data.get(k) ?? null, setItem: async (k, v) => void data.set(k, v) };
};

describe("descriptionCache", () => {
  it("saves descriptions and reads them back after a restart", async () => {
    const storage = memory();
    const one = createDescriptionCache(storage);
    await one.saveMany({ a: { description: "Beach", tags: ["beach"] } });
    const two = createDescriptionCache(storage);
    expect(await two.getMany(["a", "b"])).toEqual({ a: { description: "Beach", tags: ["beach"] } });
  });

  it("starts empty when stored data is broken", async () => {
    const storage = memory();
    storage.data.set("descriptions.v1", "{not json");
    expect(await createDescriptionCache(storage).getMany(["a"])).toEqual({});
  });

  it("lists which ids are already described", async () => {
    const cache = createDescriptionCache(memory());
    await cache.saveMany({ a: { description: "x", tags: [] } });
    expect(await cache.knownIds()).toEqual(new Set(["a"]));
  });

  it("can forget everything (privacy: clear my data)", async () => {
    const cache = createDescriptionCache(memory());
    await cache.saveMany({ a: { description: "x", tags: [] } });
    await cache.clear();
    expect(await cache.knownIds()).toEqual(new Set());
  });
});
