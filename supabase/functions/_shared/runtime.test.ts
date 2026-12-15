import { describe, expect, it, vi } from "vitest";
import { bearerToken, pickModel, supabaseStore } from "./runtime.ts";

describe("pickModel", () => {
  const env = (vars: Record<string, string>) => (k: string) => vars[k];

  it("uses the fake model when MODEL_PROVIDER is fake, even without a key", async () => {
    const m = pickModel(env({ MODEL_PROVIDER: "fake" }));
    expect((await m.describeImage("A", "image/jpeg")).description).toMatch(/demo/i);
  });

  it("uses Gemini by default when the key is set", () => {
    expect(() => pickModel(env({ GEMINI_API_KEY: "k" }))).not.toThrow();
  });

  it("fails with a clear message when Gemini has no key", () => {
    expect(() => pickModel(env({}))).toThrow(/GEMINI_API_KEY/);
  });

  it("rejects an unknown provider name", () => {
    expect(() => pickModel(env({ MODEL_PROVIDER: "nope" }))).toThrow(/MODEL_PROVIDER/);
  });
});

describe("bearerToken", () => {
  it("reads the token from the Authorization header", () => {
    expect(bearerToken(new Request("https://x", { headers: { Authorization: "Bearer abc" } }))).toBe("abc");
    expect(bearerToken(new Request("https://x"))).toBeNull();
  });
});

describe("supabaseStore", () => {
  it("maps consume to the SQL function and its row", async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: [{ granted: 3, month: "2026-12", free_used: 3, pack_photos_left: 0, packs_bought: 0 }],
      error: null,
    });
    const store = supabaseStore({ rpc } as any);
    const out = await store.consume("u1", 3, "2026-12");
    expect(rpc).toHaveBeenCalledWith("consume_ai_photos", { p_user: "u1", p_count: 3, p_month: "2026-12", p_free: 100 });
    expect(out).toEqual({ granted: 3, usage: { month: "2026-12", freeUsed: 3, packPhotosLeft: 0, packsBought: 0 } });
  });

  it("throws when the database says no", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: { message: "nope" } });
    await expect(supabaseStore({ rpc } as any).countSort("u1", "2026-12-15")).rejects.toThrow();
  });

  it("returns an empty allowance for a user with no row yet", async () => {
    const from = () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }) });
    const store = supabaseStore({ from } as any);
    expect(await store.get("u1")).toEqual({ month: "", freeUsed: 0, packPhotosLeft: 0, packsBought: 0 });
  });
});
