import { groupByDay } from "./trips";
import type { PhotoMeta } from "./types";

export interface Group {
  name: string;
  photoIds: string[];
}

export interface DescribedPhoto {
  id: string;
  description: string;
  tags: string[];
}

export const NOT_SURE = "Not sure";

const FILLER = /^(please\s+)?(sort|group|split|put)(\s+(them|photos|my photos))?\s+(into|by)\s+/i;

/** "Food, views and selfies" -> ["Food", "views", "selfies"]. */
export function splitRequest(request: string): string[] {
  return request
    .replace(FILLER, "")
    .split(/,|\n|\band\b|&|;/i)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Small word families so common requests work offline. The AI sort handles anything richer. */
const SYNONYMS: Record<string, string[]> = {
  food: ["meal", "food", "dish", "drink", "restaurant", "cafe", "coffee", "snack", "dessert"],
  view: ["view", "scenery", "landscape", "nature", "mountain", "beach", "sunset", "sunrise", "sea", "lake"],
  selfie: ["selfie", "me", "portrait"],
  people: ["people", "friend", "group", "family", "person"],
  outfit: ["outfit", "ootd", "fashion", "clothes"],
  building: ["building", "architecture", "temple", "church", "museum", "city"],
  animal: ["animal", "pet", "dog", "cat", "bird"],
  night: ["night", "nightlife", "evening"],
  document: ["document", "ticket", "receipt", "passport", "screenshot"],
};

/** A word and its likely singular forms: "selfies" -> selfies, selfie, selfy; "views" -> views, view. */
const forms = (w: string): string[] => {
  const s = w.toLowerCase().trim();
  const out = [s];
  if (s.length > 3 && s.endsWith("s") && !s.endsWith("ss")) out.push(s.slice(0, -1));
  if (s.length > 4 && s.endsWith("ies")) out.push(s.slice(0, -3) + "y");
  return out;
};

function wordsFor(term: string): string[] {
  const mine = forms(term);
  for (const family of Object.values(SYNONYMS)) if (mine.some((f) => family.includes(f))) return family;
  return mine;
}

/** Free, offline sort by matching request words against saved tags and descriptions. Each photo goes to the first match. */
export function localSort(request: string, photos: DescribedPhoto[]): Group[] {
  const used = new Set<string>();
  const groups: Group[] = [];
  for (const name of splitRequest(request)) {
    const words = wordsFor(name);
    const ids = photos
      .filter((p) => !used.has(p.id))
      .filter((p) => {
        const seen = new Set([...p.tags, ...p.description.split(/[^A-Za-z]+/)].flatMap(forms));
        return words.some((w) => seen.has(w));
      })
      .map((p) => p.id);
    ids.forEach((id) => used.add(id));
    if (ids.length) groups.push({ name, photoIds: ids });
  }
  const rest = photos.filter((p) => !used.has(p.id)).map((p) => p.id);
  if (rest.length) groups.push({ name: NOT_SURE, photoIds: rest });
  return groups;
}

/** Requests the phone can answer from time alone. Returns null when the request needs descriptions. */
export function builtInSort(request: string, photos: PhotoMeta[], tzOffsetMinutes: number): Group[] | null {
  if (/^\s*(sort\s+)?by\s+day\s*$/i.test(request) || /^\s*day\s+by\s+day\s*$/i.test(request)) {
    return groupByDay(photos, tzOffsetMinutes).map((d, i) => ({ name: `Day ${i + 1} (${d.day})`, photoIds: d.photoIds }));
  }
  return null;
}
