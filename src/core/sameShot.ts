/** The size of `PhotoAnalysis.detail`. */
const W = 90;
const H = 80;
/** How far the hand may move between two shots, in pixels of the small copy. About one twentieth of the photo. */
const REACH = 4;
/** People also step or zoom a little between two shots. */
const ZOOMS = [1, 0.95, 1.05];
/** Once lined up, the whole picture must match at least this well. */
const SAME = 0.88;
/** Below this without zoom, zooming does not help any more. */
const HOPELESS = 0.6;
/** No part of the picture may differ by more than this share of its contrast. Someone who walked in or moved scores about 0.8 or more. */
const CHANGED = 0.7;
/** Size of the parts, how far apart they start, and how much each may move by itself, because close things shift more. */
const PART = 8;
const STEP = 4;
const WIGGLE = 2;
/** All small moves, no move first since that is nearly always enough. */
const WIGGLES = Array.from({ length: (2 * WIGGLE + 1) ** 2 }, (_, i) => [(i % (2 * WIGGLE + 1)) - WIGGLE, Math.floor(i / (2 * WIGGLE + 1)) - WIGGLE] as const).sort(
  ([ax, ay], [bx, by]) => ax * ax + ay * ay - (bx * bx + by * by),
);
/** Below this contrast a picture is nearly plain, so its noise must not count as a change. */
const PLAIN = 12;

type Grey = ArrayLike<number>;
interface Fit { match: number; zoomed: Grey; dx: number; dy: number }

/** Two shots of one moment, where nothing worth keeping changed. Allows a small move of the hand and another brightness. */
export const isSameShot = (a: Uint8Array, b: Uint8Array): boolean => matches(a, b) && matches(b, a);

/** Zooming one of them does not give quite the same answer as zooming the other, so both ways must agree. */
function matches(a: Uint8Array, b: Uint8Array): boolean {
  const fit = lineUp(a, b);
  return fit !== null && fit.match >= SAME && !somethingChanged(a, fit);
}

/** Null when the pictures are too different to go on. Most pairs stop there, which keeps a long scan quick. */
function lineUp(a: Uint8Array, b: Uint8Array): Fit | null {
  const smallA = half(a, W, H);
  let best = { match: -Infinity, zoom: 1, dx: 0, dy: 0 };
  // A half size search first. Trying every place at full size takes 20 times longer.
  for (const zoom of ZOOMS) {
    const small = half(zoomBy(b, zoom), W, H);
    for (let dy = -REACH / 2; dy <= REACH / 2; dy++) {
      for (let dx = -REACH / 2; dx <= REACH / 2; dx++) {
        const match = matchAt(smallA, small, W / 2, H / 2, REACH / 2, dx, dy);
        if (match > best.match) best = { match, zoom, dx: dx * 2, dy: dy * 2 };
      }
    }
    if (best.match < HOPELESS) return null;
  }
  const zoomed = zoomBy(b, best.zoom);
  let fit: Fit = { match: -Infinity, zoomed, dx: 0, dy: 0 };
  for (let dy = Math.max(-REACH, best.dy - 1); dy <= Math.min(REACH, best.dy + 1); dy++) {
    for (let dx = Math.max(-REACH, best.dx - 1); dx <= Math.min(REACH, best.dx + 1); dx++) {
      const match = matchAt(a, zoomed, W, H, REACH, dx, dy);
      if (match > fit.match) fit = { match, zoomed, dx, dy };
    }
  }
  return fit;
}

/** Correlation of the middle of `a` with the same area of `b`, moved by dx and dy. Brighter or darker does not matter. */
function matchAt(a: Grey, b: Grey, w: number, h: number, edge: number, dx: number, dy: number): number {
  let [sa, sb, saa, sbb, sab, n] = [0, 0, 0, 0, 0, 0];
  for (let y = edge; y < h - edge; y++) {
    for (let x = edge; x < w - edge; x++) {
      const p = a[y * w + x];
      const q = b[(y + dy) * w + x + dx];
      sa += p;
      sb += q;
      saa += p * p;
      sbb += q * q;
      sab += p * q;
      n++;
    }
  }
  const [va, vb] = [saa - (sa * sa) / n, sbb - (sb * sb) / n];
  if (va < n * 0.5 || vb < n * 0.5) return va < n * 0.5 && vb < n * 0.5 ? 1 : 0; // plain pictures
  return (sab - (sa * sb) / n) / Math.sqrt(va * vb);
}

function somethingChanged(a: Grey, { zoomed, dx, dy }: Fit): boolean {
  const mine = light(a, 0, 0);
  const theirs = light(zoomed, dx, dy);
  const gain = theirs.contrast ? mine.contrast / theirs.contrast : 1;
  const allowed = CHANGED * PART * PART * Math.max(mine.contrast, PLAIN);
  const partMatches = (x: number, y: number, bx: number, by: number) => {
    if (bx < 0 || by < 0 || bx + PART > W || by + PART > H) return false;
    let sum = 0;
    for (let j = 0; j < PART; j++) {
      for (let i = 0; i < PART; i++) {
        sum += Math.abs(a[(y + j) * W + x + i] - mine.mean - (zoomed[(by + j) * W + bx + i] - theirs.mean) * gain);
      }
      if (sum > allowed) return false;
    }
    return true;
  };
  for (let y = REACH; y + PART <= H - REACH; y += STEP) {
    for (let x = REACH; x + PART <= W - REACH; x += STEP) {
      if (!WIGGLES.some(([ex, ey]) => partMatches(x, y, x + dx + ex, y + dy + ey))) return true;
    }
  }
  return false;
}

/** Average grey and contrast of the area that is compared. */
function light(g: Grey, dx: number, dy: number): { mean: number; contrast: number } {
  let [sum, squares, n] = [0, 0, 0];
  for (let y = REACH; y < H - REACH; y++) {
    for (let x = REACH; x < W - REACH; x++) {
      const v = g[(y + dy) * W + x + dx];
      sum += v;
      squares += v * v;
      n++;
    }
  }
  const mean = sum / n;
  return { mean, contrast: Math.sqrt(Math.max(0, squares / n - mean * mean)) };
}

function half(g: Grey, w: number, h: number): Float32Array {
  const out = new Float32Array((w / 2) * (h / 2));
  for (let y = 0; y < h / 2; y++) {
    for (let x = 0; x < w / 2; x++) {
      const i = 2 * y * w + 2 * x;
      out[y * (w / 2) + x] = (g[i] + g[i + 1] + g[i + w] + g[i + w + 1]) / 4;
    }
  }
  return out;
}

/** Zooms around the middle. The edge pixels repeat where the picture ends. */
function zoomBy(g: Uint8Array, zoom: number): Grey {
  if (zoom === 1) return g;
  const out = new Float32Array(W * H);
  const clamp = (v: number, max: number) => Math.max(0, Math.min(max, v));
  for (let y = 0; y < H; y++) {
    const sy = clamp((y - H / 2) / zoom + H / 2, H - 1);
    const y0 = Math.min(H - 2, Math.floor(sy));
    for (let x = 0; x < W; x++) {
      const sx = clamp((x - W / 2) / zoom + W / 2, W - 1);
      const x0 = Math.min(W - 2, Math.floor(sx));
      const [fx, fy, i] = [sx - x0, sy - y0, y0 * W + x0];
      out[y * W + x] = (g[i] * (1 - fx) + g[i + 1] * fx) * (1 - fy) + (g[i + W] * (1 - fx) + g[i + W + 1] * fx) * fy;
    }
  }
  return out;
}
