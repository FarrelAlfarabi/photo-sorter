import { describe, expect, it } from "vitest";
import { speedReport, summarise } from "./speed";

const base = { perPhotoMs: [100, 300, 200, 1000], failed: 1, loadMs: 800, wordsMs: 1200, totalMs: 4200, before: { percent: 80, microAmpHours: 3_000_000, charging: false }, after: { percent: 80, microAmpHours: 2_990_000, charging: false } };

describe("summarise", () => {
  it("gives the middle and slow photo times", () => {
    const s = summarise(base);
    expect(s.medianMs).toBe(250);
    expect(s.slowMs).toBe(1000);
    expect(s.photos).toBe(4);
  });
  it("works out battery used in mAh and as percent of a full battery", () => {
    const s = summarise(base);
    expect(s.usedMah).toBe(10);
    // 3,000 mAh is 80%, so full is 3,750 mAh
    expect(s.usedPercent).toBeCloseTo(0.27, 2);
  });
  it("does not claim a battery number while charging or when the phone gives none", () => {
    expect(summarise({ ...base, after: { ...base.after, charging: true } }).usedMah).toBeNull();
    expect(summarise({ ...base, before: { percent: 80, microAmpHours: null, charging: false } }).usedMah).toBeNull();
    expect(summarise({ ...base, after: { ...base.after, microAmpHours: 3_100_000 } }).usedMah).toBeNull();
  });
  it("copes with no photos", () => {
    expect(summarise({ ...base, perPhotoMs: [] }).medianMs).toBe(0);
  });
});

describe("speedReport", () => {
  it("is a plain text report to share, with no photo names", () => {
    const t = speedReport("Samsung A15, Android 15", base, [{ name: "food", photoIds: ["secret-id"] }]);
    expect(t).toContain("Samsung A15, Android 15");
    expect(t).toContain("Middle photo: 250 ms");
    expect(t).toContain("Total: 4.2 s");
    expect(t).toContain("food: 1");
    expect(t).not.toContain("secret-id");
  });
  it("says why the battery number is missing", () => {
    expect(speedReport("X", { ...base, after: { ...base.after, charging: true } }, [])).toContain("Battery: not measured (phone was charging");
  });
  it("does not claim zero battery use when the phone's counter did not move", () => {
    const level = { percent: 40, microAmpHours: 2_000_000, charging: false };
    const run = { perPhotoMs: [90], failed: 0, loadMs: 0, wordsMs: 0, totalMs: 90, before: level, after: level };
    expect(summarise(run).usedMah).toBeNull();
    expect(speedReport("x", run, [])).toContain("Battery: too little to measure. Try more photos");
  });
});
