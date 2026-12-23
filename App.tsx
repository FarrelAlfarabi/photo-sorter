import { StatusBar } from "expo-status-bar";
import { useEffect, useMemo, useRef, useState } from "react";
import { Alert, AppState, BackHandler, View } from "react-native";
import { runJob } from "./src/app/job";
import { mayRead } from "./src/app/mayRead";
import { withoutPhotos, type SavedScan } from "./src/app/savedScan";
import { madeCount, type MadeAlbums } from "./src/app/madeAlbums";
import { planInSteps } from "./src/app/planInSteps";
import type { CleanupPlan, CutReason } from "./src/core/cleanup";
import { isReady, lastDays, type Choice, type Day, type Days, type Found } from "./src/core/choice";
import { junkFound, junkOnly, nothingTicked, tickAll } from "./src/core/junk";
import { toggleKept, withoutKept, type Kept } from "./src/core/review";
import { photoSets, type PhotoSet } from "./src/core/days";
import { momentCards, saveMoment, type SavedMoment, type Shot } from "./src/core/moments";
import type { PhotoMeta } from "./src/core/types";
import { askNotifications, jobPhone } from "./src/device/jobPhone";
import { phoneModel } from "./src/device/phoneModel";
import { corrections, lastJunk, lastScan, loadFindMoments, loadKept, loadMade, loadMoments, loadScanSpeed, saveFindMoments, saveKept, saveMade, saveMoments, saveScanSpeed } from "./src/device/storage";
import { askAccess, canRemove, countChosen, daysAway, letOthersRun, libraryShots, photoAccess, photosInTrash, photosStillThere, removePhotos, scanLibrary, selectMorePhotos, type Access, undoMade, type ScanResult } from "./src/device/scan";
import { createPhoneSorter } from "./src/phoneAi/runSort";
import { createSeenStore } from "./src/phoneAi/seen";
import { ChooseScreen } from "./src/ui/ChooseScreen";
import { HomeScreen, WelcomeScreen, type MomentCard } from "./src/ui/HomeScreen";
import { JunkScreen } from "./src/ui/JunkScreen";
import { MomentScreen } from "./src/ui/MomentScreen";
import { MoreScreen } from "./src/ui/MoreScreen";
import { PhoneAiScreen } from "./src/ui/PhoneAiScreen";
import { PickScreen } from "./src/ui/PickScreen";
import { ReviewScreen } from "./src/ui/ReviewScreen";
import type { Work } from "./src/ui/Screen";
import { SortScreen, type Wish } from "./src/ui/SortScreen";
import { TabBar, type Tab } from "./src/ui/TabBar";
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

const ALL: Choice = { kind: "all" };
/** What is saved: everything but the ticks. */
const bare = <S extends SavedScan>({ choice, name, photos, uris, notes, plan }: S): SavedScan => ({ choice, name, photos, uris, notes, plan });

type Route = { name: "home" } | { name: "choose" } | { name: "moment"; moment: MomentCard } | { name: "sort"; set: PhotoSet } | { name: "review"; from?: PhotoSet } | { name: "phone-ai" } | { name: "pick" };

