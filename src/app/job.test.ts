import { describe, expect, it, vi } from "vitest";
import { runJob, timeLeft, type JobPhone } from "./job";

function phone(onScreen = false) {
  let ms = 0;
  const calls: unknown[][] = [];
  const p: JobPhone = {
    workStarted: (...a) => void calls.push(["start", ...a]),
    workProgress: (...a) => void calls.push(["progress", ...a]),
    workFinished: (...a) => void calls.push(["finish", ...a]),
    now: () => ms,
    onScreen: () => onScreen,
  };
  return { p, calls, wait: (more: number) => void (ms += more) };
}
const scan = { title: "Scanning photos", doneTitle: "Scan finished", doneText: (n: number) => `${n} photos scanned.` };

describe("runJob", () => {
  it("shows progress, then a pop up, when the user is in another app", async () => {
    const { p, calls } = phone();
    const seen = vi.fn();
    const out = await runJob(p, { ...scan, onProgress: seen }, async (progress) => {
      progress(1, 2);
      progress(2, 2);
      return 2;
    });
    expect(out).toBe(2);
    expect(calls).toEqual([
      ["start", "Scanning photos"],
      ["progress", "1 of 2", 1, 2],
      ["progress", "2 of 2", 2, 2],
      ["finish", "Scan finished", "2 photos scanned."],
    ]);
    expect(seen).toHaveBeenLastCalledWith(2, 2);
  });
  it("shows no pop up when the user is looking at the app", async () => {
    const { p, calls } = phone(true);
    await runJob(p, scan, async () => 2);
    expect(calls.at(-1)).toEqual(["finish", "", ""]);
  });
  it("shows no pop up for a job the user stopped", async () => {
    const { p, calls } = phone();
    await runJob(p, { ...scan, doneText: () => null }, async () => 2);
    expect(calls.at(-1)).toEqual(["finish", "", ""]);
  });
  it("updates the notification at most twice a second, but the app every time", async () => {
    const { p, calls, wait } = phone();
    const seen = vi.fn();
    await runJob(p, { ...scan, onProgress: seen }, async (progress) => {
      for (let i = 1; i <= 100; i++) {
        progress(i, 100);
        wait(100);
      }
      return 100;
    });
    expect(calls.filter((c) => c[0] === "progress").length).toBeLessThanOrEqual(21);
    expect(calls.filter((c) => c[0] === "progress").at(-1)).toContain(100);
    expect(seen).toHaveBeenCalledTimes(100);
  });
  it("takes the notification away and says so when the job fails", async () => {
    const { p, calls } = phone();
    await expect(runJob(p, scan, async () => Promise.reject(new Error("disk full")))).rejects.toThrow("disk full");
    expect(calls.at(-1)).toEqual(["finish", "Scanning photos did not finish", "Open the app to try again."]);
  });
  it("works without the phone part, as in tests of the screens", async () => {
    expect(await runJob(null, scan, async () => 5)).toBe(5);
  });
});

describe("timeLeft", () => {
  it("says nothing until it has something to go on", () => {
    expect(timeLeft(3, 500, 900)).toBe("");
    expect(timeLeft(500, 500, 60_000)).toBe("");
  });
  it("rounds up to whole minutes", () => {
    expect(timeLeft(100, 500, 30_000)).toBe(", about 2 minutes left");
    expect(timeLeft(100, 200, 60_000)).toBe(", about 1 minute left");
    expect(timeLeft(100, 200, 10_000)).toBe(", less than a minute left");
  });
});
