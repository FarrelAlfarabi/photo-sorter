import { useEffect, useMemo, useState, type RefObject } from "react";
import { Alert, Image, Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View } from "react-native";
import { runJob } from "../app/job";
import type { MadeAlbums } from "../app/madeAlbums";
import { leftOutText, sortTrip, type SortTripResult } from "../app/sortTrip";
import { albumPlan, albumsText, createLabel, goLabel } from "../core/albums";
import type { CleanupPlan } from "../core/cleanup";
import { movePhotos, NOT_SURE, type Group } from "../core/groups";
import type { PhotoMeta } from "../core/types";
import { movesFor, whereIs, wholeSet } from "../core/viewer";
import { askNotifications, jobPhone } from "../device/jobPhone";
import { createAlbums, openGallery, type CreatedAlbums } from "../device/scan";
import { READY_GROUPS } from "../phoneAi/describe";
import { parseGroups, requestOf } from "../phoneAi/match";
import type { PhoneSorter } from "../phoneAi/runSort";
import { Button, Link } from "./Button";
import { Tick } from "./ChooseScreen";
import { Icon } from "./Icon";
import { PhotoViewer } from "./PhotoViewer";
import { Row, Screen, Sheet, Working, type Work } from "./Screen";
import { colors, s, SIDE } from "./theme";

const GAP = 12;
const HOW = [
  { how: "copy", icon: "copy", title: "Copy", text: "The originals stay where they are. Copies use extra space." },
  { how: "move", icon: "move", title: "Move", text: "The originals leave their old folder. No extra space. Undo puts them back." },
] as const;

/** The groups the user asks for. */
export interface Wish {
  tapped: string[];
  typed: string;
  byDay: boolean;
}

interface Props {
  /** Kept outside, so it is still there after a look at the junk, and for the next moment. */
  wish: Wish;
  onWish(wish: Wish): void;
  title: string;
  photos: PhotoMeta[];
  cleanup: CleanupPlan;
  uris: Record<string, string>;
  sorter: PhoneSorter | null;
  tz: number;
  onBack(): void;
  /** The albums made last, also from another screen. */
  onMade(made: MadeAlbums): void;
  /** Gives back what could not be undone, null when all is undone. */
  onUndo(made: MadeAlbums): Promise<MadeAlbums | null>;
  /** Moved photos have a new file address. */
  onUris(uris: Record<string, string>): void;
  /** What the scan did not do, in plain words. */
  notes: string[];
  onReview(): void;
  /** Android's back button asks here first. True when this screen went a step back itself. */
  back: RefObject<(() => boolean) | null>;
}

