/** Screens of the app. Ads are allowed only where no personal photo is on screen. */
export type Screen = "home" | "working" | "trip" | "review" | "settings";

const AD_SCREENS: ReadonlySet<Screen> = new Set(["home", "working"]);

export function shouldShowAd(screen: Screen, opts: { adsOff: boolean }): boolean {
  return !opts.adsOff && AD_SCREENS.has(screen);
}

/**
 * Every ad request. Non-personalized only, and nothing about the user's photos (no keywords, no content URL),
 * so the ad SDK never learns what is in the library.
 */
export const AD_REQUEST: { requestNonPersonalizedAdsOnly: true; keywords?: string[]; contentUrl?: string } = {
  requestNonPersonalizedAdsOnly: true,
};
