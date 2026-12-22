import { NOT_SURE, type Group } from "../core/groups";
import { aboutPeople, MAIN_SHARE, MIN_SHARE, peopleKind } from "./people";
import { toEnglish } from "./translate";

export type Vector = ArrayLike<number>;

export interface WordGroup {
  /** What the user sees as the album name. */
  name: string;
  /** English words for the picture model. Any one of these may match a photo. */
  words: string[];
  /** Set when the group asks for photos with, or without, people. */
  people?: "with" | "without";
}

/** How far a group must beat everyday words. Locked on 166 test photos, then checked on 107 new ones. */
export const SURE_ENOUGH = 1.75;

const FILLER =
  /^((please\s+)?(sort|group|split|put)(\s+(them|photos|my photos))?\s+(into|by)|(tolong\s+)?(urutkan|kelompokkan|pisahkan|bagi|sortir|atur)(\s+(foto|gambar)(\s+(saya|ku|aku))?)?\s+(ke\s+dalam|ke|menjadi|jadi|berdasarkan))\s+/i;
const AND = /\s+(?:and|dan)\s+/i;

/**
 * "food and drinks, beach" is two groups, the first matching food or drinks.
 * An "and" in the last item (or with no commas) ends a list, so "food, views and selfies" is three groups.
 */
export function parseGroups(request: string): WordGroup[] {
  const items = request.trim().replace(FILLER, "").split(/[,;\n]/).map((x) => x.trim()).filter(Boolean);
  const names = items.flatMap((item, i) => (i === items.length - 1 ? item.replace(/^(and|dan)\s+/i, "").split(AND) : [item]));
  const seen = new Set<string>();
  return names
    .map((x) => x.trim())
    .filter((x) => x && !seen.has(x.toLowerCase()) && seen.add(x.toLowerCase()))
    .map(toGroup);
}

function toGroup(name: string): WordGroup {
  const parts = name.split(/\s+(?:and|dan)\s+|\s*&\s*/i).filter(Boolean);
  const words = parts.filter((p) => !peopleKind(p)).map(toEnglish);
  const people = parts.map(peopleKind).find((k) => k !== null);
  return people ? { name, words, people } : { name, words };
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

/** The best word group for one photo, or -1 when no group clearly beats everyday words. */
function bestByWords(groups: WordGroup[], words: Record<string, Vector>, everyday: Vector[], photo: Vector, sureEnough: number): number {
  const scores = groups.map((g) => Math.max(...g.words.map((w) => dot(photo, words[w]))));
  const best = Math.max(...scores);
  if (best === -Infinity) return -1;
  const usual = everyday.map((e) => dot(photo, e));
  const mean = usual.reduce((a, b) => a + b, 0) / usual.length;
  const spread = Math.sqrt(usual.reduce((a, b) => a + (b - mean) ** 2, 0) / usual.length);
  return best - mean >= sureEnough * spread ? scores.indexOf(best) : -1;
}

/**
 * All vectors must have length 1. A null photo is one the phone could not read.
 * `personShare`: how much of each photo its biggest person covers. No entry means it was not checked.
 */
export function matchPhotos(
  groups: WordGroup[],
  words: Record<string, Vector>,
  everyday: Vector[],
  photos: Record<string, Vector | null>,
  personShare: Record<string, number> = {},
  sureEnough = SURE_ENOUGH,
): Group[] {
  const out: Group[] = groups.map((g) => ({ name: g.name, photoIds: [] }));
  const unsure: string[] = [];
  const withPeople = groups.findIndex((g) => g.people === "with");
  const withoutPeople = groups.findIndex((g) => g.people === "without");

  const pick = (id: string, photo: Vector | null): number => {
    const byWords = photo ? bestByWords(groups, words, everyday, photo, sureEnough) : -1;
    const share = personShare[id];
    if (share === undefined) return byWords;
    if (share < MIN_SHARE) return byWords >= 0 ? byWords : withoutPeople;
    const personIsMain = share >= MAIN_SHARE && withPeople >= 0;
    if (byWords >= 0 && !(personIsMain && !groups[byWords].words.some(aboutPeople))) return byWords;
    return withPeople;
  };

  for (const [id, photo] of Object.entries(photos)) {
    const i = pick(id, photo);
    if (i >= 0) out[i].photoIds.push(id);
    else unsure.push(id);
  }
  if (unsure.length) out.push({ name: NOT_SURE, photoIds: unsure });
  return out.filter((g) => g.photoIds.length);
}
