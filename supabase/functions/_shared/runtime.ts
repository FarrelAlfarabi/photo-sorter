// Glue between the pure handlers and the real world (env vars, Supabase database).
import { fakeModel, geminiModel, type VisionModel } from "./model.ts";
import { FREE_PHOTOS_PER_MONTH, type Usage } from "./quota.ts";
import type { UsageStore } from "./store.ts";

/**
 * MODEL_PROVIDER picks the model. "gemini" (default) needs the GEMINI_API_KEY secret. "fake" needs nothing.
 * To add Claude Haiku later: write claudeModel() in model.ts with tests, then add a case here.
 */
export function pickModel(env: (key: string) => string | undefined): VisionModel {
  const provider = env("MODEL_PROVIDER") ?? "gemini";
  if (provider === "fake") return fakeModel();
  if (provider === "gemini") {
    const key = env("GEMINI_API_KEY");
    if (!key) throw new Error("GEMINI_API_KEY secret is not set in Supabase");
    return geminiModel(key);
  }
  throw new Error(`Unknown MODEL_PROVIDER "${provider}". Use gemini or fake.`);
}

export function bearerToken(req: Request): string | null {
  const h = req.headers.get("Authorization") ?? "";
  return h.startsWith("Bearer ") ? h.slice(7) : null;
}

/** The slice of the Supabase client we use. Lets tests pass a fake. */
export interface DbClient {
  rpc(fn: string, args: Record<string, unknown>): PromiseLike<{ data: any; error: { message: string } | null }>;
  from(table: string): any;
}

const toUsage = (r: any): Usage => ({
  month: r?.month ?? "",
  freeUsed: r?.free_used ?? 0,
  packPhotosLeft: r?.pack_photos_left ?? 0,
  packsBought: r?.packs_bought ?? 0,
});

async function call(db: DbClient, fn: string, args: Record<string, unknown>): Promise<any> {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw new Error(`Database call ${fn} failed`);
  return data;
}

/** Store backed by the SQL functions in supabase/migrations. Needs a service-role client. */
export function supabaseStore(db: DbClient): UsageStore {
  return {
    async get(userId) {
      const { data, error } = await db.from("ai_usage").select("*").eq("user_id", userId).maybeSingle();
      if (error) throw new Error("Database read failed");
      return toUsage(data);
    },
    async consume(userId, count, month) {
      const rows = await call(db, "consume_ai_photos", { p_user: userId, p_count: count, p_month: month, p_free: FREE_PHOTOS_PER_MONTH });
      return { granted: rows?.[0]?.granted ?? 0, usage: toUsage(rows?.[0]) };
    },
    async refund(userId, count, month) {
      const rows = await call(db, "refund_ai_photos", { p_user: userId, p_count: count, p_month: month });
      return toUsage(rows?.[0]);
    },
    async countSort(userId, day) {
      return Number(await call(db, "count_sort", { p_user: userId, p_day: day }));
    },
  };
}
