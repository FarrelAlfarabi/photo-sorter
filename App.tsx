import { StatusBar } from "expo-status-bar";
import { useEffect, useMemo, useRef, useState } from "react";
import { Alert, AppState, BackHandler, View } from "react-native";
import { runJob } from "./src/app/job";
import { mayRead } from "./src/app/mayRead";
import { withoutPhotos } from "./src/app/savedScan";
import { madeCount, type MadeAlbums } from "./src/app/madeAlbums";
import { buildCleanupPlan, type CleanupPlan } from "./src/core/cleanup";
import { isReady, lastDays, type Choice, type Day, type Days, type Found } from "./src/core/choice";
import { toggleKept, withoutKept, type Kept } from "./src/core/review";
import { photoSets, type PhotoSet } from "./src/core/days";
import { momentCards, saveMoment, type SavedMoment, type Shot } from "./src/core/moments";
import type { PhotoMeta } from "./src/core/types";
import { askNotifications, jobPhone } from "./src/device/jobPhone";
import { phoneModel } from "./src/device/phoneModel";
import { corrections, lastScan, loadFindMoments, loadKept, loadMade, loadMoments, loadScanSpeed, saveFindMoments, saveKept, saveMade, saveMoments, saveScanSpeed } from "./src/device/storage";
import { askAccess, canRemove, countChosen, daysAway, libraryShots, photoAccess, photosInTrash, photosStillThere, removePhotos, scanLibrary, selectMorePhotos, type Access, undoMade, type ScanResult } from "./src/device/scan";
import { createPhoneSorter } from "./src/phoneAi/runSort";
import { createSeenStore } from "./src/phoneAi/seen";
import { HomeScreen } from "./src/ui/HomeScreen";
import { MomentScreen } from "./src/ui/MomentScreen";
import type { MomentCard } from "./src/ui/MomentsCard";
import { PhoneAiScreen } from "./src/ui/PhoneAiScreen";
import { PickScreen } from "./src/ui/PickScreen";
import { ReviewScreen } from "./src/ui/ReviewScreen";
import { SortScreen } from "./src/ui/SortScreen";
import { s } from "./src/ui/theme";

const NO_JUNK: CleanupPlan = { mode: "suggest-only", cuts: [], bursts: [] };

interface Scan {
  photos: PhotoMeta[];
  /** What the user called these photos. */
  name?: string;
  uris: Record<string, string>;
  notes: string[];
  /** All suggestions, also the ones the user unticked. */
  plan: CleanupPlan;
  kept: Kept;
}

type Route = { name: "home" } | { name: "moment"; moment: MomentCard } | { name: "sort"; set: PhotoSet } | { name: "review"; from?: PhotoSet } | { name: "phone-ai" } | { name: "pick" };

