import { describe, expect, it } from "vitest";
import { buildCleanupPlan } from "./cleanup";
import type { PhotoAnalysis, PhotoMeta } from "./types";

const meta = (id: string, extra: Partial<PhotoMeta> = {}): PhotoMeta => ({
  id, takenAt: 0, width: 4000, height: 3000, filename: `${id}.jpg`, hasCameraExif: true, ...extra,
});
const A = "0000000000000000";
const A_NEAR = "0000000000000003"; // 2 bits away
const FAR = "ffffffffffffffff";
const PICTURE = Uint8Array.from({ length: 7200 }, (_, i) => (i * 37) % 251);
const OTHER_PICTURE = Uint8Array.from({ length: 7200 }, (_, i) => (i * 91) % 233);
const an = (hash: string, sharpness = 500, crispness = 0.6): PhotoAnalysis => ({ hash, sharpness, crispness, detail: hash === FAR ? OTHER_PICTURE : PICTURE });

describe("buildCleanupPlan", () => {
  it("keeps everything when nothing is wrong", () => {
    const plan = buildCleanupPlan([meta("a"), meta("b")], { a: an(A), b: an(FAR) });
    expect(plan.cuts).toEqual([]);
    expect(plan.bursts).toEqual([]);
  });

  it("does not treat photos as one burst when their time is only a guess", () => {
    const loose = "00000000000000ff"; // 8 bits away: fine in a burst, not enough otherwise
    const run = (roughTime?: true) =>
      buildCleanupPlan([meta("a"), meta("b", { roughTime })], { a: an(A), b: an(loose) }).cuts.length;
    expect(run()).toBe(1);
    expect(run(true)).toBe(0);
  });

  it("stays quick for thousands of photos, since a date range has no limit", () => {
    const photos = Array.from({ length: 4000 }, (_, i) => meta(`p${i}`, { takenAt: i * 60_000 }));
    // Scattered hashes, so nothing matches and every pair has to be compared.
    const hash = (i: number) => ((BigInt(i + 1) * 0x9e3779b97f4a7c15n) & 0xffffffffffffffffn).toString(16).padStart(16, "0");
    const analysis = Object.fromEntries(photos.map((p, i) => [p.id, an(hash(i))]));
    const start = performance.now();
    buildCleanupPlan(photos, analysis);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it("does not call two receipts duplicates because they are both white with lines", () => {
    const lines = (shift: number) => Uint8Array.from({ length: 7200 }, (_, i) => ((Math.floor(i / 90) + shift) % 7 < 2 ? 60 : 250));
    const other = { ...an(A), detail: lines(3) };
    const photos = [meta("a"), meta("b", { takenAt: 86_400_000 })];
    expect(buildCleanupPlan(photos, { a: { ...an(A), detail: lines(0) }, b: other }).cuts).toEqual([]);
    expect(buildCleanupPlan(photos, { a: other, b: other }).cuts).toHaveLength(1);
  });

  it("suggests cutting a blurry photo", () => {
    const plan = buildCleanupPlan([meta("a")], { a: an(A, 10) });
    expect(plan.cuts).toEqual([{ id: "a", reason: "blurry" }]);
  });

  it("suggests cutting a screenshot", () => {
    const plan = buildCleanupPlan([meta("a", { filename: "Screenshot_1.png" })], { a: an(A) });
    expect(plan.cuts).toEqual([{ id: "a", reason: "screenshot" }]);
  });

  it("groups near-identical photos and picks the sharpest as the best", () => {
    const plan = buildCleanupPlan(
      [meta("a"), meta("b"), meta("c")],
      { a: an(A, 300), b: an(A_NEAR, 900), c: an(FAR, 500) },
    );
    expect(plan.bursts).toEqual([{ bestId: "b", ids: ["a", "b"] }]);
    expect(plan.cuts).toEqual([{ id: "a", reason: "duplicate", keptId: "b" }]);
  });

  it("an exact duplicate is reported as duplicate, not blurry, when both are fine", () => {
    const plan = buildCleanupPlan([meta("a"), meta("b")], { a: an(A, 500), b: an(A, 500) });
    expect(plan.cuts).toHaveLength(1);
    expect(plan.cuts[0].reason).toBe("duplicate");
  });

  it("never cuts every photo in a burst: a blurry burst still keeps its best shot", () => {
    const plan = buildCleanupPlan([meta("a"), meta("b")], { a: an(A, 10), b: an(A_NEAR, 20) });
    const cutIds = plan.cuts.map((c) => c.id);
    expect(cutIds).not.toContain("b");
    expect(cutIds).toContain("a");
  });

  it("a photo is only cut once even if it is blurry and a duplicate", () => {
    const plan = buildCleanupPlan([meta("a"), meta("b")], { a: an(A, 10), b: an(A_NEAR, 900) });
    expect(plan.cuts.filter((c) => c.id === "a")).toHaveLength(1);
  });

  it("every cut is only a suggestion", () => {
    const plan = buildCleanupPlan([meta("a")], { a: an(A, 10) });
    expect(plan.mode).toBe("suggest-only");
  });

  it("skips photos that have no analysis instead of crashing", () => {
    const plan = buildCleanupPlan([meta("a")], {});
    expect(plan.cuts).toEqual([]);
  });

  describe("near duplicates", () => {
    const TEN_BITS = "00000000000003ff"; // 10 bits from A
    const FIVE_BITS = "000000000000001f"; // 5 bits from A
    const at = (id: string, seconds: number) => meta(id, { takenAt: seconds * 1000 });

    it("catches a looser match when the shots were taken seconds apart", () => {
      const plan = buildCleanupPlan([at("a", 0), at("b", 3)], { a: an(A, 300), b: an(TEN_BITS, 900) });
      expect(plan.cuts).toEqual([{ id: "a", reason: "duplicate", keptId: "b" }]);
    });

    it("keeps both when they only look alike and were taken far apart, like two sunsets", () => {
      const plan = buildCleanupPlan([at("a", 0), at("b", 3600)], { a: an(A), b: an(FIVE_BITS) });
      expect(plan.cuts).toEqual([]);
    });

    it("still catches a saved copy of the same photo from another day", () => {
      const plan = buildCleanupPlan([at("a", 0), at("b", 90_000)], { a: an(A, 900), b: an(A_NEAR, 300) });
      expect(plan.cuts).toEqual([{ id: "b", reason: "duplicate", keptId: "a" }]);
    });

    it("keeps both when something changed between two shots taken seconds apart", () => {
      // The same picture, but a dark figure now stands in one part of it.
      const figure = PICTURE.map((v, i) => (i % 90 > 60 && i % 90 < 70 && i > 90 * 30 && i < 90 * 60 ? 5 : v));
      const smooth = (d: Uint8Array) => d.map((_, i) => (d[i] + d[Math.max(0, i - 1)]) / 2);
      const plan = buildCleanupPlan([at("a", 0), at("b", 3)], {
        a: { ...an(A), detail: smooth(PICTURE) },
        b: { ...an(A_NEAR), detail: smooth(figure) },
      });
      expect(plan.cuts).toEqual([]);
    });

    it("never cuts a photo that does not match the kept one directly", () => {
      // The camera drifts: a matches b and b matches c, but a and c are too far apart. The sharpest is a.
      const wave = (dx: number) => Uint8Array.from({ length: 7200 }, (_, i) => 128 + 90 * Math.sin((i % 90) / 5 + dx / 5 + Math.floor(i / 90) ** 2 / 300));
      const plan = buildCleanupPlan(
        [at("a", 0), at("b", 2), at("c", 4)],
        { a: { ...an(A, 900), detail: wave(0) }, b: { ...an(A, 500), detail: wave(3) }, c: { ...an(A, 700), detail: wave(11) } },
      );
      expect(plan.cuts).toEqual([{ id: "b", reason: "duplicate", keptId: "a" }]);
      expect(plan.bursts).toEqual([{ bestId: "a", ids: ["a", "b"] }]);
    });
  });

  describe("blur", () => {
    it("catches a smeared shot that still has strong edges", () => {
      const plan = buildCleanupPlan([meta("a")], { a: an(A, 218, 0.2) });
      expect(plan.cuts).toEqual([{ id: "a", reason: "blurry" }]);
    });
    it("keeps a soft but crisp photo, like a calm sky", () => {
      const plan = buildCleanupPlan([meta("a")], { a: an(A, 60, 0.6) });
      expect(plan.cuts).toEqual([]);
    });
  });
});
