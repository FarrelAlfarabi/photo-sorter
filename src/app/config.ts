export type BackendConfig = { mode: "demo" } | { mode: "server"; url: string; publishableKey: string };

/**
 * Reads EXPO_PUBLIC_* values (baked into the app, so they are public).
 * Only the Supabase URL and publishable key belong here. The Gemini key lives in Supabase secrets.
 */
export function readBackendConfig(env: Record<string, string | undefined>): BackendConfig {
  if (Object.keys(env).some((k) => /GEMINI|ANTHROPIC|OPENAI/i.test(k) && env[k])) {
    throw new Error("Do not put the Gemini (or any AI) key in the app. Set it as a Supabase secret instead.");
  }
  const url = env.EXPO_PUBLIC_SUPABASE_URL?.trim().replace(/\/+$/, "");
  const key = env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (key && (key.startsWith("sb_secret_") || /service_role/.test(key))) {
    throw new Error("That is a secret Supabase key. Use the publishable key in the app.");
  }
  if (!url || !key) return { mode: "demo" };
  return { mode: "server", url, publishableKey: key };
}