export default function App() {
  // One sorter for the whole app, so a photo is read once however often a trip is sorted.
  const sorter = useMemo(() => (phoneModel ? createPhoneSorter(phoneModel, () => performance.now(), corrections, undefined, createSeenStore(phoneModel)) : null), []);
  const tz = -new Date().getTimezoneOffset();
  const [route, setRoute] = useState<Route>({ name: "home" });
  const [progress, setProgress] = useState<string | null>(null);
  const [scan, setScan] = useState<Scan | null>(null);
  const [choice, setChoice] = useState<Choice>(() => ({ kind: "dates", ...lastDays(30, Date.now()) }));
  const [access, setAccess] = useState<Access>("none");
  const [found, setFound] = useState<Found | null>(null);
  const [msPerPhoto, setMsPerPhoto] = useState(0);
  /** The user asked for moments. Without this the app does not read the dates of all photos. */
  const [findMoments, setFindMoments] = useState(false);
  const [chose, setChose] = useState(false);
  /** The dates of all photos on the phone. Null until they are read. */
  const [shots, setShots] = useState<Shot[] | null>(null);
  const [away, setAway] = useState<ReadonlyMap<Day, boolean>>(new Map());
  const [saidAbout, setSaidAbout] = useState<SavedMoment[]>([]);
  const [made, setMade] = useState<MadeAlbums | null>(null);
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

  /** One screen back: from the review to the photos it was opened for, otherwise home. */
  const goBack = () => setRoute((now) => (now.name === "review" && now.from ? { name: "sort", set: now.from } : { name: "home" }));

  // Android back button does the same instead of closing the app.
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (route.name === "home") return false;
      goBack();
      return true;
    });
    return () => sub.remove();
  }, [route]);

  useEffect(() => {
    photoAccess().then((now) => {
      setAccess(now);
      if (now !== "none") restore();
    });
    loadMade().then(setMade);
    loadScanSpeed().then(setMsPerPhoto);
    loadMoments().then(setSaidAbout);
    loadFindMoments().then(setFindMoments);
  }, []);

  const may = mayRead({ access: access !== "none", findMoments, chose, hasScan: scan !== null });

  // The photo list may have changed while the user was in another app.
  useEffect(() => {
    if (!may.allDates) return;
    let old = false;
    let first = true;
    const read = async () => {
      const now = await libraryShots().catch(() => []);
      if (old) return;
      setShots(now);
      // Places take longer, so the cards are shown first. Once is enough: the usual area does not move.
      if (!first) return;
      first = false;
      const known = await daysAway(now).catch(() => new Map<Day, boolean>());
      if (!old) setAway(known);
    };
    read();
    const sub = AppState.addEventListener("change", (state) => state === "active" && read());
    return () => {
      old = true;
      sub.remove();
    };
  }, [may.allDates]);
  const moments = useMemo(() => shots && momentCards(shots, away, saidAbout), [shots, away, saidAbout]);

  // Count again when the choice changes.
  useEffect(() => {
    let old = false;
    setFound(null);
    if (may.count && isReady(choice)) countChosen(choice).then((f) => !old && setFound(f), () => {});
    return () => {
      old = true;
    };
  }, [choice, may.count]);

  const sets = useMemo(() => scan && photoSets(scan.photos, tz, scan.name), [scan?.photos, scan?.name, tz]);
  const plan = useMemo(() => scan && withoutKept(scan.plan, scan.kept), [scan]);

  function sayAbout(next: SavedMoment[]) {
    setSaidAbout(next);
    saveMoments(next);
  }

  function askMoments(on: boolean) {
    setFindMoments(on);
    saveFindMoments(on);
    if (!on) setShots(null);
  }

  function startMoment({ from, to }: Days, name: string) {
    sayAbout(saveMoment(saidAbout, { from, to, ...(name && { name }) }));
    const next: Choice = { kind: "dates", from, to };
    choose(next);
    runScan(next, name);
  }

  /** Brings back the last scan, for when Android closed the app in the background. */
  async function restore() {
    const old = await lastScan.load(photosStillThere);
    if (!old || touched.current) return;
    const kept = new Set(await loadKept());
    if (touched.current) return;
    setChoice(old.choice);
    setScan({ ...old, kept });
  }

  /** An old scan may hold photos that are not in the new choice, so it goes. */
  function choose(next: Choice) {
    touched.current = true;
    setChose(true);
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

  async function runScan(choice: Choice, name?: string) {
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
      const { photos, analysis, uris, chosen, unchecked } = await runJob(jobPhone, job, (onProgress) =>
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
      setScan({ name, photos, uris, notes, plan, kept });
      lastScan.save({ choice, name, photos, uris, notes, plan });
      const { all } = photoSets(photos, tz, name);
      if (all) setRoute((now) => (now.name === "home" || now.name === "moment" ? { name: "sort", set: all } : now));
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

  function rememberMade(next: MadeAlbums | null) {
    setMade(next);
    saveMade(next);
  }

  /** Moved photos have a new file address, also in the saved scan. */
  function newUris(uris: Record<string, string>) {
    if (!scan) return;
    const next = { ...scan, uris: { ...scan.uris, ...uris } };
    setScan(next);
    const { name, photos, notes, plan } = next;
    lastScan.save({ choice, name, photos, uris: next.uris, notes, plan });
  }

  /** Puts moved photos back and moves the copies to the trash. Gives back what is not undone, null when all is. */
  function undoAlbums(albums: MadeAlbums): Promise<MadeAlbums | null> {
    const moved = albums.moved?.length ?? 0;
    const what = [
      ...(moved ? [`${moved} moved photo${moved === 1 ? " goes" : "s go"} back to the old folder. Android asks you to allow it.`] : []),
      ...(albums.copies.length ? ["The copies go to the trash. Your original photos stay."] : []),
      "Anything you added to the albums stays.",
    ];
    return new Promise((done) =>
      Alert.alert("Undo these albums?", what.join(" "), [
        { text: "Keep albums", style: "cancel", onPress: () => done(albums) },
        {
          text: "Undo",
          onPress: async () => {
            const { left, uris } = await undoMade(albums).catch(() => ({ left: albums, uris: {} }));
            if (Object.keys(uris).length) newUris(uris);
            rememberMade(left);
            if (left) Alert.alert("Not everything was undone", `${madeCount(left)} photo${madeCount(left) === 1 ? " is" : "s are"} still in the new albums. You can try Undo again.`);
            done(left);
          },
        },
      ], { cancelable: false }),
    );
  }

  async function removeJunk() {
    if (!scan) return;
    try {
      // Photos may have been deleted in the gallery since the scan. A duplicate stays when the photo to keep is gone.
      const there = await photosStillThere(scan.photos);
      const now = withoutPhotos({ ...scan, choice }, new Set(scan.photos.flatMap((p) => (there.has(p.id) ? [] : [p.id]))));
      const ids = new Set(withoutKept(now.plan, now.kept).cuts.map((c) => c.id));
      const gone = new Set(await removePhotos(now.photos.filter((p) => ids.has(p.id))));
      if (!gone.size) {
        Alert.alert("Nothing was removed", "Your photos are all still in your gallery.");
        return;
      }
      const left = withoutPhotos(now, gone);
      setChoice(left.choice);
      setScan(left);
      const { name, photos, uris, notes, plan } = left;
      if (photos.length) lastScan.save({ choice: left.choice, name, photos, uris, notes, plan });
      else lastScan.clear();
      goBack();
      Alert.alert(
        "Moved to the trash",
        `${gone.size < ids.size ? `Android moved only ${gone.size} of ${ids.size} photos. The others are still in your gallery. ` : ""}${await photosInTrash([...gone])} photo${gone.size === 1 ? " is" : "s are"} in Android's trash now. They stay there for about 30 days. Look for the trash in your gallery app or in the Files app. If your gallery still shows them, close it and open it again. The space comes back after that. The rest of your scan is still here.`,
      );
    } catch (e) {
      Alert.alert("Could not remove", e instanceof Error ? e.message : String(e));
    }
  }

  let screen: React.ReactNode;
  if (route.name === "sort" && scan && plan) {
    const { set } = route;
    const ids = new Set(set.photoIds);
    screen = (
      <SortScreen
        title={set.title}
        photos={scan.photos.filter((p) => ids.has(p.id))}
        cleanup={plan}
        uris={scan.uris}
        sorter={sorter}
        tz={tz}
        onBack={() => setRoute({ name: "home" })}
        onMade={rememberMade}
        onUndo={undoAlbums}
        onUris={newUris}
        notes={scan.notes}
        onReview={() => setRoute({ name: "review", from: set })}
      />
    );
  } else if (route.name === "moment" && shots) {
    const { moment } = route;
    screen = (
      <MomentScreen
        moment={moment}
        shots={shots}
        msPerPhoto={msPerPhoto}
        progress={progress}
        onStart={startMoment}
        onStop={() => {
          stop.current = true;
        }}
        onHide={() => {
          sayAbout(saveMoment(saidAbout, { from: moment.from, to: moment.to, hidden: true }));
          setRoute({ name: "home" });
        }}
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
        onBack={goBack}
        onRemove={canRemove ? removeJunk : undefined}
      />
    );
  } else if (route.name === "phone-ai") {
    screen = (
      <PhoneAiScreen photos={scan?.photos ?? []} cleanup={plan ?? NO_JUNK} uris={scan?.uris ?? {}} onBack={() => setRoute({ name: "home" })} onScan={async () => { setRoute({ name: "home" }); if (await allowed()) runScan(choice); }} />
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
        moments={moments}
        hiddenMoments={saidAbout.filter((m) => m.hidden).length}
        onMoment={(moment) => setRoute({ name: "moment", moment })}
        onShowHidden={() => sayAbout(saidAbout.filter((m) => !m.hidden))}
        onAllow={allowed}
        findMoments={findMoments}
        onFindMoments={askMoments}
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
        onScan={() => runScan(choice)}
        onStop={() => {
          stop.current = true;
        }}
        notes={scan?.notes ?? []}
        sets={sets}
        plan={plan}
        onOpen={(set) => setRoute({ name: "sort", set })}
        onReviewJunk={() => setRoute({ name: "review" })}
        made={made}
        onUndoAlbums={undoAlbums}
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
