import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)]));

/** The promise to users: photos never leave the phone. */
describe("the app works without the internet", () => {
  it("blocks the internet permission, so Android itself stops any upload", () => {
    const app = JSON.parse(readFileSync("app.json", "utf8")).expo;
    expect(app.android.blockedPermissions).toContain("android.permission.INTERNET");
  });
  it("keeps the saved scan out of Google backups", () => {
    expect(JSON.parse(readFileSync("app.json", "utf8")).expo.android.allowBackup).toBe(false);
  });
  it("has no server, ad or cloud AI library", () => {
    const deps = Object.keys(JSON.parse(readFileSync("package.json", "utf8")).dependencies);
    expect(deps.filter((d) => /supabase|ads|firebase|gemini|genai|openai|anthropic/i.test(d))).toEqual([]);
  });
  it("has no code that calls a server", () => {
    const code = ["App.tsx", ...files("src")].filter((f) => /\.tsx?$/.test(f) && !f.endsWith(".test.ts"));
    expect(code.filter((f) => /\bfetch\(|XMLHttpRequest|WebSocket|https?:\/\//.test(readFileSync(f, "utf8")))).toEqual([]);
  });
});
