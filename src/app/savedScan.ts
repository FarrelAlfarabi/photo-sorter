import type { Choice } from "../core/choice";
import type { CleanupPlan } from "../core/cleanup";
import type { PhotoMeta } from "../core/types";
import type { KeyValueStorage } from "../phoneAi/learn";

/** The last finished scan. It holds only the photos the user chose. */
export interface SavedScan {
  choice: Choice;
  /** What the user called these photos. */
  name?: string;
  photos: PhotoMeta[];
  uris: Record<string, string>;
  notes: string[];
  plan: CleanupPlan;
}

export interface Storage extends KeyValueStorage {
  removeItem(key: string): Promise<void>;
}

/** Android cannot read back one text of over 2 MB. */
const PART = 400_000;
/** Goes up when the duplicate check changes. Version 1.4.1 and older saved no number. */
const DUPLICATE_CHECK = 2;

/** Kept on this phone, so a scan is not lost when Android closes the app. */
export function createSavedScan(storage: Storage, name = "lastScan") {
  const KEY = `${name}.v1`;
  const partKey = (i: number) => `${KEY}.${i}`;

  async function clear(): Promise<void> {
    const parts = Number(await storage.getItem(KEY)) || 0;
    await storage.removeItem(KEY);
    for (let i = 0; i < parts; i++) await storage.removeItem(partKey(i));
  }

  return {
    clear,

    async save(scan: SavedScan): Promise<void> {
      await clear();
      const text = JSON.stringify({ ...scan, duplicateCheck: DUPLICATE_CHECK });
      const parts = Math.ceil(text.length / PART);
      try {
        for (let i = 0; i < parts; i++) await storage.setItem(partKey(i), text.slice(i * PART, (i + 1) * PART));
        await storage.setItem(KEY, String(parts)); // Last, so a half saved scan is never read.
      } catch {
        // No room. The scan on screen still works, it is only not there next time.
        for (let i = 0; i < parts; i++) await storage.removeItem(partKey(i)).catch(() => undefined);
      }
    },

    /** Null when there is none. `stillThere` says which photos were not deleted since. */
    async load(stillThere: (photos: PhotoMeta[]) => Promise<ReadonlySet<string>>): Promise<SavedScan | null> {
      try {
        const parts = Number(await storage.getItem(KEY)) || 0;
        if (!parts) return null;
        let text = "";
        for (let i = 0; i < parts; i++) text += (await storage.getItem(partKey(i))) ?? "";
        const { duplicateCheck, ...saved } = JSON.parse(text) as SavedScan & { duplicateCheck?: number };
        const scan = duplicateCheck === DUPLICATE_CHECK ? saved : withoutDuplicates(saved);
        const there = await stillThere(scan.photos);
        return there.size ? withoutPhotos(scan, new Set(scan.photos.flatMap((p) => (there.has(p.id) ? [] : [p.id])))) : null;
      } catch {
        return null;
      }
    },
  };
}

/** A photo could be trashed on the word of the old check, so those suggestions must not come back. */
function withoutDuplicates(scan: SavedScan): SavedScan {
  const { plan, notes } = scan;
  const cuts = plan.cuts.filter((c) => c.reason !== "duplicate");
  if (cuts.length === plan.cuts.length) return scan;
  return { ...scan, notes: [...notes, "Scan again to find duplicates. This version checks them better."], plan: { ...plan, cuts, bursts: [] } };
}

/** The same scan after these photos were removed from the phone. */
export function withoutPhotos<S extends SavedScan>(scan: S, gone: ReadonlySet<string>): S {
  const { choice, plan } = scan;
  return {
    ...scan,
    choice: choice.kind === "picked" ? { kind: "picked", ids: choice.ids.filter((id) => !gone.has(id)) } : choice,
    photos: scan.photos.filter((p) => !gone.has(p.id)),
    uris: Object.fromEntries(Object.entries(scan.uris).filter(([id]) => !gone.has(id))),
    plan: {
      ...plan,
      // A copy is only junk as long as the photo it copies is there.
      cuts: plan.cuts.filter((c) => !gone.has(c.id) && !gone.has(c.keptId ?? "")),
      bursts: plan.bursts
        .filter((b) => !gone.has(b.bestId))
        .map((b) => ({ ...b, ids: b.ids.filter((id) => !gone.has(id)) }))
        .filter((b) => b.ids.length > 1),
    },
  };
}
