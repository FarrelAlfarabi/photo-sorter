import type { PhotoAnalysis } from "./types";

/** Hash of a 9 by 8 grayscale grid: each bit says "is this pixel brighter than its right neighbour". */
export function dHash(gray: ArrayLike<number>): string {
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
export function laplacianVariance(gray: ArrayLike<number>, width: number, height: number): number {
  if (gray.length !== width * height) throw new Error("grid size does not match width x height");
  const count = (width - 2) * (height - 2);
  if (width < 3 || height < 3) return 0;
  const responses = new Float64Array(count);
  let sum = 0;
  let n = 0;
  for (let y = 1; y < height - 1; y++) {
    for (let i = y * width + 1, end = i + width - 2; i < end; i++) {
      const v = gray[i - 1] + gray[i + 1] + gray[i - width] + gray[i + width] - 4 * gray[i];
      responses[n++] = v;
      sum += v;
    }
  }
  const mean = sum / count;
  let spread = 0;
  for (let i = 0; i < count; i++) {
    const off = responses[i] - mean;
    spread += off * off;
  }
  return spread / count;
}

/** Shrinks a grayscale grid by averaging blocks. Sizes must divide evenly. */
export function downsampleGray(gray: ArrayLike<number>, w: number, h: number, outW: number, outH: number): number[] {
  if (w % outW !== 0 || h % outH !== 0) throw new Error("Sizes must divide evenly");
  const bw = w / outW;
  const bh = h / outH;
  const pixels = bw * bh;
  const out: number[] = [];
  for (let oy = 0; oy < outH; oy++) {
    for (let ox = 0; ox < outW; ox++) {
      let sum = 0;
      let i = oy * bh * w + ox * bw;
      for (let y = 0; y < bh; y++, i += w - bw) for (let end = i + bw; i < end; i++) sum += gray[i];
      out.push(sum / pixels);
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
export function crispness(gray: ArrayLike<number>, width: number, height: number): number {
  if (gray.length !== width * height) throw new Error("grid size does not match width x height");
  const alongRows = detailLost(gray, height, width, width, 1);
  const alongColumns = detailLost(gray, width, height, 1, width);
  return Math.min(alongRows, alongColumns);
}

/** `lines` lines of `length` pixels. `lineStep` jumps to the next line, `step` to the next pixel in a line. */
function detailLost(gray: ArrayLike<number>, lines: number, length: number, lineStep: number, step: number): number {
  const half = (REBLUR - 1) / 2;
  let total = 0;
  let lost = 0;
  for (let line = 0; line < lines; line++) {
    let i = line * lineStep + half * step;
    for (let k = half; k + half + 1 < length; k++, i += step) {
      let change = gray[i + step] - gray[i];
      if (change < 0) change = -change;
      // The blurred copy changes by (pixel entering the window - pixel leaving it) / window size.
      let afterBlur = (gray[i + (half + 1) * step] - gray[i - half * step]) / REBLUR;
      if (afterBlur < 0) afterBlur = -afterBlur;
      total += change;
      if (change > afterBlur) lost += change - afterBlur;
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
export function analyseGray(gray: ArrayLike<number>, width: number, height: number): PhotoAnalysis {
  const small = downsampleGray(gray, width, height, 90, 80);
  return {
    hash: dHash(downsampleGray(gray, width, height, 9, 8)),
    sharpness: laplacianVariance(small, 90, 80),
    crispness: crispness(gray, width, height),
    detail: Uint8Array.from(small, Math.round),
  };
}
