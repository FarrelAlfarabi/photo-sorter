import { Pressable, ScrollView, Text, View } from "react-native";
import { isReady, scanText, type Choice, type Found } from "../core/choice";
import type { CleanupPlan } from "../core/cleanup";
import type { MadeAlbums } from "../app/madeAlbums";
import type { PhotoSet, PhotoSets } from "../core/trips";
import type { Access } from "../device/scan";
import { Button } from "./Button";
import { ChooseCard } from "./ChooseCard";
import { s } from "./theme";

interface Props {
  choice: Choice;
  onChoice(choice: Choice): void;
  onPick(): void;
  /** Null while counting, or when the app may not see photos yet. */
  found: Found | null;
  msPerPhoto: number;
  access: Access;
  onSelectMore(): void;
  progress: string | null;
  onScan(): void;
  onStop(): void;
  /** What the last scan did not do, in plain words. */
  notes: string[];
  sets: PhotoSets | null;
  /** Suggestions the user has not unticked. */
  plan: CleanupPlan | null;
  onOpen(set: PhotoSet, isTrip: boolean): void;
  onReviewJunk(): void;
  /** The albums the app made last, or null. */
  made: MadeAlbums | null;
  onUndoAlbums(made: MadeAlbums): void;
  /** How many photos the user has moved to another group. */
  learned: number;
  onForget(): void;
  onPhoneAi(): void;
}

export function HomeScreen(p: Props) {
  const counts = p.plan?.cuts.reduce<Record<string, number>>((acc, c) => ({ ...acc, [c.reason]: (acc[c.reason] ?? 0) + 1 }), {}) ?? {};
  const junk = new Set(p.plan?.cuts.map((c) => c.id));
  const busy = p.progress !== null;

  const row = (set: PhotoSet, isTrip = false, title = set.title) => {
    const count = set.photoIds.filter((id) => !junk.has(id)).length;
    return (
      <Pressable key={`${title} ${set.start}`} onPress={() => p.onOpen(set, isTrip)} disabled={busy} accessibilityRole="button" style={{ paddingVertical: 8 }}>
        <Text style={s.h3}>{title}</Text>
        <Text style={s.small}>{count} {count === 1 ? "photo" : "photos"} · tap to sort</Text>
      </Pressable>
    );
  };

  return (
    <ScrollView contentContainerStyle={s.scroll}>
      <Text style={s.title}>Photo Sorter</Text>
      <Text style={s.body}>Finds trips, duplicates, blurry shots and screenshots in the photos you choose, then sorts them the way you ask.</Text>
      <Text style={s.small}>Everything runs on this phone. The app cannot use the internet, so your photos cannot leave it.</Text>

      <ChooseCard choice={p.choice} onChoice={p.onChoice} onPick={p.onPick} disabled={busy} />
      {p.access === "some" && (
        <View style={s.card}>
          <Text style={s.body}>Android only lets this app see the photos you selected. Every choice above looks inside those.</Text>
          <Button label="Select more photos" kind="ghost" onPress={p.onSelectMore} disabled={busy} />
        </View>
      )}
      {p.found && isReady(p.choice) && <Text style={s.body}>{scanText(p.found, p.msPerPhoto)}</Text>}
      {busy ? (
        <>
          <Text style={[s.h3, { textAlign: "center" }]}>{p.progress}</Text>
          <Button label="Stop" kind="ghost" onPress={p.onStop} />
        </>
      ) : (
        <Button 
          label={p.access === "none" ? "Let the app see my photos" : p.sets ? "Scan again" : "Scan these photos"}
          onPress={p.onScan}
          disabled={p.access !== "none" && (!isReady(p.choice) || p.found?.count === 0)}
        />
      )}
      {p.notes.map((note) => (
        <Text key={note} style={s.body}>{note}</Text>
      ))}

      {p.sets?.all && p.plan && (
        <>
          <View style={s.card}>
            <Text style={s.h2}>Clean up</Text>
            <Text style={s.body}>
              {`Blurry: ${counts.blurry ?? 0}   Screenshots: ${counts.screenshot ?? 0}   Duplicates: ${counts.duplicate ?? 0}`}
            </Text>
            <Text style={s.small}>These are left out of every group below. Nothing is removed until you confirm.</Text>
            <Button label="Review suggested junk" kind="ghost" onPress={p.onReviewJunk} disabled={busy} />
          </View>

          <View style={s.card}>
            <Text style={s.h2}>Sort</Text>
            {row(p.sets.all, false, "All of these photos")}
          </View>

          <View style={s.card}>
            <Text style={s.h2}>Trips ({p.sets.trips.length})</Text>
            <Text style={s.small}>To learn your usual area, the app also reads the date and place of some photos you did not choose. It never opens those pictures and saves nothing.</Text>
            {p.sets.trips.map((t) => row(t, true))}
            {!p.sets.trips.length && (
              <Text style={s.body}>
                {p.sets.hasPlaces
                  ? "No clear trip found. A trip is at least 6 hours and 5 photos, more than 50 km from your usual area. If these dates are one trip, use \"All of these photos\" above."
                  : "These photos have no place saved, so the app cannot tell which ones are trips. Turn on location in your camera app for new photos. For old ones, choose the dates above."}
              </Text>
            )}
          </View>

          {p.sets.everyday.length > 0 && (
            <View style={s.card}>
              <Text style={s.h2}>Everyday photos</Text>
              {p.sets.everyday.map((m) => row(m))}
            </View>
          )}
        </>
      )}
      {p.made && (
        <View style={s.card}>
          <Text style={s.h3}>Albums made last</Text>
          <Text style={s.body}>{`${p.made.names.join(", ")}. ${p.made.copies.length} photo${p.made.copies.length === 1 ? "" : "s"} copied.`}</Text>
          <Button label="Undo these albums" kind="ghost" onPress={() => p.onUndoAlbums(p.made!)} disabled={busy} />
        </View>
      )}
      {p.learned > 0 && (
        <View style={s.card}>
          <Text style={s.h3}>What the app learned from you</Text>
          <Text style={s.body}>{`You moved ${p.learned} photo${p.learned === 1 ? "" : "s"} to another group. This is saved on this phone only.`}</Text>
          <Button label="Forget what it learned" kind="ghost" onPress={p.onForget} />
        </View>
      )}
      <Button label="Speed test" kind="ghost" onPress={p.onPhoneAi} disabled={busy} />
    </ScrollView>
  );
}
