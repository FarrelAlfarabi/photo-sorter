import words from "./indonesian.json";

const ENGLISH = new Map(Object.entries(words));
const PHOTOS_OF = /^((foto|gambar)([\s-]+(foto|gambar))?|(photos?|pictures?)\s+(of|with))\s+/i;

/** The model only knows English. Common Indonesian groups are looked up; anything else is passed on as typed. */
export function toEnglish(typed: string): string {
  const bare = typed.trim().replace(PHOTOS_OF, "");
  return ENGLISH.get(bare.toLowerCase().replace(/[\s-]+/g, " ")) ?? bare;
}
