import type { PhotoAnalysis } from "./types";

/** Hash of a 9 by 8 grayscale grid: each bit says "is this pixel brighter than its right neighbour". */
export function dHash(gray: number[]): string {
  if (gray.length !== 72) throw new Error(`dHash needs 72 values (9x8), got ${gray.length}`);
  let bits = 0n;
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      bits = (bits << 1n) | (gray[y * 9 + x] > gray[y * 9 + x + 1] ? 1n : 0n);
    }
  }
  return bits.toString(16).padStart(16, "0");
}

/** The two 32-bit halves of a hash. */
export type HashBits = readonly [number, number];
export const hashBits = (hash: string): HashBits => [parseInt(hash.slice(0, 8), 16), parseInt(hash.slice(8), 16)];

function ones(n: number): number {
  n -= (n >>> 1) & 0x55555555;
  n = (n & 0x33333333) + ((n >>> 2) & 0x33333333);
  return Math.imul((n + (n >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24;
}

/** Number of bits that differ. Called for every pair of photos, so it has to be quick. */
export const bitsApart = (a: HashBits, b: HashBits): number => ones(a[0] ^ b[0]) + ones(a[1] ^ b[1]);

/** Number of bits that differ between two 16-character hex hashes. */
export const hammingDistance = (a: string, b: string): number => bitsApart(hashBits(a), hashBits(b));

/** Sharpness score: how much the second derivative varies. Blurry pictures score low. */
export function laplacianVariance(gray: number[], width: number, height: number): number {
  if (gray.length !== width * height) throw new Error("grid size does not match width x height");
  const responses: number[] = [];
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      responses.push(gray[i - 1] + gray[i + 1] + gray[i - width] + gray[i + width] - 4 * gray[i]);
    }
  }
  if (responses.length === 0) return 0;
  const mean = responses.reduce((s, v) => s + v, 0) / responses.length;
  return responses.reduce((s, v) => s + (v - mean) ** 2, 0) / responses.length;
}

/** Shrinks a grayscale grid by averaging blocks. Sizes must divide evenly. */
export function downsampleGray(gray: number[], w: number, h: number, outW: number, outH: number): number[] {
  if (w % outW !== 0 || h % outH !== 0) throw new Error("Sizes must divide evenly");
  const bw = w / outW;
  const bh = h / outH;
  const out: number[] = [];
  for (let oy = 0; oy < outH; oy++) {
    for (let ox = 0; ox < outW; ox++) {
      let sum = 0;
      for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) sum += gray[(oy * bh + y) * w + ox * bw + x];
      out.push(sum / (bw * bh));
    }
  }
  return out;
}

/** Pixels averaged when blurring again. */
const REBLUR = 5;

/**
 * Blurs the picture again, sideways and up and down, and measures how much of the pixel-to-pixel change disappears.
 * Takes the weaker direction, because a moving hand smears one direction only.
 */
export function crispness(gray: number[], width: number, height: number): number {
  if (gray.length !== width * height) throw new Error("grid size does not match width x height");
  const alongRows = detailLost(gray, height, width, width, 1);
  const alongColumns = detailLost(gray, width, height, 1, width);
  return Math.min(alongRows, alongColumns);
}

/** `lines` lines of `length` pixels. `lineStep` jumps to the next line, `step` to the next pixel in a line. */
function detailLost(gray: number[], lines: number, length: number, lineStep: number, step: number): number {
  const half = (REBLUR - 1) / 2;
  let total = 0;
  let lost = 0;
  for (let line = 0; line < lines; line++) {
    const at = (k: number) => gray[line * lineStep + k * step];
    for (let k = half; k + half + 1 < length; k++) {
      const change = Math.abs(at(k + 1) - at(k));
      // The blurred copy changes by (pixel entering the window - pixel leaving it) / window size.
      const changeAfterBlur = Math.abs(at(k + half + 1) - at(k - half)) / REBLUR;
      total += change;
      lost += Math.max(0, change - changeAfterBlur);
    }
  }
  return total === 0 ? 0 : lost / total;
}

/** How well two small grey copies match, from 0 to 1. Brighter or darker does not matter, other lines of text do. */
export function sameDetail(a: Uint8Array, b: Uint8Array): number {
  const mean = (v: Uint8Array) => v.reduce((sum, x) => sum + x, 0) / v.length;
  const [ma, mb] = [mean(a), mean(b)];
  let ab = 0;
  let aa = 0;
  let bb = 0;
  for (let i = 0; i < a.length; i++) {
    const [x, y] = [a[i] - ma, b[i] - mb];
    ab += x * y;
    aa += x * x;
    bb += y * y;
  }
  if (!aa || !bb) return aa === bb ? 1 : 0;
  return Math.max(0, ab / Math.sqrt(aa * bb));
}

/** Everything the clean up needs from one small grey copy. Sizes must be multiples of 90x80 and 9x8. */
export function analyseGray(gray: number[], width: number, height: number): PhotoAnalysis {
  const small = downsampleGray(gray, width, height, 90, 80);
  return {
    hash: dHash(downsampleGray(gray, width, height, 9, 8)),
    sharpness: laplacianVariance(small, 90, 80),
    crispness: crispness(gray, width, height),
    detail: Uint8Array.from(small, Math.round),
  };
}
