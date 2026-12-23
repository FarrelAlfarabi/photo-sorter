import { describe, expect, it } from "vitest";
import { dHash, hammingDistance, laplacianVariance } from "./analysis";

/** Builds a grayscale grid from a function of x and y. */
const grid = (w: number, h: number, f: (x: number, y: number) => number) =>
  Array.from({ length: w * h }, (_, i) => f(i % w, Math.floor(i / w)));

describe("dHash", () => {
  it("needs a 9 by 8 grid", () => {
    expect(() => dHash([1, 2, 3])).toThrow(/72/);
  });
  it("gives 16 hex characters", () => {
    expect(dHash(grid(9, 8, (x) => x * 10))).toMatch(/^[0-9a-f]{16}$/);
  });
  it("is the same for a brighter copy of the same picture", () => {
    const base = grid(9, 8, (x, y) => (x * 7 + y * 3) % 50);
    const bright = base.map((v) => v + 40);
    expect(dHash(bright)).toBe(dHash(base));
  });
  it("differs for a different picture", () => {
    const a = grid(9, 8, (x) => x * 10);
    const b = grid(9, 8, (x) => 100 - x * 10);
    expect(hammingDistance(dHash(a), dHash(b))).toBeGreaterThan(30);
  });
});

describe("hammingDistance", () => {
  it("counts differing bits", () => {
    expect(hammingDistance("0000000000000000", "0000000000000000")).toBe(0);
    expect(hammingDistance("0000000000000000", "000000000000000f")).toBe(4);
    expect(hammingDistance("ffffffffffffffff", "0000000000000000")).toBe(64);
  });
});

describe("laplacianVariance", () => {
  it("is zero for a flat grey picture", () => {
    expect(laplacianVariance(grid(10, 10, () => 128), 10, 10)).toBe(0);
  });
  it("is higher for a sharp checkerboard than a smooth gradient", () => {
    const sharp = laplacianVariance(grid(16, 16, (x, y) => ((x + y) % 2) * 255), 16, 16);
    const smooth = laplacianVariance(grid(16, 16, (x) => x * 4), 16, 16);
    expect(sharp).toBeGreaterThan(smooth * 100);
  });
  it("rejects a grid with the wrong size", () => {
    expect(() => laplacianVariance([1, 2, 3], 10, 10)).toThrow(/size/i);
  });
});

import { downsampleGray } from "./analysis";

describe("downsampleGray", () => {
  it("averages blocks of pixels", () => {
    // 4x2 grid down to 2x1: left block is 0,0,10,10 -> 5, right block is 20,20,30,30 -> 25
    expect(downsampleGray([0, 0, 20, 20, 10, 10, 30, 30], 4, 2, 2, 1)).toEqual([5, 25]);
  });
  it("rejects sizes that do not divide evenly", () => {
    expect(() => downsampleGray([1, 2, 3], 3, 1, 2, 1)).toThrow(/evenly/i);
  });
});

import { analyseGray, crispness, sameDetail } from "./analysis";

/** Repeatable noise, so every run sees the same picture. */
const noise = (w: number, h: number) => {
  let seed = 7;
  return Array.from({ length: w * h }, () => (seed = (seed * 16807) % 2147483647) % 256);
};
/** Smears each row sideways, like a moving hand. */
const smearRows = (g: number[], w: number, by: number) =>
  g.map((_, i) => {
    let sum = 0;
    for (let k = 0; k < by; k++) sum += g[Math.floor(i / w) * w + (((i % w) + k) % w)];
    return sum / by;
  });

describe("crispness", () => {
  it("is high for hard edges and low once the same picture is smeared", () => {
    const sharp = grid(60, 60, (x, y) => ((Math.floor(x / 20) + Math.floor(y / 20)) % 2) * 200);
    expect(crispness(sharp, 60, 60)).toBeGreaterThan(0.5);
    expect(crispness(smearRows(sharp, 60, 15), 60, 60)).toBeLessThan(0.3);
  });
  it("does not depend on how strong the contrast is", () => {
    const sharp = noise(60, 60);
    const faint = sharp.map((v) => 100 + v / 20);
    expect(crispness(faint, 60, 60)).toBeCloseTo(crispness(sharp, 60, 60), 5);
  });
  it("is zero for a flat picture instead of not a number", () => {
    expect(crispness(new Array(3600).fill(90), 60, 60)).toBe(0);
  });
  it("rejects a grid with the wrong size", () => {
    expect(() => crispness([1, 2, 3], 10, 10)).toThrow(/size/i);
  });
});

describe("analyseGray", () => {
  it("still gives exactly the numbers of version 1.5.0, so limits and saved scans stay right", () => {
    let seed = 7;
    const g = Float64Array.from({ length: 180 * 160 }, (_, i) => {
      seed = (seed * 48271) % 2147483647;
      const [x, y] = [i % 180, Math.floor(i / 180)];
      return 0.299 * ((x * y + seed) % 256) + 0.587 * ((3 * x + y) % 256) + 0.114 * (seed % 256);
    });
    const { hash, sharpness, crispness: crisp, detail } = analyseGray(g, 180, 160);
    expect([hash, sharpness, crisp]).toEqual(["1111332322664644", 3659.67522220642, 0.7897102459926153]);
    expect(detail.reduce((sum, v) => (sum * 31 + v) >>> 0, 0)).toBe(4128979241);
  });
  it("gives the fingerprint, sharpness and crispness of one small grey copy", () => {
    const g = noise(180, 160);
    expect(analyseGray(g, 180, 160)).toEqual({
      hash: dHash(downsampleGray(g, 180, 160, 9, 8)),
      sharpness: laplacianVariance(downsampleGray(g, 180, 160, 90, 80), 90, 80),
      crispness: crispness(g, 180, 160),
      detail: Uint8Array.from(downsampleGray(g, 180, 160, 90, 80), Math.round),
    });
  });
});

describe("sameDetail", () => {
  const paper = (lines: number[]) => Uint8Array.from({ length: 7200 }, (_, i) => (lines.includes(Math.floor(i / 90)) && i % 90 > 10 && i % 90 < 80 ? 90 : 250));
  it("is close to 1 for the same picture saved again, even a bit darker", () => {
    const g = Uint8Array.from(noise(90, 80));
    expect(sameDetail(g, g.map((x) => Math.round(x * 0.9 + 3)))).toBeGreaterThan(0.999);
  });
  it("tells two receipts apart", () => {
    expect(sameDetail(paper([10, 20, 30, 40]), paper([10, 20, 33, 47]))).toBeLessThan(0.99);
  });
  it("is 1 for two equal blank pictures and 0 for different ones", () => {
    expect(sameDetail(new Uint8Array(7200).fill(9), new Uint8Array(7200).fill(9))).toBe(1);
    expect(sameDetail(new Uint8Array(7200), Uint8Array.from(noise(90, 80)))).toBe(0);
  });
});
