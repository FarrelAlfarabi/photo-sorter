import { consumePhotos, type Usage } from "./quota.ts";
import type { UsageStore } from "./store.ts";

const empty = (): Usage => ({ month: "", freeUsed: 0, packPhotosLeft: 0, packsBought: 0 });

/** In-memory store for tests and local demo runs. Same rules as the SQL functions in supabase/migrations. */
export function memoryStore(seed: Record<string, Usage> = {}): UsageStore {
  const usage = new Map(Object.entries(seed));
  const sorts = new Map<string, number>();
  const get = (id: string) => usage.get(id) ?? empty();
  return {
    async get(id) {
      return get(id);
    },
    async consume(id, count, month) {
      const out = consumePhotos(get(id), count, month);
      usage.set(id, out.usage);
      return out;
    },
    async refund(id, count, month) {
      const u = get(id);
      const back = Math.max(0, count);
      const toFree = u.month === month ? Math.min(back, u.freeUsed) : 0;
      const next = { ...u, freeUsed: u.freeUsed - toFree, packPhotosLeft: u.packPhotosLeft + (back - toFree) };
      usage.set(id, next);
      return next;
    },
    async countSort(id, day) {
      const key = `${id}:${day}`;
      const n = (sorts.get(key) ?? 0) + 1;
      sorts.set(key, n);
      return n;
    },
  };
}
