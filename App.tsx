import { StatusBar } from "expo-status-bar";
import { useEffect, useMemo, useState } from "react";
import { Alert, BackHandler, View } from "react-native";
import { tripTitle } from "./src/core/albums";
import { buildCleanupPlan, type CleanupPlan } from "./src/core/cleanup";
import { RECENT, sortableTrips, type Choice, type SortableTrip } from "./src/core/choice";
import { toggleKept, withoutKept, type Kept } from "./src/core/review";
import type { PhotoMeta } from "./src/core/types";
import { phoneModel } from "./src/device/phoneModel";
import { corrections, loadKept, saveKept } from "./src/device/storage";
import { askAccess, deletePhotos, photoAccess, scanLibrary, selectMorePhotos } from "./src/device/scan";
import { createPhoneSorter } from "./src/phoneAi/runSort";
import { HomeScreen } from "./src/ui/HomeScreen";
import { PhoneAiScreen } from "./src/ui/PhoneAiScreen";
import { PickScreen } from "./src/ui/PickScreen";
import { ReviewScreen } from "./src/ui/ReviewScreen";
import { TripScreen } from "./src/ui/TripScreen";
import { s } from "./src/ui/theme";

const RECENT_LIMIT = 500;
/** For a choice of dates, albums or picked photos. */
const CHOSEN_LIMIT = 2000;

interface Scan {
  photos: PhotoMeta[];
  uris: Record<string, string>;
  trips: SortableTrip[];
  more: boolean;
  /** All suggestions, also the ones the user unticked. */
  plan: CleanupPlan;
  kept: Kept;
}

type Route = { name: "home" } | { name: "trip"; index: number } | { name: "review" } | { name: "phone-ai" } | { name: "pick" };

export default function App() {
  // One sorter for the whole app, so a photo is read once however often a trip is sorted.
  const sorter = useMemo(() => (phoneModel ? createPhoneSorter(phoneModel, () => performance.now(), corrections) : null), []);
  const tz = -new Date().getTimezoneOffset();
  const [route, setRoute] = useState<Route>({ name: "home" });
  const [progress, setProgress] = useState<string | null>(null);
  const [scan, setScan] = useState<Scan | null>(null);
  const [choice, setChoice] = useState<Choice>(RECENT);
  const [someOnly, setSomeOnly] = useState(false);
  const limit = choice.kind === "recent" ? RECENT_LIMIT : CHOSEN_LIMIT;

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

  useEffect(() => {
    photoAccess().then((a) => setSomeOnly(a === "some"));
  }, []);

  /** An old scan may hold photos that are not in the new choice, so it goes. */
  function choose(next: Choice) {
    setChoice(next);
    setScan(null);
  }

  async function allowed(): Promise<boolean> {
    const access = await askAccess();
    setSomeOnly(access === "some");
    if (access === "none") Alert.alert("Permission needed", "Allow photo access so the app can look at your photos on this phone.");
    return access !== "none";
  }

  async function selectMore() {
    setSomeOnly((await selectMorePhotos()) === "some");
    setScan(null);
  }

  async function changeKind(next: Choice) {
    if (next.kind === "albums" && !(await allowed())) return;
    choose(next);
  }

  async function runScan() {
    if (!(await allowed())) return;
    setProgress("Starting...");
    try {
      const { photos, analysis, uris, more } = await scanLibrary(choice, limit, (d, t) => setProgress(`Looking at photo ${d} of ${t}`));
      const kept = new Set(await loadKept());
      setScan({ photos, uris, more, trips: sortableTrips(photos, choice), plan: buildCleanupPlan(photos, analysis), kept });
    } catch (e) {
      Alert.alert("Could not scan", e instanceof Error ? e.message : String(e));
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
    const ids = withoutKept(scan.plan, scan.kept).cuts.map((c) => c.id);
    if (await deletePhotos(ids)) {
      choose(choice.kind === "picked" ? { kind: "picked", ids: choice.ids.filter((id) => !ids.includes(id)) } : choice);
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
        key={route.index}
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
    screen = <PhoneAiScreen choice={choice} onBack={() => setRoute({ name: "home" })} />;
  } else if (route.name === "pick") {
    screen = (
      <PickScreen
        picked={choice.kind === "picked" ? choice.ids : []}
        max={CHOSEN_LIMIT}
        onBack={() => setRoute({ name: "home" })}
        onDone={(ids) => {
          choose({ kind: "picked", ids });
          setRoute({ name: "home" });
        }}
      />
    );
  } else {
    screen = (
      <HomeScreen
        scanLimit={RECENT_LIMIT}
        choice={choice}
        onChoice={changeKind}
        onPick={async () => {
          if (await allowed()) setRoute({ name: "pick" });
        }}
        someOnly={someOnly}
        onSelectMore={selectMore}
        cutAt={scan?.more ? limit : null}
        scanned={scan?.photos.length ?? null}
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
