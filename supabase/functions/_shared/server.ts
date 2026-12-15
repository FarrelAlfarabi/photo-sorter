// Deno-only wiring for the deployed functions. Logic lives in handlers.ts (tested).
// @ts-nocheck (Deno runtime)
import { createClient } from "npm:@supabase/supabase-js@2";
import type { Deps } from "./handlers.ts";
import { bearerToken, pickModel, supabaseStore } from "./runtime.ts";

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type" };

/** Builds real dependencies and serves the handler. Answers 503 if a secret is missing, without saying which value. */
export function serve(make: (deps: Deps) => (req: Request) => Promise<Response>) {
  Deno.serve(async (req: Request) => {
    if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
    let deps: Deps;
    try {
      const db = createClient(Deno.env.get("SUPABASE_URL"), Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"), {
        auth: { persistSession: false },
      });
      deps = {
        model: pickModel((k) => Deno.env.get(k)),
        store: supabaseStore(db),
        userId: async (r) => {
          const token = bearerToken(r);
          if (!token) return null;
          const { data } = await db.auth.getUser(token);
          return data?.user?.id ?? null;
        },
        now: () => Date.now(),
      };
    } catch (e) {
      console.error(String(e));
      return Response.json({ error: "Server is not set up yet" }, { status: 503, headers: CORS });
    }
    const res = await make(deps)(req);
    for (const [k, v] of Object.entries(CORS)) res.headers.set(k, v);
    return res;
  });
}
