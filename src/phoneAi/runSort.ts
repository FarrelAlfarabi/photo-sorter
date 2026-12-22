import type { Group } from "../core/localSort";
import everydayWords from "./everydayWords.json";
import { averageUnit, matchPhotos, parseGroups, promptsFor, type Vector } from "./match";
import type { Battery, SpeedRun } from "./speed";
import { tokenize } from "./tokenizer";

/** The part that needs a real phone. See modules/phone-ai. */
export interface PhoneModel {
  load(): Promise<void>;
  imageVector(uri: string): Promise<Vector>;
  textVector(tokenIds: number[]): Promise<Vector>;
  battery(): Promise<Battery>;
}

export interface PhonePhoto {
  id: string;
  uri: string;
}

/** Sorts photos by typed words with nothing leaving the phone. Each photo is read once while the app is open. */
export function createPhoneSorter(model: PhoneModel, now: () => number) {
  const photoVectors = new Map<string, Vector>();
  const wordVectors = new Map<string, Float32Array>();
  let loaded = false;

  async function wordVector(word: string): Promise<Float32Array> {
    const known = wordVectors.get(word);
    if (known) return known;
    const parts: Vector[] = [];
    for (const p of promptsFor(word)) parts.push(await model.textVector(tokenize(p)));
    const v = averageUnit(parts);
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
      const words: Record<string, Vector> = {};
      for (const w of groups.flatMap((g) => g.words)) words[w] = await wordVector(w);
      const everyday: Vector[] = [];
      for (const w of everydayWords) everyday.push(await wordVector(w));
      const wordsMs = now() - wordsStart;

      const perPhotoMs: number[] = [];
      let failed = 0;
      const vectors: Record<string, Vector | null> = {};
      for (const [i, p] of photos.entries()) {
        if (!photoVectors.has(p.id)) {
          const t = now();
          try {
            photoVectors.set(p.id, averageUnit([await model.imageVector(p.uri)]));
            perPhotoMs.push(now() - t);
          } catch {
            failed++; // Shown to the user as Not sure and counted in the report.
          }
        }
        vectors[p.id] = photoVectors.get(p.id) ?? null;
        onProgress?.(i + 1, photos.length);
      }
      const sorted = matchPhotos(groups, words, everyday, vectors);
      const totalMs = now() - start;
      return { groups: sorted, speed: { perPhotoMs, failed, loadMs, wordsMs, totalMs, before, after: await model.battery() } };
    },
  };
}
