import type { Group } from "../core/groups";
import everydayWords from "./everydayWords.json";
import { describeWord } from "./describe";
import { createCorrections, groupKey, type Corrections } from "./learn";
import type { Moment } from "./neighbours";
import { averageUnit, matchPhotos, parseGroups, promptsFor, type Vector } from "./match";
import { biggestPerson, type PersonBox } from "./people";
import type { Battery, SpeedRun } from "./speed";
import { tokenize } from "./tokenizer";

/** The part that needs a real phone. See modules/phone-ai. */
export interface PhoneModel {
  load(): Promise<void>;
  imageVector(uri: string): Promise<Vector>;
  textVector(tokenIds: number[]): Promise<Vector>;
  /** Every possible person in the photo. */
  personBoxes(uri: string): Promise<PersonBox[]>;
  battery(): Promise<Battery>;
}

export interface PhonePhoto {
  id: string;
  uri: string;
  /** When and where it was taken. Leave out when not known for sure. */
  moment?: Moment;
}

export type PhoneSorter = ReturnType<typeof createPhoneSorter>;

/** Forgets everything when the app closes. */
const noMemory = (): Corrections => createCorrections({ getItem: async () => null, setItem: async () => undefined });

/** Sorts photos by typed words with nothing leaving the phone. Each photo is read once while the app is open. */
export function createPhoneSorter(model: PhoneModel, now: () => number, corrections: Corrections = noMemory()) {
  const photoVectors = new Map<string, Vector>();
  const personShares = new Map<string, number>();
  const wordVectors = new Map<string, Float32Array>();
  let loaded = false;

  async function wordVector(word: string): Promise<Float32Array> {
    const known = wordVectors.get(word);
    if (known) return known;
    const looks: Vector[] = [];
    for (const phrase of describeWord(word).phrases) {
      const parts: Vector[] = [];
      for (const p of promptsFor(phrase)) parts.push(await model.textVector(tokenize(p)));
      looks.push(averageUnit(parts));
    }
    const v = averageUnit(looks);
    wordVectors.set(word, v);
    return v;
  }

  return {
    async sort(request: string, photos: PhonePhoto[], onProgress?: (done: number, total: number) => void): Promise<{ groups: Group[]; speed: SpeedRun }> {
      const groups = parseGroups(request);
      if (!groups.length) throw new Error("Type at least one group, for example: food, beach, selfies");

      const before = await model.battery();
      const start = now();
      if (!loaded) await model.load();
      loaded = true;
      const loadMs = now() - start;

      const wordsStart = now();
      const usesWords = groups.some((g) => g.words.length);
      const usesPeople = groups.some((g) => g.people);
      const words: Record<string, Vector> = {};
      for (const w of groups.flatMap((g) => g.words)) words[w] = await wordVector(w);
      const everyday: Vector[] = [];
      if (usesWords) for (const w of everydayWords) everyday.push(await wordVector(w));
      const wordsMs = now() - wordsStart;

      const perPhotoMs: number[] = [];
      let failed = 0;
      const vectors: Record<string, Vector | null> = {};
      const shares: Record<string, number> = {};
      for (const [i, p] of photos.entries()) {
        const needsVector = usesWords && !photoVectors.has(p.id);
        const needsPeople = usesPeople && !personShares.has(p.id);
        if (needsVector || needsPeople) {
          const t = now();
          try {
            if (needsVector) photoVectors.set(p.id, averageUnit([await model.imageVector(p.uri)]));
            if (needsPeople) personShares.set(p.id, biggestPerson(await model.personBoxes(p.uri)));
            perPhotoMs.push(now() - t);
          } catch {
            failed++; // Shown to the user as Not sure and counted in the report.
          }
        }
        vectors[p.id] = photoVectors.get(p.id) ?? null;
        const share = personShares.get(p.id);
        if (usesPeople && share !== undefined) shares[p.id] = share;
        onProgress?.(i + 1, photos.length);
      }
      const sorted = matchPhotos(groups, words, everyday, vectors, {
        personShare: shares,
        corrections: await corrections.all(),
        moments: Object.fromEntries(photos.map((p) => [p.id, p.moment])),
      });
      const totalMs = now() - start;
      return { groups: sorted, speed: { perPhotoMs, failed, loadMs, wordsMs, totalMs, before, after: await model.battery() } };
    },

    /** The user moved a photo from one group of this request to another. Group names as shown; anything else is Not sure. */
    async move(request: string, photoId: string, from: string, to: string): Promise<void> {
      const groups = parseGroups(request);
      const key = (name: string) => {
        const g = groups.find((x) => x.name === name);
        return g ? groupKey(g) : null;
      };
      await corrections.add({ photoId, vector: photoVectors.get(photoId) ?? null, from: key(from), to: key(to) });
    },
  };
}
