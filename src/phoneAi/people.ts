/** How sure the detector is that this is a person (0 to 1), and the share of the photo the person covers. */
export type PersonBox = [score: number, share: number];

/** Set on 125 public photos, then checked on 93 new ones. */
const SURE_PERSON = 0.5;
/** Smaller figures are passers-by far away. */
export const MIN_SHARE = 0.02;
/** From here on the photo is about the person, not the place. */
export const MAIN_SHARE = 0.15;

const WITH = /^(photos? |pictures? |foto |gambar )?((with|dengan|ada|berisi) )?(a |any )?(people|persons?|humans?|someone|orang([ -]orang)?|manusia)$/i;
const WITHOUT = /^(photos? |pictures? |foto |gambar )?(no|without|without any|tanpa|tidak ada|tak ada|nggak ada|gak ada) (a )?(people|persons?|humans?|orang|manusia)$/i;
const ABOUT_PEOPLE =
  /\b(selfies?|portraits?|famil(y|ies)|friends?|child(ren)?|kids?|bab(y|ies)|weddings?|bride|couples?|crowds?|graduations?|part(y|ies)|meetings?|concerts?|sports?)\b/i;

/** Finding people is a job for a person detector: the picture model is bad at it. */
export function peopleKind(typed: string): "with" | "without" | null {
  const t = typed.trim();
  return WITHOUT.test(t) ? "without" : WITH.test(t) ? "with" : null;
}

export const biggestPerson = (boxes: PersonBox[]): number =>
  boxes.reduce((max, [score, share]) => (score >= SURE_PERSON ? Math.max(max, share) : max), 0);

export const aboutPeople = (word: string): boolean => ABOUT_PEOPLE.test(word);
