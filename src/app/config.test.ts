import { describe, expect, it } from "vitest";
import { readBackendConfig } from "./config";

describe("readBackendConfig", () => {
  it("is demo mode when no server is configured", () => {
    expect(readBackendConfig({})).toEqual({ mode: "demo" });
  });

  it("uses the server when both URL and publishable key are set", () => {
    expect(
      readBackendConfig({ EXPO_PUBLIC_SUPABASE_URL: "https://x.supabase.co/", EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "pk" }),
    ).toEqual({ mode: "server", url: "https://x.supabase.co", publishableKey: "pk" });
  });

  it("stays in demo mode when only half is set", () => {
    expect(readBackendConfig({ EXPO_PUBLIC_SUPABASE_URL: "https://x.supabase.co" })).toEqual({ mode: "demo" });
  });

  it("refuses a secret key by mistake (service role or Gemini key in the app)", () => {
    expect(() =>
      readBackendConfig({ EXPO_PUBLIC_SUPABASE_URL: "https://x.supabase.co", EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_secret_abc" }),
    ).toThrow(/secret/i);
    expect(() =>
      readBackendConfig({ EXPO_PUBLIC_SUPABASE_URL: "https://x.supabase.co", EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "pk", EXPO_PUBLIC_GEMINI_API_KEY: "AIza" }),
    ).toThrow(/Gemini/i);
  });
});
