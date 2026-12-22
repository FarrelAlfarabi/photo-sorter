import { NOT_SURE, type Group } from "../core/localSort";

export type Vector = ArrayLike<number>;

export interface WordGroup {
  /** What the user sees as the album name. */
  name: string;
  /** Any one of these may match a photo. */
  words: string[];
}

/** How far a group must beat everyday words. Locked on 166 test photos, then checked on 107 new ones. */
export const SURE_ENOUGH = 1.75;

const FILLER = /^(please\s+)?(sort|group|split|put)(\s+(them|photos|my photos))?\s+(into|by)\s+/i;
const AND = /\s+and\s+/i;

/**
 * "food and drinks, beach" is two groups, the first matching food or drinks.
 * An "and" in the last item (or with no commas) ends a list, so "food, views and selfies" is three groups.
 */
export function parseGroups(request: string): WordGroup[] {
  const items = request.replace(FILLER, "").split(/[,;\n]/).map((x) => x.trim()).filter(Boolean);
  const names = items.flatMap((item, i) => (i === items.length - 1 ? item.replace(/^and\s+/i, "").split(AND) : [item]));
  const seen = new Set<string>();
  return names
    .map((x) => x.trim())
    .filter((x) => x && !seen.has(x.toLowerCase()) && seen.add(x.toLowerCase()))
    .map((name) => ({ name, words: name.split(/\s+and\s+|\s*&\s*/i).filter(Boolean) }));
}

export const promptsFor = (word: string): string[] => [word, `a photo of ${word}`];

function unit(v: Vector): Float32Array {
  let sum = 0;
  for (let i = 0; i < v.length; i++) sum += v[i] * v[i];
  const len = Math.sqrt(sum) || 1;
  return Float32Array.from(v, (x) => x / len);
}

export function averageUnit(vectors: Vector[]): Float32Array {
  const sum = new Float32Array(vectors[0].length);
  for (const v of vectors) unit(v).forEach((x, i) => (sum[i] += x));
  return unit(sum);
}

function dot(a: Vector, b: Vector): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i] * b[i];
  return sum;
}

/** All vectors must have length 1. A null photo is one the phone could not read. */
export function matchPhotos(
  groups: WordGroup[],
  words: Record<string, Vector>,
  everyday: Vector[],
  photos: Record<string, Vector | null>,
  sureEnough = SURE_ENOUGH,
): Group[] {
  const out: Group[] = groups.map((g) => ({ name: g.name, photoIds: [] }));
  const unsure: string[] = [];
  for (const [id, photo] of Object.entries(photos)) {
    if (!photo) {
      unsure.push(id);
      continue;
    }
    const scores = groups.map((g) => Math.max(...g.words.map((w) => dot(photo, words[w]))));
    const best = Math.max(...scores);
    const usual = everyday.map((e) => dot(photo, e));
    const mean = usual.reduce((a, b) => a + b, 0) / usual.length;
    const spread = Math.sqrt(usual.reduce((a, b) => a + (b - mean) ** 2, 0) / usual.length);
    if (best - mean >= sureEnough * spread) out[scores.indexOf(best)].photoIds.push(id);
    else unsure.push(id);
  }
  if (unsure.length) out.push({ name: NOT_SURE, photoIds: unsure });
  return out.filter((g) => g.photoIds.length);
}