export default function App() {
  // One sorter for the whole app, so a photo is read once however often a trip is sorted.
  const sorter = useMemo(() => (phoneModel ? createPhoneSorter(phoneModel, () => performance.now(), corrections, undefined, createSeenStore(phoneModel)) : null), []);
  const tz = -new Date().getTimezoneOffset();
  const [route, setRoute] = useState<Route>({ name: "home" });
  /** Shown on "home" only. The other screens lie over the tabs. */
  const [tab, setTab] = useState<Tab>("sort");
  const [wish, setWish] = useState<Wish>({ tapped: [], typed: "", byDay: false });
  const [work, setWork] = useState<Work | null>(null);
  /** Lets the sort screen go one step back by itself. */
  const stepBack = useRef<(() => boolean) | null>(null);
  const [scan, setScan] = useState<Scan | null>(null);
  /** Junk of the whole gallery. Only the suggested photos and the ones that stay are in it. Its name says what was found. */
  const [junk, setJunk] = useState<Scan | null>(null);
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

  /** One screen back: from the review to the photos it was opened for, from picking to choosing, otherwise home. */
  const goBack = () => setRoute((now) => (now.name === "review" && now.from ? { name: "sort", set: now.from } : { name: now.name === "pick" ? "choose" : "home" }));

  // Android back button does the same instead of closing the app.
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (route.name === "home" && tab === "sort") return false;
      if (route.name === "home") setTab("sort");
      else if (!stepBack.current?.()) goBack();
      return true;
    });
    return () => sub.remove();
  }, [route, tab]);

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

  /** Opens and compares the photos, with a notification around it. Null when it failed. */
  async function scanAll(choice: Choice, title: string, doneText: (photos: number, junk: number) => string) {
    stop.current = false;
    setWork({ text: "Starting..." });
    try {
      await askNotifications();
      let cutShort = false;
      const job = {
        title,
        doneTitle: "Scan finished",
        doneText: (r: ScanResult & { plan: CleanupPlan }) => (cutShort ? null : doneText(r.photos.length, r.plan.cuts.length)),
      };
      const result = await runJob(jobPhone, job, async (onProgress) => {
        const start = performance.now();
        const found = await scanLibrary(
          choice,
          (d, t) => {
            onProgress(d, t);
            setWork({ text: `Looking at photo ${d} of ${t}`, done: d, total: t });
          },
          () => stop.current,
        );
        if (found.photos.length >= 20) {
          const ms = (performance.now() - start) / found.photos.length;
          setMsPerPhoto(ms);
          saveScanSpeed(ms);
        }
        // Stop ends the reading. What was read is still compared, and a second Stop ends that too.
        cutShort = stop.current;
        stop.current = false;
        const plan = await planInSteps(found.photos, found.analysis, {
          now: () => performance.now(),
          pause: letOthersRun,
          onProgress: (d, t) => setWork({ text: `Comparing photo ${d} of ${t}`, done: d, total: t }),
          stopped: () => stop.current,
        });
        cutShort ||= stop.current;
        return { ...found, plan };
      });
      const { photos, chosen, unchecked } = result;
      const notes = [
        ...(!photos.length && !cutShort ? ["No photos found there."] : []),
        ...(photos.length < chosen && cutShort ? [`Stopped. Only the newest ${photos.length} of ${chosen} photos were scanned.`] : []),
        ...(photos.length === chosen && cutShort ? ["Stopped before all photos were compared, so some duplicates and blurry photos may be missing."] : []),
        ...(unchecked ? [`${unchecked} photos could not be checked for blur or duplicates.`] : []),
      ];
      return { ...result, notes };
    } catch (e) {
      Alert.alert("Could not scan", e instanceof Error ? e.message : String(e));
      return null;
    } finally {
      setWork(null);
    }
  }

  async function runScan(choice: Choice, name?: string) {
    touched.current = true;
    const result = await scanAll(choice, "Scanning photos", (n) => `${n} photos scanned. Open the app to sort them.`);
    if (!result) return;
    const { photos, uris, notes, plan } = result;
    const kept = new Set(await loadKept());
    setScan({ name, photos, uris, notes, plan, kept });
    lastScan.save({ choice, name, photos, uris, notes, plan });
    const { all } = photoSets(photos, tz, name);
    if (all) setRoute((now) => (now.name === "home" || now.name === "moment" || now.name === "choose" ? { name: "sort", set: all } : now));
  }

  async function openJunk() {
    if (!junk) {
      const old = await lastJunk.load(photosStillThere);
      if (old) setJunk({ ...old, kept: nothingTicked(old.plan) });
    }
    setTab("clean");
  }

  async function findJunk() {
    const result = await scanAll(ALL, "Looking for junk", (_, n) => `Found ${n} photo${n === 1 ? "" : "s"} that may be junk. Open the app to look at them.`);
    if (!result?.photos.length) return; // Failed, or stopped at once: the earlier list stays.
    const { photos, uris, notes, plan } = junkOnly(result);
    const next = { choice: ALL, name: junkFound(plan, result.photos.length), photos, uris, notes, plan };
    setJunk({ ...next, kept: nothingTicked(plan) });
    lastJunk.save(next);
  }

  function toggle(id: string) {
    if (!scan) return;
    const kept = toggleKept(scan.kept, id);
    setScan({ ...scan, kept });
    saveKept(kept);
  }

  function tickKind(reason: CutReason, tick: boolean) {
    if (!scan) return;
    const kept = tickAll(scan.plan, scan.kept, reason, tick);
    setScan({ ...scan, kept });
    saveKept(kept);
  }

  function rememberMade(next: MadeAlbums | null) {
    setMade(next);
    saveMade(next);
  }

  /** Moved photos have a new file address, also in what is saved. */
  async function newUris(uris: Record<string, string>) {
    if (scan) {
      const next = { ...scan, uris: { ...scan.uris, ...uris } };
      setScan(next);
      lastScan.save(bare({ ...next, choice }));
    }
    const old = junk ?? (await lastJunk.load(photosStillThere));
    if (!old) return;
    const next = { ...old, uris: { ...old.uris, ...Object.fromEntries(Object.entries(uris).filter(([id]) => id in old.uris)) } };
    if (junk) setJunk((now) => now && { ...now, uris: next.uris });
    lastJunk.save(bare({ ...next, choice: ALL }));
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

  /** From the last scan, or from the junk of the whole gallery. Gone photos then leave both. */
  async function removeJunk(from: Scan, inGallery: boolean) {
    try {
      // Photos may have been deleted in the gallery since the scan. A duplicate stays when the photo to keep is gone.
      const there = await photosStillThere(from.photos);
      const missing = new Set(from.photos.flatMap((p) => (there.has(p.id) ? [] : [p.id])));
      const now = withoutPhotos({ ...from, choice: ALL }, missing);
      const ids = new Set(withoutKept(now.plan, now.kept).cuts.map((c) => c.id));
      const gone = new Set(await removePhotos(now.photos.filter((p) => ids.has(p.id))));
      if (!gone.size) {
        Alert.alert("Nothing was removed", "Your photos are all still in your gallery.");
        return;
      }
      const away = new Set([...missing, ...gone]);
      if (scan) {
        const left = withoutPhotos({ ...scan, choice }, away);
        setChoice(left.choice);
        setScan(left);
        if (left.photos.length) lastScan.save(bare(left));
        else lastScan.clear();
      }
      if (junk) {
        const left = withoutPhotos({ ...junk, choice: ALL }, away);
        setJunk(left);
        lastJunk.save(bare(left));
      }
      if (!inGallery) goBack();
      Alert.alert(
        "Moved to the trash",
        `${gone.size < ids.size ? `Android moved only ${gone.size} of ${ids.size} photos. The others are still in your gallery. ` : ""}${await photosInTrash([...gone])} photo${gone.size === 1 ? " is" : "s are"} in Android's trash now. They stay there for about 30 days. Look for the trash in your gallery app or in the Files app. If your gallery still shows them, close it and open it again. The space comes back after that. The rest of your scan is still here.`,
      );
    } catch (e) {
      Alert.alert("Could not remove", e instanceof Error ? e.message : String(e));
    }
  }

  const home = () => setRoute({ name: "home" });
  const onStop = () => {
    stop.current = true;
  };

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
        wish={wish}
        onWish={setWish}
        back={stepBack}
        onBack={home}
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
        work={work}
        onStart={startMoment}
        onStop={onStop}
        onHide={() => {
          sayAbout(saveMoment(saidAbout, { from: moment.from, to: moment.to, hidden: true }));
          home();
        }}
        onBack={home}
      />
    );
  } else if (route.name === "choose") {
    screen = (
      <ChooseScreen
        choice={choice}
        onChoice={changeKind}
        onPick={async () => {
          if (await allowed()) setRoute({ name: "pick" });
        }}
        found={found}
        msPerPhoto={msPerPhoto}
        work={work}
        someOnly={access === "some"}
        onSelectMore={selectMore}
        onScan={() => runScan(choice)}
        onStop={onStop}
        onBack={home}
      />
    );
  } else if (route.name === "pick") {
    screen = (
      <PickScreen
        picked={choice.kind === "picked" ? choice.ids : []}
        onBack={goBack}
        onDone={(ids) => {
          choose({ kind: "picked", ids });
          goBack();
        }}
      />
    );
  } else if (route.name === "review" && scan) {
    screen = (
      <ReviewScreen
        plan={scan.plan}
        kept={scan.kept}
        uris={scan.uris}
        onToggle={toggle}
        onTickAll={tickKind}
        onBack={goBack}
        onRemove={canRemove ? () => removeJunk(scan, false) : undefined}
      />
    );
  } else if (route.name === "phone-ai") {
    screen = (
      <PhoneAiScreen photos={scan?.photos ?? []} cleanup={plan ?? NO_JUNK} uris={scan?.uris ?? {}} onBack={home} onScan={async () => { setTab("sort"); setRoute({ name: "choose" }); if (await allowed()) runScan(choice); }} />
    );
  } else if (access === "none") {
    screen = <WelcomeScreen onAllow={allowed} />;
  } else if (tab === "clean" && junk && work === null) {
    screen = (
      <ReviewScreen
        plan={junk.plan}
        kept={junk.kept}
        uris={junk.uris}
        onToggle={(id) => setJunk({ ...junk, kept: toggleKept(junk.kept, id) })}
        onTickAll={(reason, tick) => setJunk({ ...junk, kept: tickAll(junk.plan, junk.kept, reason, tick) })}
        onRemove={canRemove ? () => removeJunk(junk, true) : undefined}
        gallery={{ found: junk.name ?? "", notes: junk.notes, onScanAgain: findJunk }}
      />
    );
  } else if (tab === "clean") {
    screen = <JunkScreen msPerPhoto={msPerPhoto} work={work} someOnly={access === "some"} onScan={findJunk} onStop={onStop} />;
  } else if (tab === "more") {
    screen = (
      <MoreScreen
        busy={work !== null}
        made={made}
        onUndoAlbums={undoAlbums}
        findMoments={findMoments}
        onFindMoments={askMoments}
        hiddenMoments={saidAbout.filter((m) => m.hidden).length}
        onShowHidden={() => sayAbout(saidAbout.filter((m) => !m.hidden))}
        learned={learned}
        onForget={forget}
        someOnly={access === "some"}
        onSelectMore={selectMore}
        onSpeedTest={() => setRoute({ name: "phone-ai" })}
      />
    );
  } else {
    screen = (
      <HomeScreen
        sets={sets}
        uris={scan?.uris ?? {}}
        junk={new Set(plan?.cuts.map((c) => c.id))}
        notes={scan?.notes ?? []}
        work={work}
        onStop={onStop}
        onOpen={(set) => setRoute({ name: "sort", set })}
        findMoments={findMoments}
        onFindMoments={() => askMoments(true)}
        moments={moments}
        onMoment={(moment) => setRoute({ name: "moment", moment })}
        onChoose={() => {
          setChose(true); // Opening it is a tap that asks for the count.
          setRoute({ name: "choose" });
        }}
      />
    );
  }
  const tabs = route.name === "home" && access !== "none";

  return (
    <View style={s.root}>
      <StatusBar style="dark" />
      <View style={{ flex: 1 }}>{screen}</View>
      {tabs && <TabBar tab={tab} onTab={(next) => (next === "clean" ? openJunk() : setTab(next))} />}
    </View>
  );
}
