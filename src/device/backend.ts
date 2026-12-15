// Picks the AI backend. With no Supabase settings the app runs in demo mode: fake labels, nothing uploaded.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";
import { createAiClient, demoAiClient, type AiClient } from "../ai/client";
import { readBackendConfig } from "../app/config";

export function makeAiClient(): AiClient {
  const cfg = readBackendConfig({
    EXPO_PUBLIC_SUPABASE_URL: process.env.EXPO_PUBLIC_SUPABASE_URL,
    EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    EXPO_PUBLIC_GEMINI_API_KEY: process.env.EXPO_PUBLIC_GEMINI_API_KEY,
  });
  if (cfg.mode === "demo") return demoAiClient();

  const supabase = createClient(cfg.url, cfg.publishableKey, {
    auth: { storage: AsyncStorage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
  });

  // Anonymous sign-in: each install gets its own user id, so the free allowance is per install.
  async function getAccessToken(): Promise<string> {
    const { data } = await supabase.auth.getSession();
    if (data.session) return data.session.access_token;
    const { data: signed, error } = await supabase.auth.signInAnonymously();
    if (error || !signed.session) throw new Error("Could not sign in. Is anonymous sign-in turned on in Supabase?");
    return signed.session.access_token;
  }

  return createAiClient({ baseUrl: cfg.url, publishableKey: cfg.publishableKey, getAccessToken });
}
