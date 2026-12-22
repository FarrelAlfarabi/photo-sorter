import { StatusBar } from "expo-status-bar";
import { useEffect, useMemo, useRef, useState } from "react";
import { Alert, BackHandler, View } from "react-native";
import { runJob } from "./src/app/job";
import { withoutPhotos } from "./src/app/savedScan";
import { buildCleanupPlan, type CleanupPlan } from "./src/core/cleanup";
import { isReady, lastDays, type Choice, type Found } from "./src/core/choice";
import { toggleKept, withoutKept, type Kept } from "./src/core/review";
import { photoSets, type PhotoSet } from "./src/core/trips";
import type { PhotoMeta } from "./src/core/types";
import { askNotifications, jobPhone } from "./src/device/jobPhone";
import { phoneModel } from "./src/device/phoneModel";
import { corrections, lastScan, loadKept, loadNotTrips, loadScanSpeed, saveKept, saveNotTrips, saveScanSpeed, type TimeSpan } from "./src/device/storage";
import { askAccess, canRemove, countChosen, otherDays, photoAccess, photosStillThere, removePhotos, scanLibrary, selectMorePhotos, type Access, type ScanResult } from "./src/device/scan";
import { createPhoneSorter } from "./src/phoneAi/runSort";
import { HomeScreen } from "./src/ui/HomeScreen";
import { PhoneAiScreen } from "./src/ui/PhoneAiScreen";
import { PickScreen } from "./src/ui/PickScreen";
import { ReviewScreen } from "./src/ui/ReviewScreen";
import { TripScreen } from "./src/ui/TripScreen";
import { s } from "./src/ui/theme";

const NO_JUNK: CleanupPlan = { mode: "suggest-only", cuts: [], bursts: [] };

interface Scan {
  photos: PhotoMeta[];
  others: PhotoMeta[];
  uris: Record<string, string>;
  notes: string[];
  /** All suggestions, also the ones the user unticked. */
  plan: CleanupPlan;
  kept: Kept;
}

type Route = { name: "home" } | { name: "sort"; set: PhotoSet; isTrip: boolean } | { name: "review" } | { name: "phone-ai" } | { name: "pick" };

