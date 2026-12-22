import { StatusBar } from "expo-status-bar";
import { useEffect, useMemo, useState } from "react";
import { Alert, BackHandler, View } from "react-native";
import { tripTitle } from "./src/core/albums";
import { buildCleanupPlan, type CleanupPlan } from "./src/core/cleanup";
import { toggleKept, withoutKept, type Kept } from "./src/core/review";
import { groupIntoTrips, type Trip } from "./src/core/trips";
import type { PhotoMeta } from "./src/core/types";
import { phoneModel } from "./src/device/phoneModel";
import { corrections, loadKept, saveKept } from "./src/device/storage";
import { deletePhotos, ensurePermission, scanLibrary } from "./src/device/scan";
import { createPhoneSorter } from "./src/phoneAi/runSort";
import { HomeScreen } from "./src/ui/HomeScreen";
import { PhoneAiScreen } from "./src/ui/PhoneAiScreen";
import { ReviewScreen } from "./src/ui/ReviewScreen";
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

type Route = { name: "home" } | { name: "trip"; index: number } | { name: "review" } | { name: "phone-ai" };

export default function App() {
  // One sorter for the whole app, so a photo is read once however often a trip is sorted.
  const sorter = useMemo(() => (phoneModel ? createPhoneSorter(phoneModel, () => performance.now(), corrections) : null), []);
  const tz = -new Date().getTimezoneOffset();
  const [route, setRoute] = useState<Route>({ name: "home" });
  const [progress, setProgress] = useState<string | null>(null);
  const [scan, setScan] = useState<Scan | null>(null);

  const [learned, setLearned] = useState(0);
  useEffect(() => {
    if (route.name === "home") corrections.all().then((c) => setLearned(c.length));
  }, [route]);

  async function forget() {
    await corrections.clear();
    setLearned(0);
  }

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
      setScan({ photos, uris, trips: groupIntoTrips(photos), plan: buildCleanupPlan(photos, analysis), kept: new Set(await loadKept()) });
    } finally {
      setProgress(null);
    }
  }

  function toggle(id: string) {
    if (!scan) return;
    const kept = toggleKept(scan.kept, id);
    setScan({ ...scan, kept });
    saveKept(kept);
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
        sorter={sorter}
        tz={tz}
        onBack={() => setRoute({ name: "home" })}
      />
    );
  } else if (route.name === "review" && scan) {
    screen = (
      <ReviewScreen
        plan={scan.plan}
        kept={scan.kept}
        uris={scan.uris}
        onToggle={toggle}
        onBack={() => setRoute({ name: "home" })}
        onRemove={removeJunk}
      />
    );
  } else if (route.name === "phone-ai") {
    screen = <PhoneAiScreen onBack={() => setRoute({ name: "home" })} />;
  } else {
    screen = (
      <HomeScreen
        scanLimit={SCAN_LIMIT}
        progress={progress}
        trips={scan?.trips ?? null}
        plan={scan?.plan ?? null}
        tz={tz}
        onScan={runScan}
        onOpenTrip={(index) => setRoute({ name: "trip", index })}
        onReviewJunk={() => setRoute({ name: "review" })}
        learned={learned}
        onForget={forget}
        onPhoneAi={() => setRoute({ name: "phone-ai" })}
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
