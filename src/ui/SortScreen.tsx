import { useMemo, useState } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { runJob } from "../app/job";
import { leftOutText, sortTrip, type SortTripResult } from "../app/sortTrip";
import { albumPlan, albumsText, createLabel, shortList } from "../core/albums";
import type { CleanupPlan } from "../core/cleanup";
import { movePhotos, NOT_SURE } from "../core/groups";
import type { PhotoMeta } from "../core/types";
import { movesFor, whereIs, wholeSet } from "../core/viewer";
import { askNotifications, jobPhone } from "../device/jobPhone";
import type { MadeAlbums } from "../app/madeAlbums";
import { createAlbums, openGallery, type CreatedAlbums } from "../device/scan";
import { parseGroups } from "../phoneAi/match";
import type { PhoneSorter } from "../phoneAi/runSort";
import { Button } from "./Button";
import { GroupButtons } from "./GroupButtons";
import { GroupCard } from "./GroupCard";
import { PhotoStrip } from "./PhotoStrip";
import { PhotoViewer } from "./PhotoViewer";
import { s } from "./theme";

interface Props {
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
}

export function SortScreen(p: Props) {
  const junk = new Set(p.cleanup.cuts.map((c) => c.id));
  const good = p.photos.filter((x) => !junk.has(x.id));
  const left = p.photos.length - good.length;
  const [request, setRequest] = useState("");
  const [working, setWorking] = useState<string | null>(null);
  const [result, setResult] = useState<SortTripResult | null>(null);
  const [made, setMade] = useState<MadeAlbums | null>(null);
  /** The request that gave the result on screen. The text box may have changed since. */
  const [sortedBy, setSortedBy] = useState("");
  /** What the user is looking at in full. `name` null is every photo on this screen. */
  const [open, setOpen] = useState<{ name: string | null; at: number | null } | null>(null);

  /** Groups the user does not want as an album. */
  const [skipped, setSkipped] = useState<ReadonlySet<string>>(new Set());
  const [how, setHow] = useState<"copy" | "move">("copy");

  // Day groups come from the clock, so there is nothing to correct. Albums that exist would not follow a move.
  const canMove = result?.source === "phone-ai" && !made;
  const order = result?.source === "phone-ai" ? parseGroups(sortedBy).map((g) => g.name) : [];
  const groupOf = (id: string) => result?.groups.find((g) => g.photoIds.includes(id))?.name;
  const everyPhoto = useMemo(() => wholeSet(p.photos), [p.photos]);

  const isMade = (name: string) => albumPlan(p.title, [{ name, photoIds: ["any"] }]).some((a) => made?.names.includes(a.name));
  const albums = (result?.groups ?? []).filter((g) => g.name !== NOT_SURE && !isMade(g.name));
  const plan = albumPlan(p.title, albums, { skip: [...skipped] });

  async function run() {
    if (!request.trim() || working !== null) return;
    setResult(null);
    setMade(null);
    setSkipped(new Set());
    setWorking("Getting ready...");
    try {
      await askNotifications();
      const job = {
        title: "Sorting photos",
        doneTitle: "Photos sorted",
        doneText: () => `${p.title} is ready. Open the app to see the groups.`,
        onProgress: (d: number, t: number) => setWorking(`Reading photo ${d} of ${t}`),
      };
      const out = await runJob(jobPhone, job, (onProgress) =>
        sortTrip({ request, photos: p.photos, cleanup: p.cleanup, uris: p.uris, sorter: p.sorter, tzOffsetMinutes: p.tz, onProgress }),
      );
      setResult(out);
      setSortedBy(request);
    } catch (e) {
      Alert.alert("Could not sort", e instanceof Error ? e.message : String(e));
    } finally {
      setWorking(null);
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

  function askAlbums() {
    if (how === "copy") return makeAlbums();
    Alert.alert(
      "Move these photos?",
      "They leave their old folder, such as Camera. Undo puts them back, until you make other albums. Google Photos may not back up new folders by itself, so let your backup finish first. Try it with a few photos the first time.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Move", onPress: makeAlbums },
      ],
    );
  }

  async function makeAlbums() {
    const verb = how === "move" ? "Moving" : "Copying";
    try {
      setWorking("Creating albums...");
      const job = {
        title: "Creating albums",
        doneTitle: "Albums created",
        doneText: (now: CreatedAlbums | null) => (now?.there ? `${now.there} photo${now.there === 1 ? " is" : "s are"} in new albums.` : null),
        onProgress: (d: number, t: number) => setWorking(`${verb} photo ${d} of ${t}`),
      };
      const now = await runJob(jobPhone, job, (onProgress) => createAlbums(plan, how, onProgress, made ?? undefined));
      if (!now) return Alert.alert("Nothing was moved", "Your photos are all still where they were.");
      if (Object.keys(now.uris).length) p.onUris(now.uris);
      if (!now.there) throw new Error(`No photo could be ${how === "move" ? "moved" : "copied"}. Check that the phone has free space.`);
      const more = now.made.names.length - (made?.names.length ?? 0);
      setMade(now.made);
      p.onMade(now.made);
      Alert.alert("Albums created", albumsText(plan, more, now.there, now));
    } catch (e) {
      Alert.alert("Could not create albums", e instanceof Error ? e.message : String(e));
    } finally {
      setWorking(null);
    }
  }

  async function undo() {
    if (made) setMade(await p.onUndo(made));
  }

  return (
    <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
      <Pressable onPress={p.onBack} accessibilityRole="button">
        <Text style={s.back}>‹ Back</Text>
      </Pressable>
      <Text style={s.title}>{p.title}</Text>
      <Text style={s.small}>{`${good.length} photo${good.length === 1 ? "" : "s"}${left ? `. ${left} suggested as junk, left out.` : ""}`}</Text>
      {p.notes.map((note) => (
        <Text key={note} style={s.small}>{note}</Text>
      ))}
      {left > 0 && !result && <Button label="Review suggested junk" kind="ghost" onPress={p.onReview} disabled={working !== null} />}
      {!result && <PhotoStrip ids={good.map((x) => x.id)} uris={p.uris} max={18} size={56} />}

      <View style={s.card}>
        <Text style={s.h3}>How should I sort these?</Text>
        <TextInput
          style={s.input}
          value={request}
          onChangeText={setRequest}
          placeholder="e.g. food, views, selfies"
          maxLength={300}
          returnKeyType="go"
          onSubmitEditing={() => run()}
        />
        <Text style={s.small}>Tap groups, or type your own in English or Indonesian.</Text>
        <GroupButtons request={request} onChange={setRequest} />
        <Button label="Or sort by day" kind="ghost" onPress={() => setRequest("by day")} />
        <Button label={working ?? "Sort"} onPress={() => run()} disabled={!request.trim() || working !== null} />
        <Text style={s.small}>Each photo is read once and remembered on this phone, so sorting again is quick.</Text>
      </View>

      {working && (
        <View style={s.card}>
          <ActivityIndicator />
          <Text style={[s.body, { textAlign: "center" }]}>{working}</Text>
        </View>
      )}

      {result && !working && (
        <View style={{ gap: 12 }}>
          <Text style={s.small}>
            {result.source === "time" ? "Sorted by the time each photo was taken." : "Sorted by the AI on this phone."}
            {result.unread > 0 && ` ${result.unread} could not be opened and went to Not sure.`}
          </Text>
          {leftOutText(result.leftOut) !== "" && <Text style={s.small}>{leftOutText(result.leftOut)}</Text>}
          {made && (
            <View style={s.card}>
              <Text style={s.h3}>These albums are in your gallery now</Text>
              <Text style={s.body}>{`Look under Albums in your gallery for: ${shortList(made.names)}.`}</Text>
              <Button label="Open my gallery" onPress={() => openGallery().catch(() => Alert.alert("No gallery app found", "Open your gallery app from the phone's home screen."))} />
              <Button label="Undo albums" kind="ghost" onPress={undo} />
            </View>
          )}
          {albums.length > 0 && (
            <View style={s.card}>
              <Text style={s.h3}>{made ? "Make more albums" : "This is only a preview"}</Text>
              <Text style={s.body}>{made ? "These groups are not in your gallery yet." : "Nothing in your gallery has changed yet. Check the groups, and tap Create on a group to skip or pick it."}</Text>
              <View style={s.row}>
                {(["copy", "move"] as const).map((x) => (
                  <Pressable key={x} style={[s.chip, how === x && s.chipOn]} onPress={() => setHow(x)} accessibilityRole="radio" accessibilityState={{ checked: how === x }}>
                    <Text style={how === x ? s.chipOnText : s.chipText}>{x === "copy" ? "Copy photos" : "Move photos"}</Text>
                  </Pressable>
                ))}
              </View>
              <Text style={s.small}>
                {how === "copy" ? "The originals stay where they are. Copies use extra space." : "The originals go to the new albums and leave their old folder. No extra space. Undo puts them back."}
              </Text>
              <Button label={createLabel(plan, made !== null, how)} onPress={askAlbums} disabled={!plan.length} />
              {albums.length > 1 && (
                <Button
                  label={plan.length ? "Skip all, then pick the ones I want" : "Pick all albums"}
                  kind="ghost"
                  onPress={() => setSkipped(new Set(plan.length ? albums.map((g) => g.name) : []))}
                />
              )}
            </View>
          )}
          <Button label={`View all ${everyPhoto.length} photos together`} kind="ghost" onPress={() => setOpen({ name: null, at: null })} />
          <Text style={s.small}>
            {canMove ? "Tap a photo to see it large. Wrong group? Move it from there, or open the group and select several. The app learns from it, on this phone only." : "Tap a photo to see it large."}
          </Text>
          {result.groups.map((g) => (
            <GroupCard
              key={g.name}
              group={g}
              uris={p.uris}
              onOpen={(at) => setOpen({ name: g.name, at })}
              tick={g.name === NOT_SURE ? undefined : { on: !skipped.has(g.name), onToggle: () => toggleAlbum(g.name) }}
              made={isMade(g.name)}
            />
          ))}
          {albums.length > 0 && <Button label={createLabel(plan, made !== null, how)} onPress={askAlbums} disabled={!plan.length} />}
          <Text style={s.small}>Photos in "Not sure" are left where they are.</Text>
        </View>
      )}
      {result && open && (
        <PhotoViewer
          title={open.name ?? p.title}
          ids={open.name === null ? everyPhoto : (result.groups.find((g) => g.name === open.name)?.photoIds ?? [])}
          uris={p.uris}
          startAt={open.at}
          note={(id) => whereIs(id, result.groups, p.cleanup.cuts)}
          actionsTitle="Move to"
          actionsFor={(ids) => (canMove ? movesFor(ids, result.groups, order).map((to) => ({ label: to, run: () => move(ids, to) })) : [])}
          canSelect={canMove}
          onClose={() => setOpen(null)}
        />
      )}
    </ScrollView>
  );
}
