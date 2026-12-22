import { StatusBar } from "expo-status-bar";
import { useEffect, useMemo, useState } from "react";
import { Alert, BackHandler, View } from "react-native";
import type { UsageInfo } from "./src/ai/client";
import { tripTitle } from "./src/core/albums";
import { buildCleanupPlan, type CleanupPlan } from "./src/core/cleanup";
import { toggleKept, withoutKept, type Kept } from "./src/core/review";
import type { Consent } from "./src/core/consent";
import { groupIntoTrips, type Trip } from "./src/core/trips";
import type { PhotoMeta } from "./src/core/types";
import { makeAiClient } from "./src/device/backend";
import { deletePhotos, ensurePermission, scanLibrary } from "./src/device/scan";
import { loadConsent } from "./src/device/storage";
import { HomeScreen } from "./src/ui/HomeScreen";
import { PhoneAiScreen } from "./src/ui/PhoneAiScreen";
import { ReviewScreen } from "./src/ui/ReviewScreen";
import { SettingsScreen } from "./src/ui/SettingsScreen";
import { TripScreen } from "./src/ui/TripScreen";
import { s } from "./src/ui/theme";

const SCAN_LIMIT = 500;

interface Scan {
  photos: PhotoMeta[];
  uris: Record<string, string>;
  trips: Trip[];
  /** All suggestions, also the ones the user unticked. */
  plan: CleanupPlan;
  kept: Kept;
}

type Route = { name: "home" } | { name: "trip"; index: number } | { name: "review" } | { name: "settings" } | { name: "phone-ai" };

export default function App() {
  const client = useMemo(makeAiClient, []);
  const tz = -new Date().getTimezoneOffset();
  const [route, setRoute] = useState<Route>({ name: "home" });
  const [progress, setProgress] = useState<string | null>(null);
  const [scan, setScan] = useState<Scan | null>(null);
  const [consent, setConsent] = useState<Consent | null>(null);
  const [usage, setUsage] = useState<UsageInfo | null>(null);

  const refreshUsage = () => client.usage().then(setUsage).catch(() => undefined);

  useEffect(() => {
    loadConsent().then(setConsent);
    refreshUsage();
  }, []);

  // Android back button returns to the home screen instead of closing the app.
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (route.name === "home") return false;
      setRoute({ name: "home" });
      return true;
    });
    return () => sub.remove();
  }, [route]);

  async function runScan() {
    if (!(await ensurePermission())) {
      Alert.alert("Permission needed", "Allow photo access so the app can look at your photos on this phone.");
      return;
    }
    setProgress("Starting...");
    try {
      const { photos, analysis, uris } = await scanLibrary(SCAN_LIMIT, (d, t) => setProgress(`Looking at photo ${d} of ${t}`));
      setScan({ photos, uris, trips: groupIntoTrips(photos), plan: buildCleanupPlan(photos, analysis), kept: new Set() });
    } finally {
      setProgress(null);
    }
  }

  async function removeJunk() {
    if (!scan) return;
    const ok = await deletePhotos(withoutKept(scan.plan, scan.kept).cuts.map((c) => c.id));
    if (ok) {
      setScan(null);
      setRoute({ name: "home" });
      Alert.alert("Removed", "Scan again to see your cleaned-up trips.");
    }
  }

  const adsOff = usage?.adsOff ?? false;

  let screen: React.ReactNode;
  if (route.name === "trip" && scan) {
    const trip = scan.trips[route.index];
    const ids = new Set(trip.photoIds);
    screen = (
      <TripScreen
        key={trip.start}
        title={tripTitle(trip, tz)}
        photos={scan.photos.filter((p) => ids.has(p.id))}
        cleanup={withoutKept(scan.plan, scan.kept)}
        uris={scan.uris}
        client={client}
        consent={consent}
        adsOff={adsOff}
        tz={tz}
        onConsent={setConsent}
        onUsageChanged={refreshUsage}
        onBack={() => setRoute({ name: "home" })}
      />
    );
  } else if (route.name === "review" && scan) {
    screen = (
      <ReviewScreen
        plan={scan.plan}
        kept={scan.kept}
        uris={scan.uris}
        onToggle={(id) => setScan((now) => now && { ...now, kept: toggleKept(now.kept, id) })}
        onBack={() => setRoute({ name: "home" })}
        onRemove={removeJunk}
      />
    );
  } else if (route.name === "phone-ai") {
    screen = <PhoneAiScreen onBack={() => setRoute({ name: "home" })} />;
  } else if (route.name === "settings") {
    screen = (
      <SettingsScreen consent={consent} usage={usage} isDemo={client.isDemo} onConsent={setConsent} onBack={() => setRoute({ name: "home" })} />
    );
  } else {
    screen = (
      <HomeScreen
        scanLimit={SCAN_LIMIT}
        progress={progress}
        trips={scan?.trips ?? null}
        plan={scan?.plan ?? null}
        isDemo={client.isDemo}
        adsOff={adsOff}
        tz={tz}
        onScan={runScan}
        onOpenTrip={(index) => setRoute({ name: "trip", index })}
        onReviewJunk={() => setRoute({ name: "review" })}
        onPhoneAi={() => setRoute({ name: "phone-ai" })}
        onSettings={() => setRoute({ name: "settings" })}
      />
    );
  }

  return (
    <View style={s.root}>
      <StatusBar style="dark" />
      {screen}
    </View>
  );
}
