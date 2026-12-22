import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { moveToTrash } from "./trash";

const ids = (n: number) => Array.from({ length: n }, (_, i) => String(i));

describe("moveToTrash", () => {
  it("asks once for a normal amount and says which photos went", async () => {
    const asked: number[] = [];
    expect(await moveToTrash(ids(3), async (part) => (asked.push(part.length), true))).toEqual(["0", "1", "2"]);
    expect(asked).toEqual([3]);
  });
  it("asks in parts when there are more photos than Android takes at once", async () => {
    const asked: number[] = [];
    expect(await moveToTrash(ids(1200), async (part) => (asked.push(part.length), true))).toHaveLength(1200);
    expect(asked).toEqual([500, 500, 200]);
  });
  it("stops when the user says no, and only counts what really went", async () => {
    let calls = 0;
    expect(await moveToTrash(ids(1200), async () => ++calls === 1)).toEqual(ids(500));
    expect(calls).toBe(2);
  });
});

describe("the user's photos", () => {
  it("are never deleted for good by the app", () => {
    const code = ["App.tsx", ...readdirSync("src/device").map((f) => `src/device/${f}`), "modules/phone-ai/android/src/main/java/app/photosorter/phoneai/PhoneAiModule.kt"];
    expect(code.filter((f) => /deleteAssets|createDeleteRequest/.test(readFileSync(f, "utf8")))).toEqual([]);
  });
});