/** Two steps: choose the groups, then look at the result and make albums of it. */
export function SortScreen(p: Props) {
  const { width } = useWindowDimensions();
  const cell = (width - 2 * SIDE - GAP) / 2;
  const junk = new Set(p.cleanup.cuts.map((c) => c.id));
  const good = p.photos.filter((x) => !junk.has(x.id));
  const left = p.photos.length - good.length;
  const [step, setStep] = useState<"groups" | "result">("groups");
  const { tapped, typed, byDay } = p.wish;
  const setWish = (change: Partial<Wish>) => p.onWish({ ...p.wish, byDay: false, ...change });
  const request = byDay ? "by day" : requestOf(tapped, typed);
  const [work, setWork] = useState<Work | null>(null);
  const [result, setResult] = useState<SortTripResult | null>(null);
  const [made, setMade] = useState<MadeAlbums | null>(null);
  /** What happened when the albums were made. */
  const [said, setSaid] = useState("");
  /** The request that gave the result on screen. The groups may have changed since. */
  const [sortedBy, setSortedBy] = useState("");
  /** What the user is looking at in full. `name` null is every photo on this screen. */
  const [open, setOpen] = useState<{ name: string | null } | null>(null);
  /** Groups the user does not want as an album. */
  const [skipped, setSkipped] = useState<ReadonlySet<string>>(new Set());
  /** The panel that asks: copy or move. */
  const [asking, setAsking] = useState(false);
  const [how, setHow] = useState<"copy" | "move">("copy");

  function goBack(): boolean {
    if (step === "groups" || work) return false;
    setStep("groups");
    return true;
  }
  useEffect(() => {
    p.back.current = goBack;
    return () => {
      p.back.current = null;
    };
  });
  const back = () => goBack() || p.onBack();

  // Day groups come from the clock, so there is nothing to correct. Albums that exist would not follow a move.
  const canMove = result?.source === "phone-ai" && !made;
  const order = result?.source === "phone-ai" ? parseGroups(sortedBy).map((g) => g.name) : [];
  const groupOf = (id: string) => result?.groups.find((g) => g.photoIds.includes(id))?.name;
  const everyPhoto = useMemo(() => wholeSet(p.photos), [p.photos]);

  const isMade = (name: string) => albumPlan(p.title, [{ name, photoIds: ["any"] }]).some((a) => made?.names.includes(a.name));
  const albums = (result?.groups ?? []).filter((g) => g.name !== NOT_SURE && !isMade(g.name));
  const plan = albumPlan(p.title, albums, { skip: [...skipped] });

  async function run() {
    if (!request || work) return;
    setResult(null);
    setMade(null);
    setSkipped(new Set());
    setWork({ text: "Getting ready..." });
    try {
      await askNotifications();
      const job = {
        title: "Sorting photos",
        doneTitle: "Photos sorted",
        doneText: () => `${p.title} is ready. Open the app to see the groups.`,
        onProgress: (d: number, t: number) => setWork({ text: `Reading photo ${d} of ${t}`, done: d, total: t }),
      };
      const out = await runJob(jobPhone, job, (onProgress) =>
        sortTrip({ request, photos: p.photos, cleanup: p.cleanup, uris: p.uris, sorter: p.sorter, tzOffsetMinutes: p.tz, onProgress }),
      );
      setResult(out);
      setSortedBy(request);
      setStep("result");
    } catch (e) {
      Alert.alert("Could not sort", e instanceof Error ? e.message : String(e));
    } finally {
      setWork(null);
    }
  }

  async function move(ids: string[], to: string) {
    if (!result) return;
    const photos = ids.flatMap((id) => (groupOf(id) && groupOf(id) !== to ? [{ id, from: groupOf(id)! }] : []));
    if (!photos.length) return;
    setResult({ ...result, groups: movePhotos(result.groups, photos.map((x) => x.id), to, order) });
    await p.sorter?.move(sortedBy, photos, to);
  }

  function toggleAlbum(name: string) {
    const next = new Set(skipped);
    if (!next.delete(name)) next.add(name);
    setSkipped(next);
  }

  async function makeAlbums() {
    const verb = how === "move" ? "Moving" : "Copying";
    setAsking(false);
    try {
      setWork({ text: "Creating albums..." });
      const job = {
        title: "Creating albums",
        doneTitle: "Albums created",
        doneText: (now: CreatedAlbums | null) => (now?.there ? `${now.there} photo${now.there === 1 ? " is" : "s are"} in new albums.` : null),
        onProgress: (d: number, t: number) => setWork({ text: `${verb} photo ${d} of ${t}`, done: d, total: t }),
      };
      const now = await runJob(jobPhone, job, (onProgress) => createAlbums(plan, how, onProgress, made ?? undefined));
      if (!now) return Alert.alert("Nothing was moved", "Your photos are all still where they were.");
      if (Object.keys(now.uris).length) p.onUris(now.uris);
      if (!now.there) throw new Error(`No photo could be ${how === "move" ? "moved" : "copied"}. Check that the phone has free space.`);
      const more = now.made.names.length - (made?.names.length ?? 0);
      setMade(now.made);
      p.onMade(now.made);
      setSaid(albumsText(plan, more, now.there, now));
    } catch (e) {
      Alert.alert("Could not create albums", e instanceof Error ? e.message : String(e));
    } finally {
      setWork(null);
    }
  }

  async function undo() {
    if (!made) return;
    const left = await p.onUndo(made);
    if (left !== made) setSaid("");
    setMade(left);
  }

  if (step === "groups" || !result) {
    return (
      <Screen
        title={p.title}
        onBack={back}
        foot={work ? <Working work={work} /> : <Button label={`Sort ${good.length} photo${good.length === 1 ? "" : "s"}`} onPress={run} disabled={!request || !good.length} />}
      >
        {p.notes.map((note) => (
          <Text key={note} style={s.small}>{note}</Text>
        ))}
        <View style={[{ gap: 16 }, work && s.buttonDisabled]} pointerEvents={work ? "none" : "auto"}>
          <Text style={s.title}>Which albums do you want?</Text>
          <View style={s.wrap}>
            {READY_GROUPS.map((g) => (
              <Chip
                key={g}
                label={g}
                on={!byDay && tapped.includes(g)}
                onPress={() => setWish({ tapped: tapped.includes(g) ? tapped.filter((x) => x !== g) : [...tapped, g] })}
              />
            ))}
          </View>
          <View style={{ gap: 8 }}>
            <Text style={s.h3}>Your own words</Text>
            <TextInput
              style={s.input}
              value={typed}
              onChangeText={(text) => setWish({ typed: text })}
              placeholder="e.g. sushi, my bike, kucing"
              accessibilityLabel="Your own words"
              maxLength={300}
              returnKeyType="done"
            />
            <Text style={s.small}>English or Indonesian, with commas between them.</Text>
          </View>
          <View style={{ gap: 8 }}>
            <Text style={s.h3}>Or without the AI</Text>
            <View style={s.wrap}>
              <Chip label="One album per day" on={byDay} onPress={() => setWish({ byDay: !byDay })} />
            </View>
          </View>
          {left > 0 && <Row icon="trash" title={`${left} look like junk`} text="Left out of the albums. Tap to check them." onPress={p.onReview} />}
        </View>
      </Screen>
    );
  }

  const show = (g: Group) => {
    const done = isMade(g.name);
    const on = !skipped.has(g.name);
    return (
      <View key={g.name} style={{ width: cell }}>
        <Pressable onPress={() => setOpen({ name: g.name })} accessibilityRole="button" accessibilityLabel={`Open ${g.name}, ${g.photoIds.length} photos`} style={({ pressed }) => pressed && { opacity: 0.6 }}>
          <Image source={{ uri: p.uris[g.photoIds[0]] }} resizeMethod="resize" style={[s.photo, { width: cell, height: cell }, !on && !done && { opacity: 0.4 }]} />
          <Text style={[s.h3, { marginTop: 8 }]} numberOfLines={1}>{g.name}</Text>
          <Text style={s.small}>{done ? `${g.photoIds.length}, in your gallery` : g.photoIds.length}</Text>
        </Pressable>
        {!done && (
          <Pressable onPress={() => toggleAlbum(g.name)} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={`Create album ${g.name}`} style={styles.tick}>
            <Tick on={on} />
          </Pressable>
        )}
      </View>
    );
  };
  const unsure = result.groups.find((g) => g.name === NOT_SURE && g.photoIds.length > 0);

  return (
    <>
      <Screen
        // Starts at the top again when albums were made, because the news is there.
        key={made ? `made ${said}` : "result"}
        title={p.title}
        onBack={back}
        right={albums.length > 1 && !work ? <Link label={plan.length ? "Untick all" : "Tick all"} onPress={() => setSkipped(new Set(plan.length ? albums.map((g) => g.name) : []))} /> : undefined}
        foot={
          work ? (
            <Working work={work} />
          ) : albums.length ? (
            <Button label={createLabel(plan, made !== null)} onPress={() => setAsking(true)} disabled={!plan.length} />
          ) : undefined
        }
      >
        {made && (
          <View style={styles.made}>
            <View style={s.row}>
              <Icon name="check" color={colors.brand} />
              <Text style={[s.h3, { flex: 1 }]}>Your albums are ready</Text>
            </View>
            {said !== "" && <Text style={s.small}>{said}</Text>}
            <Button label="Open my gallery" kind={albums.length ? "ghost" : "main"} onPress={() => openGallery().catch(() => Alert.alert("No gallery app found", "Open your gallery app from the phone's home screen."))} />
            <View style={{ alignItems: "center" }}>
              <Link label="Undo" says="Undo albums" onPress={undo} />
            </View>
          </View>
        )}
        {!made && <Text style={s.body}>{albums.length ? "Nothing in your gallery has changed yet. Tap an album to look inside." : "No photo fits these groups. Go back and try other ones."}</Text>}
        <View style={styles.grid}>{result.groups.filter((g) => g.name !== NOT_SURE && g.photoIds.length > 0).map(show)}</View>
        <View>
          {unsure && <Row uri={p.uris[unsure.photoIds[0]]} title={`Not sure (${unsure.photoIds.length})`} text="These stay where they are. Open to place them yourself." onPress={() => setOpen({ name: NOT_SURE })} />}
          <Row uri={p.uris[everyPhoto[0]]} title={`All photos (${everyPhoto.length})`} text="See where each one went" onPress={() => setOpen({ name: null })} />
        </View>
        {leftOutText(result.leftOut) !== "" && <Text style={s.small}>{leftOutText(result.leftOut)}</Text>}
        {result.unread > 0 && <Text style={s.small}>{`${result.unread} could not be opened and went to Not sure.`}</Text>}
      </Screen>
      {asking && (
        <Sheet title={createLabel(plan, made !== null)} onClose={() => setAsking(false)}>
          <View accessibilityRole="radiogroup" style={{ gap: 8 }}>
            {HOW.map((x) => (
              <Pressable key={x.how} onPress={() => setHow(x.how)} accessibilityRole="radio" accessibilityState={{ checked: how === x.how }} style={[styles.how, how === x.how && { borderColor: colors.brand, backgroundColor: colors.brandSoft }]}>
                <Icon name={x.icon} color={how === x.how ? colors.brand : colors.muted} />
                <View style={{ flex: 1 }}>
                  <Text style={s.h3}>{x.title}</Text>
                  <Text style={s.small}>{x.text}</Text>
                </View>
              </Pressable>
            ))}
          </View>
          {how === "move" && <Text style={s.small}>Try it with a few photos first. Google Photos may not back up new folders by itself, so let your backup finish before you move. Undo works until you make other albums.</Text>}
          <Button label={goLabel(plan, how)} onPress={makeAlbums} />
        </Sheet>
      )}
      {open && (
        <PhotoViewer
          title={open.name ?? "All photos"}
          ids={open.name === null ? everyPhoto : (result.groups.find((g) => g.name === open.name)?.photoIds ?? [])}
          uris={p.uris}
          startAt={null}
          note={(id) => whereIs(id, result.groups, p.cleanup.cuts)}
          actionsTitle="Move to"
          actionsFor={(ids) => (canMove ? movesFor(ids, result.groups, order).map((to) => ({ label: to, run: () => move(ids, to) })) : [])}
          canSelect={canMove}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  );
}

function Chip({ label, on, onPress }: { label: string; on: boolean; onPress(): void }) {
  return (
    <Pressable style={[s.chip, on && s.chipOn]} onPress={onPress} accessibilityRole="checkbox" accessibilityState={{ checked: on }}>
      <Text style={on ? s.chipOnText : s.chipText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", columnGap: GAP, rowGap: 20 },
  /** Bigger than it looks, so it is easy to hit. */
  tick: { position: "absolute", top: 0, right: 0, width: 52, height: 52, alignItems: "center", justifyContent: "center" },
  made: { backgroundColor: colors.soft, borderRadius: 16, padding: 16, gap: 8 },
  how: { flexDirection: "row", gap: 16, padding: 16, borderRadius: 16, borderWidth: 2, borderColor: colors.line },
});
