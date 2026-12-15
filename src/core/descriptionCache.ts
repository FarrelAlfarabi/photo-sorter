import type { Description } from "./describePlan";

/** Matches AsyncStorage's shape, so tests can pass an in-memory one. */
export interface KeyValueStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

const KEY = "descriptions.v1";

/** Keeps AI descriptions on the phone so a photo is only ever paid for once. */
export function createDescriptionCache(storage: KeyValueStorage) {
  let loaded: Record<string, Description> | null = null;

  async function load(): Promise<Record<string, Description>> {
    if (loaded) return loaded;
    try {
      const raw = await storage.getItem(KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      loaded = parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      loaded = {};
    }
    return loaded!;
  }

  return {
    async getMany(ids: string[]): Promise<Record<string, Description>> {
      const all = await load();
      const out: Record<string, Description> = {};
      for (const id of ids) if (all[id]) out[id] = all[id];
      return out;
    },
    async knownIds(): Promise<Set<string>> {
      return new Set(Object.keys(await load()));
    },
    async saveMany(items: Record<string, Description>): Promise<void> {
      loaded = { ...(await load()), ...items };
      await storage.setItem(KEY, JSON.stringify(loaded));
    },
    async clear(): Promise<void> {
      loaded = {};
      await storage.setItem(KEY, "{}");
    },
  };
}

export type DescriptionCache = ReturnType<typeof createDescriptionCache>;
