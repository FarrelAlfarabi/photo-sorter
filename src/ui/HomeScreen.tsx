import { Pressable, ScrollView, Text, View } from "react-native";
import { isReady, scanText, type Choice, type Found } from "../core/choice";
import type { CleanupPlan } from "../core/cleanup";
import { shortList } from "../core/albums";
import { madeCount, type MadeAlbums } from "../app/madeAlbums";
import type { PhotoSet, PhotoSets } from "../core/days";
import type { Access } from "../device/scan";
import { Button } from "./Button";
import { ChooseCard } from "./ChooseCard";
import { MomentsCard, type MomentCard } from "./MomentsCard";
import { s } from "./theme";

interface Props {
  /** Null while the dates are being read. */
  moments: MomentCard[] | null;
  hiddenMoments: number;
  onMoment(moment: MomentCard): void;
  onShowHidden(): void;
  onAllow(): void;
  /** The user said yes to reading the dates of all photos. */
  findMoments: boolean;
  onFindMoments(on: boolean): void;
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
  onOpen(set: PhotoSet): void;
  onReviewJunk(): void;
  /** The albums the app made last, or null. */
  made: MadeAlbums | null;
  onUndoAlbums(made: MadeAlbums): void;
  /** How many photos the user has moved to another group. */
  learned: number;
  onForget(): void;
  onPhoneAi(): void;
  onFindJunk(): void;
}

export function HomeScreen(p: Props) {
  const counts = p.plan?.cuts.reduce<Record<string, number>>((acc, c) => ({ ...acc, [c.reason]: (acc[c.reason] ?? 0) + 1 }), {}) ?? {};
  const junk = new Set(p.plan?.cuts.map((c) => c.id));
  const busy = p.progress !== null;

  const row = (set: PhotoSet) => {
    const count = set.photoIds.filter((id) => !junk.has(id)).length;
    return (
      <Pressable key={`${set.title} ${set.start}`} onPress={() => p.onOpen(set)} disabled={busy} accessibilityRole="button" style={{ paddingVertical: 8 }}>
        <Text style={s.h3}>{set.title}</Text>
        <Text style={s.small}>{count} {count === 1 ? "photo" : "photos"} · tap to sort</Text>
      </Pressable>
    );
  };

  return (
    <ScrollView contentContainerStyle={s.scroll}>
      <Text style={s.title}>Photo Sorter</Text>
      <Text style={s.body}>Cleans up and sorts the photos of a trip, a wedding or any other days, into groups you name yourself.</Text>
      <Text style={s.small}>Everything runs on this phone. The app cannot use the internet, so your photos cannot leave it.</Text>

      {p.access === "none" ? (
        <Button label="Let the app see my photos" onPress={p.onAllow} />
      ) : (
        <>
      {p.notes.map((note) => (
        <Text key={note} style={s.body}>{note}</Text>
      ))}
      {p.sets?.all && p.plan && (
        <View style={s.card}>
          <Text style={s.h2}>Your last scan</Text>
          {row(p.sets.all)}
          {p.sets.months.map((m) => row(m))}
          <Text style={s.body}>
            {`Blurry: ${counts.blurry ?? 0}   Screenshots: ${counts.screenshot ?? 0}   Duplicates: ${counts.duplicate ?? 0}`}
          </Text>
          <Text style={s.small}>These are left out of the groups. Nothing is removed until you confirm.</Text>
          <Button label="Review suggested junk" kind="ghost" onPress={p.onReviewJunk} disabled={busy} />
        </View>
      )}
      {p.access === "some" && (
        <View style={s.card}>
          <Text style={s.body}>Android only lets this app see the photos you selected. Moments and every choice below look inside those.</Text>
          <Button label="Select more photos" kind="ghost" onPress={p.onSelectMore} disabled={busy} />
        </View>
      )}
          <MomentsCard on={p.findMoments} onTurn={p.onFindMoments} moments={p.moments} hidden={p.hiddenMoments} disabled={busy} onOpen={p.onMoment} onShowHidden={p.onShowHidden} />
      <ChooseCard choice={p.choice} onChoice={p.onChoice} onPick={p.onPick} disabled={busy} />
      {p.found && isReady(p.choice) && <Text style={s.body}>{scanText(p.found, p.msPerPhoto)}</Text>}
      {busy ? (
        <>
          <Text style={[s.h3, { textAlign: "center" }]}>{p.progress}</Text>
          <Button label="Stop" kind="ghost" onPress={p.onStop} />
        </>
      ) : (
        <Button
          label={p.sets ? "Scan again" : "Scan these photos"}
          onPress={p.onScan}
          disabled={!isReady(p.choice) || p.found?.count === 0}
        />
      )}
        </>
      )}
      {p.access !== "none" && (
        <View style={s.card}>
          <Text style={s.h2}>Find junk in all my photos</Text>
          <Text style={s.body}>Screenshots, blurry photos and duplicates in your whole gallery. Nothing is ticked for you.</Text>
          <Button label="Find junk" kind="ghost" onPress={p.onFindJunk} disabled={busy} />
        </View>
      )}
      {p.made && (
        <View style={s.card}>
          <Text style={s.h3}>Albums made last</Text>
          <Text style={s.body}>{`${shortList(p.made.names)}. ${madeCount(p.made)} photo${madeCount(p.made) === 1 ? "" : "s"}.`}</Text>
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
