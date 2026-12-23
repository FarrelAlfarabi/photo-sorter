import { describe, expect, it } from "vitest";
import { buildCleanupPlan } from "../core/cleanup";
import type { PhotoAnalysis, PhotoMeta } from "../core/types";
import { planInSteps } from "./planInSteps";

const photos: PhotoMeta[] = Array.from({ length: 50 }, (_, i) => ({ id: `p${i}`, takenAt: i * 1000, width: 4000, height: 3000, filename: `${i}.jpg`, hasCameraExif: true }));
const detail = Uint8Array.from({ length: 7200 }, (_, i) => (i * 37) % 251);
const analysis: Record<string, PhotoAnalysis> = Object.fromEntries(photos.map((p) => [p.id, { hash: "0000000000000000", sharpness: 500, crispness: 0.6, detail }]));

describe("planInSteps", () => {
  it("gives the same plan and lets the screen breathe in between", async () => {
    let clock = 0;
    let pauses = 0;
    const seen: number[] = [];
    const plan = await planInSteps(photos, analysis, {
      now: () => (clock += 10),
      pause: async () => void pauses++,
      onProgress: (done, total) => {
        expect(total).toBe(50);
        seen.push(done);
      },
      stopped: () => false,
    });
    expect(plan).toEqual(buildCleanupPlan(photos, analysis));
    expect(pauses).toBeGreaterThan(5);
    expect(seen.at(-1)).toBe(50);
  });

  it("stops when asked and keeps what it found", async () => {
    let clock = 0;
    let stop = false;
    const loners = photos.map((p, i) => ({ ...p, takenAt: i * 1e6 }));
    const mixed = Object.fromEntries(loners.map((p, i) => [p.id, { ...analysis[p.id], hash: (i < 2 ? "0" : i.toString(16).padStart(2, "f")).padEnd(16, i < 2 ? "0" : String(i % 10)), sharpness: 500 - i }]));
    const plan = await planInSteps(loners, mixed, { now: () => (clock += 1000), pause: async () => void (stop = true), onProgress: () => {}, stopped: () => stop });
    expect(plan.cuts).toEqual([{ id: "p1", reason: "duplicate", keptId: "p0" }]);
  });
});
