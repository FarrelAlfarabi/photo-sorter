import type { Vector, WordGroup } from "./match";

/** The user moved a photo. Stored on this phone only. */
export interface Correction {
  photoId: string;
  /** What the model saw. Null when only the people check ran. */
  vector: Vector | null;
  /** Group keys, see groupKey. Null means Not sure. */
  from: string | null;
  to: string | null;
}

/** Matches AsyncStorage's shape, so tests can pass an in-memory one. */
export interface KeyValueStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

const KEY = "corrections.v1";
export const MAX_CORRECTIONS = 300;
/** Only photos that look this much alike learn from each other. */
const ALIKE = 0.7;
/** How hard a look-alike pulls. */
const PULL = 4;

/** One name for the same group, however it was typed: "Makanan" and "food" are both "food". */
export const groupKey = (g: WordGroup): string =>
  [...g.words.map((w) => w.toLowerCase()), ...(g.people ? [`${g.people} people`] : [])].join("+");

/** How much the user's earlier moves raise or lower this photo's score for one group. */
export function lift(corrections: Correction[], photo: Vector, group: string): number {
  let up = 0;
  let down = 0;
  for (const c of corrections) {
    // An older version of the app had another model. Its vectors have another length and mean nothing here.
    if (c.vector?.length !== photo.length || (c.to !== group && c.from !== group)) continue;
    let alike = 0;
    for (let i = 0; i < photo.length; i++) alike += photo[i] * c.vector[i];
    const pull = PULL * Math.max(0, alike - ALIKE);
    if (c.to === group) up = Math.max(up, pull);
    else down += pull;
  }
  return up - down;
}

// Vectors are saved as whole numbers from -127 to 127: 3 KB per photo instead of 15.
const pack = (c: Correction) => ({ ...c, vector: c.vector && Array.from(c.vector, (x) => Math.round(x * 127)) });
const unpack = (c: Correction): Correction => ({ ...c, vector: c.vector && Float32Array.from(c.vector, (x) => x / 127) });

export function createCorrections(storage: KeyValueStorage) {
  let loaded: Correction[] | null = null;

  async function all(): Promise<Correction[]> {
    if (loaded) return loaded;
    try {
      const saved: unknown = JSON.parse((await storage.getItem(KEY)) ?? "[]");
      loaded = Array.isArray(saved) ? saved.map(unpack) : [];
    } catch {
      loaded = [];
    }
    return loaded;
  }

  async function save(next: Correction[]): Promise<void> {
    loaded = next;
    await storage.setItem(KEY, JSON.stringify(next.map(pack)));
  }

  return {
    all,
    /** Saved once, however many there are. */
    async add(...added: Correction[]): Promise<void> {
      let next = await all();
      for (const c of added) {
        const now = [c.from, c.to].filter((k) => k !== null);
        // The newest move wins: drop earlier ones for this photo that touch the same groups.
        next = [...next.filter((o) => o.photoId !== c.photoId || !now.some((k) => k === o.from || k === o.to)), c];
      }
      await save(next.slice(-MAX_CORRECTIONS));
    },
    clear: () => save([]),
  };
}

export type Corrections = ReturnType<typeof createCorrections>;