export default function App() {
  // One sorter for the whole app, so a photo is read once however often a trip is sorted.
  const sorter = useMemo(() => (phoneModel ? createPhoneSorter(phoneModel, () => performance.now(), corrections) : null), []);
  const tz = -new Date().getTimezoneOffset();
  const [route, setRoute] = useState<Route>({ name: "home" });
  const [progress, setProgress] = useState<string | null>(null);
  const [scan, setScan] = useState<Scan | null>(null);
  const [choice, setChoice] = useState<Choice>(() => ({ kind: "dates", ...lastDays(30, Date.now()) }));
  const [access, setAccess] = useState<Access>("none");
  const [found, setFound] = useState<Found | null>(null);
  const [msPerPhoto, setMsPerPhoto] = useState(0);
  const [notTrips, setNotTrips] = useState<TimeSpan[]>([]);
  const stop = useRef(false);
  /** The user started something, so the last scan must not come back over it. */
  const touched = useRef(false);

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
    photoAccess().then((now) => {
      setAccess(now);
      if (now !== "none") restore();
    });
    loadScanSpeed().then(setMsPerPhoto);
    loadNotTrips().then(setNotTrips);
  }, []);

  // Count again when the choice changes. Before the first permission there is nothing to count yet.
  useEffect(() => {
    let old = false;
    setFound(null);
    if (!scan && access !== "none" && isReady(choice)) countChosen(choice).then((f) => !old && setFound(f), () => {});
    return () => {
      old = true;
    };
  }, [choice, scan, access]);

  const sets = useMemo(() => scan && photoSets(scan.photos, notTrips, tz, scan.others), [scan?.photos, scan?.others, notTrips, tz]);
  const plan = useMemo(() => scan && withoutKept(scan.plan, scan.kept), [scan]);

  function rejectTrip({ start, end }: PhotoSet) {
    const next = [...notTrips, { start, end }];
    setNotTrips(next);
    saveNotTrips(next);
    setRoute({ name: "home" });
  }

  /** Brings back the last scan, for when Android closed the app in the background. */
  async function restore() {
    const old = await lastScan.load(photosStillThere);
    if (!old || touched.current) return;
    const kept = new Set(await loadKept());
    const others = await otherDays(old.photos);
    if (touched.current) return;
    setChoice(old.choice);
    setScan({ ...old, others, kept });
  }

  /** An old scan may hold photos that are not in the new choice, so it goes. */
  function choose(next: Choice) {
    touched.current = true;
    setChoice(next);
    setScan(null);
    lastScan.clear();
  }

  async function allowed(): Promise<boolean> {
    const now = await askAccess();
    setAccess(now);
    if (now === "none") Alert.alert("Permission needed", "Allow photo access so the app can look at your photos on this phone.");
    return now !== "none";
  }

  async function selectMore() {
    setAccess(await selectMorePhotos());
    choose({ ...choice }); // Counts again: the same choice may now hold more photos.
  }

  async function changeKind(next: Choice) {
    if (next.kind === "albums" && !(await allowed())) return;
    choose(next);
  }

  async function runScan() {
    // The first press only asks for access, so the count is on screen before a scan starts.
    if (access === "none") {
      await allowed();
      return;
    }
    stop.current = false;
    touched.current = true;
    setProgress("Starting...");
    try {
      const start = performance.now();
      await askNotifications();
      const job = {
        title: "Scanning photos",
        doneTitle: "Scan finished",
        doneText: (r: ScanResult) => (stop.current ? null : `${r.photos.length} photos scanned. Open the app to sort them.`),
        onProgress: (d: number, t: number) => setProgress(`Looking at photo ${d} of ${t}`),
      };
      const { photos, others, analysis, uris, chosen, unchecked } = await runJob(jobPhone, job, (onProgress) =>
        scanLibrary(choice, onProgress, () => stop.current),
      );
      if (photos.length >= 20) {
        const ms = (performance.now() - start) / photos.length;
        setMsPerPhoto(ms);
        saveScanSpeed(ms);
      }
      const notes = [
        ...(!photos.length && !stop.current ? ["No photos found there."] : []),
        ...(photos.length < chosen && stop.current ? [`Stopped. Only the newest ${photos.length} of ${chosen} photos were scanned.`] : []),
        ...(unchecked ? [`${unchecked} photos could not be checked for blur or duplicates.`] : []),
      ];
      const kept = new Set(await loadKept());
      const plan = buildCleanupPlan(photos, analysis);
      setScan({ photos, others, uris, notes, plan, kept });
      lastScan.save({ choice, photos, uris, notes, plan });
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
    try {
      const gone = new Set(await removePhotos(ids));
      if (!gone.size) {
        Alert.alert("Nothing was removed", "Your photos are all still in your gallery.");
        return;
      }
      const left = withoutPhotos({ ...scan, choice }, gone);
      setChoice(left.choice);
      setScan(left);
      const { photos, uris, notes, plan } = left;
      if (photos.length) lastScan.save({ choice: left.choice, photos, uris, notes, plan });
      else lastScan.clear();
      setRoute({ name: "home" });
      Alert.alert(
        "Moved to the trash",
        `${gone.size} photo${gone.size === 1 ? "" : "s"} moved. Android keeps them for about 30 days, so you can still get them back in your gallery app. The space comes back after that. The rest of your scan is still here.`,
      );
    } catch (e) {
      Alert.alert("Could not remove", e instanceof Error ? e.message : String(e));
    }
  }

  let screen: React.ReactNode;
  if (route.name === "sort" && scan && plan) {
    const { set, isTrip } = route;
    const ids = new Set(set.photoIds);
    screen = (
      <TripScreen
        title={set.title}
        photos={scan.photos.filter((p) => ids.has(p.id))}
        cleanup={plan}
        uris={scan.uris}
        sorter={sorter}
        tz={tz}
        onBack={() => setRoute({ name: "home" })}
        onNotTrip={isTrip ? () => rejectTrip(set) : undefined}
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
        onRemove={canRemove ? removeJunk : undefined}
      />
    );
  } else if (route.name === "phone-ai") {
    screen = (
      <PhoneAiScreen photos={scan?.photos ?? []} cleanup={plan ?? NO_JUNK} uris={scan?.uris ?? {}} onBack={() => setRoute({ name: "home" })} onScan={() => { setRoute({ name: "home" }); runScan(); }} />
    );
  } else if (route.name === "pick") {
    screen = (
      <PickScreen
        picked={choice.kind === "picked" ? choice.ids : []}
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
        choice={choice}
        onChoice={changeKind}
        onPick={async () => {
          if (await allowed()) setRoute({ name: "pick" });
        }}
        found={found}
        msPerPhoto={msPerPhoto}
        access={access}
        onSelectMore={selectMore}
        progress={progress}
        onScan={runScan}
        onStop={() => {
          stop.current = true;
        }}
        notes={scan?.notes ?? []}
        sets={sets}
        plan={plan}
        onOpen={(set, isTrip) => setRoute({ name: "sort", set, isTrip })}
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
