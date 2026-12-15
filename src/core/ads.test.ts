import { describe, expect, it } from "vitest";
import { AD_REQUEST, shouldShowAd } from "./ads";

describe("shouldShowAd", () => {
  it("shows ads on the home screen and while the phone is working", () => {
    expect(shouldShowAd("home", { adsOff: false })).toBe(true);
    expect(shouldShowAd("working", { adsOff: false })).toBe(true);
  });

  it("never shows ads next to the user's own photos", () => {
    expect(shouldShowAd("trip", { adsOff: false })).toBe(false);
    expect(shouldShowAd("review", { adsOff: false })).toBe(false);
  });

  it("shows no ads at all after a trip pack is bought", () => {
    expect(shouldShowAd("home", { adsOff: true })).toBe(false);
  });
});

describe("AD_REQUEST", () => {
  it("asks only for non-personalized ads and passes no keywords", () => {
    expect(AD_REQUEST.requestNonPersonalizedAdsOnly).toBe(true);
    expect(AD_REQUEST.keywords).toBeUndefined();
    expect(AD_REQUEST.contentUrl).toBeUndefined();
  });
});
