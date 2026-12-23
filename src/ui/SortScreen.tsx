import { useState } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { runJob } from "../app/job";
import { leftOutText, sortTrip, type SortTripResult } from "../app/sortTrip";
import { albumPlan, albumsText } from "../core/albums";
import type { CleanupPlan } from "../core/cleanup";
import { movePhoto, NOT_SURE } from "../core/groups";
import type { PhotoMeta } from "../core/types";
import { askNotifications, jobPhone } from "../device/jobPhone";
import type { MadeAlbums } from "../app/madeAlbums";
import { createAlbums, photosInGallery, showPhoto } from "../device/scan";
import { parseGroups } from "../phoneAi/match";
import type { PhoneSorter } from "../phoneAi/runSort";
import { Button } from "./Button";
import { GroupButtons } from "./GroupButtons";
import { GroupCard } from "./GroupCard";
import { PhotoStrip } from "./PhotoStrip";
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
  onUndo(made: MadeAlbums): Promise<boolean>;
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
  const [picked, setPicked] = useState<string | null>(null);

  // Day groups come from the clock, so there is nothing to correct. Albums that exist would not follow a move.
  const canMove = result?.source === "phone-ai" && !made;
  const order = result?.source === "phone-ai" ? parseGroups(sortedBy).map((g) => g.name) : [];
  const pickedFrom = result?.groups.find((g) => picked !== null && g.photoIds.includes(picked))?.name;

  const canMakeAlbums = result?.groups.some((g) => g.name !== NOT_SURE) ?? false;

  async function run() {
    if (!request.trim() || working !== null) return;
    setResult(null);
    setPicked(null);
    setMade(null);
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

  async function move(to: string) {
    if (!result || !picked || !pickedFrom) return;
    setResult({ ...result, groups: movePhoto(result.groups, picked, to, order) });
    setPicked(null);
    await p.sorter?.move(sortedBy, picked, pickedFrom, to);
  }

  async function makeAlbums() {
    if (!result) return;
    setPicked(null);
    const plan = albumPlan(p.title, result.groups, { skip: [NOT_SURE] });
    try {
      setWorking("Creating albums...");
      const job = {
        title: "Creating albums",
        doneTitle: "Albums created",
        doneText: ({ names, copies }: MadeAlbums) => (names.length ? `${copies.length} photos copied to ${names.length} album${names.length === 1 ? "" : "s"}.` : null),
        onProgress: (d: number, t: number) => setWorking(`Copying photo ${d} of ${t}`),
      };
      const now = await runJob(jobPhone, job, (onProgress) => createAlbums(plan, onProgress));
      const there = await photosInGallery(now.copies);
      if (!there) throw new Error("No photo could be copied. Check that the phone has free space.");
      setMade(now);
      p.onMade(now);
      Alert.alert("Albums created", albumsText(plan, now.names.length, there));
    } catch (e) {
      Alert.alert("Could not create albums", e instanceof Error ? e.message : String(e));
    } finally {
      setWorking(null);
    }
  }

  async function undo() {
    if (made && (await p.onUndo(made))) setMade(null);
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
        <Text style={s.small}>The first sort reads each photo once, so sorting again is quick.</Text>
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
          {made ? (
            <View style={s.card}>
              <Text style={s.h3}>These albums are in your gallery now</Text>
              <Button label="Open in gallery" onPress={() => showPhoto(made.copies[0]).catch(() => Alert.alert("No gallery app could open it"))} />
              <Button label="Undo albums" kind="ghost" onPress={undo} />
            </View>
          ) : (
            canMakeAlbums && (
              <View style={s.card}>
                <Text style={s.h3}>This is only a preview</Text>
                <Text style={s.body}>Nothing in your gallery has changed yet. Check the groups, then create the albums.</Text>
                <Button label="Create these albums" onPress={makeAlbums} />
              </View>
            )
          )}
          {canMove && <Text style={s.small}>Photo in the wrong group? Tap it, then pick the right group. The app learns from it, on this phone only.</Text>}
          {result.groups.map((g) => (
            <View key={g.name} style={{ gap: 12 }}>
              <GroupCard group={g} uris={p.uris} picked={picked} onPick={canMove ? (id) => setPicked(id === picked ? null : id) : undefined} />
              {g.name === pickedFrom && (
                <View style={s.card}>
                  <Text style={s.h3}>Move this photo to</Text>
                  <View style={s.row}>
                    {[...order, NOT_SURE].filter((name) => name !== g.name).map((name) => (
                      <Pressable key={name} style={s.chip} onPress={() => move(name)} accessibilityRole="button">
                        <Text style={s.chipText}>{name}</Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              )}
            </View>
          ))}
          {!made && canMakeAlbums && (
            <Button label="Create these albums" onPress={makeAlbums} />
          )}
          <Text style={s.small}>Photos in "Not sure" are left where they are.</Text>
        </View>
      )}
    </ScrollView>
  );
}
