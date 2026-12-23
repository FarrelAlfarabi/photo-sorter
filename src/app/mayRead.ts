interface Asked {
  /** Android lets the app see photos. That is not yet a yes to reading them. */
  access: boolean;
  /** The user tapped "Find my moments", now or earlier. */
  findMoments: boolean;
  /** The user picked dates, albums or photos since the app opened. */
  chose: boolean;
  hasScan: boolean;
}

/** What the app may read without a new tap. A scan is never in here: it only starts from a button. */
export function mayRead({ access, findMoments, chose, hasScan }: Asked): { allDates: boolean; count: boolean } {
  return { allDates: access && findMoments, count: access && chose && !hasScan };
}
