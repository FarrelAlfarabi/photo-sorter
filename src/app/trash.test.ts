import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { moveToTrash } from "./trash";

const allGone = async () => new Set<string>();
const ids = (n: number) => Array.from({ length: n }, (_, i) => String(i));

describe("moveToTrash", () => {
  it("asks once for a normal amount and says which photos went", async () => {
    const asked: number[] = [];
    expect(await moveToTrash(ids(3), async (part) => (asked.push(part.length), true), allGone)).toEqual(["0", "1", "2"]);
    expect(asked).toEqual([3]);
  });
  it("asks in parts when there are more photos than Android takes at once", async () => {
    const asked: number[] = [];
    expect(await moveToTrash(ids(1200), async (part) => (asked.push(part.length), true), allGone)).toHaveLength(1200);
    expect(asked).toEqual([500, 500, 200]);
  });
  it("checks the phone, and does not count photos that are still there after a yes", async () => {
    expect(await moveToTrash(ids(3), async () => true, async () => new Set(["1"]))).toEqual(["0", "2"]);
  });
  it("stops when the user says no, and only counts what really went", async () => {
    let calls = 0;
    expect(await moveToTrash(ids(1200), async () => ++calls === 1, allGone)).toEqual(ids(500));
    expect(calls).toBe(2);
  });
});

describe("the user's photos", () => {
  it("are never deleted for good by the app", () => {
    const code = ["App.tsx", ...readdirSync("src/device").map((f) => `src/device/${f}`), "modules/phone-ai/android/src/main/java/app/photosorter/phoneai/PhoneAiModule.kt"];
    expect(code.filter((f) => /deleteAssets|deleteAlbums|createDeleteRequest/.test(readFileSync(f, "utf8")))).toEqual([]);
  });
});
