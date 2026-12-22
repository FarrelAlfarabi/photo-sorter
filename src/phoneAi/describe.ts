import table from "./descriptions.json";

interface Entry {
  names: string[];
  phrases: string[];
  /** Things the model mixes up with this. A photo that fits one of them clearly better is not in the group. */
  rivals?: string[];
}

const BY_NAME = new Map((table as Entry[]).flatMap((e) => e.names.map((n) => [n, e] as const)));

/**
 * What to look for when the user types this word. Only words that scored better this way are in the table:
 * tuned on one half of the test photos, then checked on the other half (docs/phone-ai-test.md).
 */
export function describeWord(word: string): { phrases: string[]; rivals: string[] } {
  const entry = BY_NAME.get(word.trim().toLowerCase());
  return { phrases: entry?.phrases ?? [word], rivals: entry?.rivals ?? [] };
}

/** Group names shown as buttons. Each was scored on real photos. */
export const READY_GROUPS = [
  "Food", "Drinks", "People", "Selfies", "Beach", "Mountains", "Nature", "City", "Night",
  "Sunsets", "Animals", "Flowers", "Temples", "Museums", "Hotel room",
];

const namesIn = (request: string): string[] => request.split(",").map((x) => x.trim()).filter(Boolean);

export const hasGroup = (request: string, group: string): boolean =>
  namesIn(request).some((n) => n.toLowerCase() === group.toLowerCase());

/** Adds the group to the typed request, or takes it out again. */
export function toggleGroup(request: string, group: string): string {
  const names = namesIn(request).filter((n) => !/^by day$/i.test(n));
  if (hasGroup(request, group)) return names.filter((n) => n.toLowerCase() !== group.toLowerCase()).join(", ");
  return [...names, group].join(", ");
}
