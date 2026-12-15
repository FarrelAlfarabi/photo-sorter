// One banner ad. Non-personalized only, no keywords, never placed next to the user's photos (see src/core/ads.ts).
import { View } from "react-native";
import { AD_REQUEST, shouldShowAd, type Screen } from "../core/ads";

let ads: typeof import("react-native-google-mobile-ads") | null = null;
try {
  // Missing in Expo Go. The app still works, just without ads.
  ads = require("react-native-google-mobile-ads");
} catch {
  ads = null;
}

let started = false;
function start() {
  if (started || !ads) return;
  started = true;
  ads
    .default()
    .setRequestConfiguration({ maxAdContentRating: ads.MaxAdContentRating.PG })
    .then(() => ads!.default().initialize())
    .catch(() => undefined);
}

/** Set EXPO_PUBLIC_ADMOB_BANNER_ID for real ads. Without it, Google's test ad shows. */
const UNIT_ID = process.env.EXPO_PUBLIC_ADMOB_BANNER_ID;

export function AdBanner({ screen, adsOff }: { screen: Screen; adsOff: boolean }) {
  if (!ads || !shouldShowAd(screen, { adsOff })) return null;
  start();
  const { BannerAd, BannerAdSize, TestIds } = ads;
  return (
    <View style={{ alignItems: "center", marginTop: 12 }}>
      <BannerAd unitId={UNIT_ID || TestIds.BANNER} size={BannerAdSize.ANCHORED_ADAPTIVE_BANNER} requestOptions={AD_REQUEST} />
    </View>
  );
}
