import everydayWords from "./everydayWords.json";
import { describeWord } from "./describe";
import { createCorrections, groupKey, type Corrections } from "./learn";
import { known as builtIn, type Known } from "./known";
import type { Moment } from "./neighbours";
import { averageUnit, matchPhotos, parseGroups, promptsFor, type Match, type Vector } from "./match";
import { biggestPerson, type PersonBox } from "./people";
import type { Seen, SeenStore } from "./seen";
import type { Battery, SpeedRun } from "./speed";
import { tokenize } from "./tokenizer";

/** The part that needs a real phone. See modules/phone-ai. */
export interface PhoneModel {
  load(): Promise<void>;
  imageVector(uri: string): Promise<Vector>;
  textVector(tokenIds: number[]): Promise<Vector>;
  /** Starts opening a photo in the background, so that reading it does not have to wait. Left out where it cannot. */
  openAhead?(uri: string, people: boolean): void;
  /** Every possible person in the photo. */
  personBoxes(uri: string): Promise<PersonBox[]>;
  battery(): Promise<Battery>;
}

export interface PhonePhoto {
  id: string;
  /** Changes when the photo does. Without it nothing is remembered for next time. */
  key?: string;
  uri: string;
  /** When and where it was taken. Leave out when not known for sure. */
  moment?: Moment;
}

export type PhoneSorter = ReturnType<typeof createPhoneSorter>;

/** Forgets everything when the app closes. */
const noMemory = (): Corrections => createCorrections({ getItem: async () => null, setItem: async () => undefined });

/** How many photos are opened before the model needs them. More only costs memory. */
const AHEAD = 2;

/** Sorts photos by typed words with nothing leaving the phone. With `store` each photo is read once, without it once while the app is open. */
export function createPhoneSorter(model: PhoneModel, now: () => number, corrections: Corrections = noMemory(), known: Known = builtIn, store?: SeenStore) {
  const photoVectors = new Map<string, Float32Array>();
  const personShares = new Map<string, number>();
  const phraseVectors = new Map<string, Vector>();
  let loaded = false;
  let remembered: Map<string, Seen> | null = null;

  /** What was saved in an earlier run of the app. */
  async function recall(photos: PhonePhoto[]): Promise<void> {
    if (!store) return;
    remembered ??= await store.load().catch(() => new Map<string, Seen>());
    for (const { id, key } of photos) {
      const seen = key && remembered.get(key);
      if (!seen) continue;
      if (!photoVectors.has(id)) photoVectors.set(id, seen.vector);
      if (!personShares.has(id) && seen.share !== undefined) personShares.set(id, seen.share);
    }
  }

  async function phraseVector(phrase: string): Promise<Vector> {
    const ready = phraseVectors.get(phrase) ?? known.word(phrase);
    if (ready) {
      phraseVectors.set(phrase, ready);
      return ready;
    }
    const parts: Vector[] = [];
    for (const p of promptsFor(phrase)) parts.push(averageUnit([await model.textVector(tokenize(p))]));
    const v = averageUnit(parts);
    phraseVectors.set(phrase, v);
    return v;
  }

  async function phraseVectorsFor(phrases: string[]): Promise<Vector[]> {
    const out: Vector[] = [];
    for (const p of phrases) out.push(await phraseVector(p));
    return out;
  }

  return {
    async sort(request: string, photos: PhonePhoto[], onProgress?: (done: number, total: number) => void): Promise<Match & { speed: SpeedRun }> {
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
      const words: Record<string, Vector[]> = {};
      const rivals: Record<string, Vector[]> = {};
      for (const w of groups.flatMap((g) => g.words)) {
        const about = describeWord(w);
        words[w] = await phraseVectorsFor(about.phrases);
        rivals[w] = await phraseVectorsFor(about.rivals);
      }
      const everyday = usesWords ? await phraseVectorsFor(everydayWords) : [];
      const wordsMs = now() - wordsStart;

      const perPhotoMs: number[] = [];
      let failed = 0;
      const vectors: Record<string, Vector | null> = {};
      const shares: Record<string, number> = {};
      const notPhotos = new Set<string>();
      await recall(photos);
      const needsVector = (p: PhonePhoto) => !photoVectors.has(p.id);
      // Pictures of screens and papers go in no group, so who is in them does not matter.
      const isNotPhoto = (p: PhonePhoto) => !needsVector(p) && known.isNotPhoto(photoVectors.get(p.id)!);
      const needsPeople = (p: PhonePhoto) => usesPeople && !personShares.has(p.id) && !isNotPhoto(p);
      const unread = photos.filter((p) => needsVector(p) || needsPeople(p));
      let opened = 0;
      let reading = 0;
      const saving: Promise<void>[] = [];
      for (const [i, p] of photos.entries()) {
        if (p === unread[reading]) {
          reading++;
          for (; opened < Math.min(unread.length, reading + AHEAD); opened++) model.openAhead?.(unread[opened].uri, needsPeople(unread[opened]));
          const t = now();
          try {
            if (needsVector(p)) photoVectors.set(p.id, averageUnit([await model.imageVector(p.uri)]));
            if (needsPeople(p)) personShares.set(p.id, biggestPerson(await model.personBoxes(p.uri)));
            perPhotoMs.push(now() - t);
            if (store && p.key) saving.push(store.add(p.key, { vector: photoVectors.get(p.id)!, share: personShares.get(p.id) }).catch(() => undefined));
          } catch {
            failed++; // Shown to the user as Not sure and counted in the report.
          }
        }
        vectors[p.id] = photoVectors.get(p.id) ?? null;
        if (isNotPhoto(p)) notPhotos.add(p.id);
        const share = personShares.get(p.id);
        if (usesPeople && share !== undefined) shares[p.id] = share;
        onProgress?.(i + 1, photos.length);
      }
      await Promise.all(saving);
      const match = matchPhotos(groups, words, everyday, vectors, {
        personShare: shares,
        notPhotos,
        rivals,
        corrections: await corrections.all(),
        moments: Object.fromEntries(photos.map((p) => [p.id, p.moment])),
      });
      const totalMs = now() - start;
      return { ...match, speed: { perPhotoMs, failed, loadMs, wordsMs, totalMs, before, after: await model.battery() } };
    },

    /** The user moved photos to another group of this request. Group names as shown; anything else is Not sure. */
    async move(request: string, photos: { id: string; from: string }[], to: string): Promise<void> {
      const groups = parseGroups(request);
      const key = (name: string) => {
        const g = groups.find((x) => x.name === name);
        return g ? groupKey(g) : null;
      };
      await corrections.add(...photos.map(({ id, from }) => ({ photoId: id, vector: photoVectors.get(id) ?? null, from: key(from), to: key(to) })));
    },
  };
}
