import { NOT_SURE, type Group } from "../core/groups";
import { groupKey, lift, type Correction } from "./learn";
import { nearCopies } from "./nearCopies";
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

/** How far a group must beat everyday words. Set on one half of the test photos, then checked on the other half. Higher means more Not sure. */
export const SURE_ENOUGH = 2.3;
/** A rival may fit this much better before the photo leaves the group. */
const RIVAL_LEAD = 0.5;

const FILLER =
  /^((please\s+)?(sort|group|split|put)(\s+(them|photos|my photos))?\s+(into|by)|(tolong\s+)?(urutkan|kelompokkan|pisahkan|bagi|sortir|atur)(\s+(foto|gambar)(\s+(saya|ku|aku))?)?\s+(ke\s+dalam|ke|menjadi|jadi|berdasarkan))\s+/i;

/** The groups the user tapped and the ones typed, as one request. Typed words come last, since an "and" there ends a list. */
export const requestOf = (tapped: string[], typed: string): string => [...tapped, typed.trim().replace(FILLER, "")].filter(Boolean).join(", ");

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

export const promptsFor = (word: string): string[] => [word, `this is a photo of ${word}.`];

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

/** Answers of `dot`, so that sorting the same photos again by other groups only works out what is new. */
const known = new WeakMap<object, WeakMap<object, number>>();

/** Vectors must not change after their first use here. */
function dot(photo: Vector, word: Vector): number {
  let answers = known.get(photo);
  if (!answers) known.set(photo, (answers = new WeakMap()));
  let sum = answers.get(word);
  if (sum === undefined) {
    sum = 0;
    for (let i = 0, n = photo.length; i < n; i++) sum += photo[i] * word[i];
    answers.set(word, sum);
  }
  return sum;
}

export interface MatchHelp {
  /** How much of each photo its biggest person covers. No entry means it was not checked. */
  personShare?: Record<string, number>;
  /** Photos the user moved before. */
  corrections?: Correction[];
  /** When and where each photo was taken, if known. */
  moments?: Record<string, Moment | undefined>;
  /** Pictures of screens and papers. They go in no group. */
  notPhotos?: ReadonlySet<string>;
  /** Per word: what the model mixes up with it. */
  rivals?: Record<string, Vector[]>;
  sureEnough?: number;
}

export interface Match {
  groups: Group[];
  /** Photos that look the same as a better one in their group. They are in no group. */
  copies: string[];
}

/** All vectors must have length 1. A word may have several: the best one counts. A null photo is one the phone could not read. */
export function matchPhotos(
  groups: WordGroup[],
  words: Record<string, Vector[]>,
  everyday: Vector[],
  photos: Record<string, Vector | null>,
  { personShare = {}, corrections = [], moments = {}, notPhotos = new Set(), rivals = {}, sureEnough = SURE_ENOUGH }: MatchHelp = {},
): Match {
  const keys = groups.map(groupKey);
  const withPeople = groups.findIndex((g) => g.people === "with");
  const withoutPeople = groups.findIndex((g) => g.people === "without");

  /** Score per group, in spreads above everyday words. -Infinity for groups without words. */
  const scoresFor = (photo: Vector): number[] => {
    const usual = everyday.map((e) => dot(photo, e));
    const mean = usual.reduce((a, b) => a + b, 0) / usual.length;
    const spread = Math.sqrt(usual.reduce((a, b) => a + (b - mean) ** 2, 0) / usual.length);
    const closest = (looks: Vector[]) => Math.max(...looks.map((v) => (dot(photo, v) - mean) / spread));
    return groups.map((g, i) => {
      const best = Math.max(
        ...g.words.map((w) => {
          const score = closest(words[w]);
          return score < closest(rivals[w] ?? []) - RIVAL_LEAD ? -Infinity : score;
        }),
      );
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
    // No moment either, so it says nothing about the photos around it.
    if (answer === null && notPhotos.has(id)) return { id, group: -1, scores: groups.map(() => -Infinity) };
    if (answer !== null) return { id, group: answer, scores: groups.map(() => -Infinity), moment: moments[id] };
    return { id, group: pick(scores, personShare[id]), scores, moment: moments[id] };
  });
  const final = askNeighbours(placed);

  /** The best fit first. What the user put there by hand always stays. */
  const copiesIn = (index: number): string[] => {
    const inGroup = placed.filter((p, i) => final[i] === index);
    const byHand = new Set(inGroup.filter((p) => userAnswer(corrections, p.id, keys) !== null).map((p) => p.id));
    const rank = (p: Placed) => (byHand.has(p.id) ? Infinity : p.scores[index]);
    const looks = inGroup
      .sort((a, b) => (rank(a) === rank(b) ? 0 : rank(b) - rank(a)))
      .flatMap(({ id, moment }) => (photos[id] ? [{ id, moment, vector: photos[id] }] : []));
    return nearCopies(looks).filter((id) => !byHand.has(id));
  };
  const copies = groups.flatMap((_, i) => copiesIn(i));

  const hidden = new Set(copies);
  const named = (index: number, name: string) => ({
    name,
    photoIds: placed.filter((p, i) => final[i] === index && !hidden.has(p.id)).map((p) => p.id),
  });
  return { groups: [...groups.map((g, i) => named(i, g.name)), named(-1, NOT_SURE)].filter((g) => g.photoIds.length), copies };
}

/** Where the user put this very photo: a group index, -1 for Not sure, or null when they never said. */
function userAnswer(corrections: Correction[], photoId: string, keys: string[]): number | null {
  const mine = corrections.filter((c) => c.photoId === photoId).reverse();
  const moved = mine.find((c) => c.to !== null && keys.includes(c.to));
  if (moved) return keys.indexOf(moved.to!);
  return mine.some((c) => c.to === null && c.from !== null && keys.includes(c.from)) ? -1 : null;
}
