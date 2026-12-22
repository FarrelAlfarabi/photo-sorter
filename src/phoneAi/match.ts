import { NOT_SURE, type Group } from "../core/groups";
import { describeWord } from "./describe";
import { groupKey, lift, type Correction } from "./learn";
import { askNeighbours, type Moment, type Placed } from "./neighbours";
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

/** How far a group must beat everyday words. Set on 166 photos, then checked on 207 others. Higher means more Not sure. */
export const SURE_ENOUGH = 1.95;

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

export interface MatchHelp {
  /** How much of each photo its biggest person covers. No entry means it was not checked. */
  personShare?: Record<string, number>;
  /** Photos the user moved before. */
  corrections?: Correction[];
  /** When and where each photo was taken, if known. */
  moments?: Record<string, Moment | undefined>;
  sureEnough?: number;
}

/** All vectors must have length 1. A null photo is one the phone could not read. */
export function matchPhotos(
  groups: WordGroup[],
  words: Record<string, Vector>,
  everyday: Vector[],
  photos: Record<string, Vector | null>,
  { personShare = {}, corrections = [], moments = {}, sureEnough = SURE_ENOUGH }: MatchHelp = {},
): Group[] {
  const keys = groups.map(groupKey);
  const withPeople = groups.findIndex((g) => g.people === "with");
  const withoutPeople = groups.findIndex((g) => g.people === "without");

  /** Score per group, in spreads above everyday words. -Infinity for groups without words. */
  const scoresFor = (photo: Vector): number[] => {
    const usual = everyday.map((e) => dot(photo, e));
    const mean = usual.reduce((a, b) => a + b, 0) / usual.length;
    const spread = Math.sqrt(usual.reduce((a, b) => a + (b - mean) ** 2, 0) / usual.length);
    return groups.map((g, i) => {
      const best = Math.max(...g.words.map((w) => (dot(photo, words[w]) - mean) / spread + describeWord(w).headStart));
      return best === -Infinity ? best : best + lift(corrections, photo, keys[i]);
    });
  };

  const pick = (scores: number[], share: number | undefined): number => {
    const best = Math.max(...scores);
    const byWords = best >= sureEnough ? scores.indexOf(best) : -1;
    if (share === undefined) return byWords;
    if (share < MIN_SHARE) return byWords >= 0 ? byWords : withoutPeople;
    const personIsMain = share >= MAIN_SHARE && withPeople >= 0;
    if (byWords >= 0 && !(personIsMain && !groups[byWords].words.some(aboutPeople))) return byWords;
    return withPeople;
  };

  const placed: Placed[] = Object.entries(photos).map(([id, photo]) => {
    const scores = photo ? scoresFor(photo) : groups.map(() => -Infinity);
    const answer = userAnswer(corrections, id, keys);
    if (answer !== null) return { id, group: answer, scores: groups.map(() => -Infinity), moment: moments[id] };
    return { id, group: pick(scores, personShare[id]), scores, moment: moments[id] };
  });
  const final = askNeighbours(placed);

  const named = (index: number, name: string) => ({ name, photoIds: placed.filter((_, i) => final[i] === index).map((p) => p.id) });
  return [...groups.map((g, i) => named(i, g.name)), named(-1, NOT_SURE)].filter((g) => g.photoIds.length);
}

/** Where the user put this very photo: a group index, -1 for Not sure, or null when they never said. */
function userAnswer(corrections: Correction[], photoId: string, keys: string[]): number | null {
  const mine = corrections.filter((c) => c.photoId === photoId).reverse();
  const moved = mine.find((c) => c.to !== null && keys.includes(c.to));
  if (moved) return keys.indexOf(moved.to!);
  return mine.some((c) => c.to === null && c.from !== null && keys.includes(c.from)) ? -1 : null;
}
