import { Pressable, ScrollView, Text, View } from "react-native";
import { tripTitle } from "../core/albums";
import { isReady, type Choice, type SortableTrip } from "../core/choice";
import type { CleanupPlan } from "../core/cleanup";
import { Button } from "./Button";
import { ChooseCard } from "./ChooseCard";
import { s } from "./theme";

interface Props {
  scanLimit: number;
  progress: string | null;
  choice: Choice;
  onChoice(choice: Choice): void;
  onPick(): void;
  /** Android only shows the app the photos the user selected. */
  someOnly: boolean;
  onSelectMore(): void;
  /** Set when the choice held more photos than one scan can take. */
  cutAt: number | null;
  scanned: number | null;
  trips: SortableTrip[] | null;
  plan: CleanupPlan | null;
  tz: number;
  onScan(): void;
  onOpenTrip(index: number): void;
  onReviewJunk(): void;
  /** How many photos the user has moved to another group. */
  learned: number;
  onForget(): void;
  onPhoneAi(): void;
}

export function HomeScreen(p: Props) {
  const counts = p.plan?.cuts.reduce<Record<string, number>>((acc, c) => ({ ...acc, [c.reason]: (acc[c.reason] ?? 0) + 1 }), {}) ?? {};
  return (
    <ScrollView contentContainerStyle={s.scroll}>
      <Text style={s.title}>Photo Sorter</Text>
      <Text style={s.body}>
        Finds your trips, duplicates, blurry shots and screenshots in the photos you choose, then sorts each trip the way you ask.
      </Text>
      <Text style={s.small}>Everything runs on this phone. The app cannot use the internet, so your photos cannot leave it.</Text>
      <ChooseCard choice={p.choice} onChoice={p.onChoice} onPick={p.onPick} recentLimit={p.scanLimit} disabled={p.progress !== null} />
      {p.someOnly && (
        <View style={s.card}>
          <Text style={s.body}>Android only lets this app see the photos you selected. Every choice above looks inside those.</Text>
          <Button label="Select more photos" kind="ghost" onPress={p.onSelectMore} disabled={p.progress !== null} />
        </View>
      )}
      <Button
        label={p.progress ?? (p.trips ? "Scan again" : "Scan these photos")}
        onPress={p.onScan}
        disabled={p.progress !== null || !isReady(p.choice)}
      />
      {p.scanned === 0 && <Text style={s.body}>No photos found there. Nothing was scanned.</Text>}
      {p.cutAt !== null && <Text style={s.body}>{`That is more than ${p.cutAt} photos, so only the newest ${p.cutAt} were scanned.`}</Text>}

      {p.plan && p.scanned !== 0 && (
        <View style={s.card}>
          <Text style={s.h2}>Clean up</Text>
          <Text style={s.body}>
            {`Blurry: ${counts.blurry ?? 0}   Screenshots: ${counts.screenshot ?? 0}   Duplicates: ${counts.duplicate ?? 0}`}
          </Text>
          <Text style={s.small}>The sharpest shot of each burst is always kept. Nothing is removed until you confirm.</Text>
          <Button label="Review suggested junk" kind="ghost" onPress={p.onReviewJunk} disabled={!p.plan.cuts.length} />
        </View>
      )}

      {p.trips && p.scanned !== 0 && (
        <View style={s.card}>
          <Text style={s.h2}>Trips ({p.trips.filter((t) => !t.everything).length})</Text>
          {p.trips.length === 0 && <Text style={s.body}>No trips with 5 or more photos found.</Text>}
          {p.trips.map((t, i) => (
            <Pressable key={i} onPress={() => p.onOpenTrip(i)} accessibilityRole="button" style={{ paddingVertical: 8 }}>
              <Text style={s.h3}>{t.everything ? "All of them together" : tripTitle(t, p.tz)}</Text>
              <Text style={s.small}>{t.photoIds.length} photos · tap to sort</Text>
            </Pressable>
          ))}
        </View>
      )}
      {p.learned > 0 && (
        <View style={s.card}>
          <Text style={s.h3}>What the app learned from you</Text>
          <Text style={s.body}>{`You moved ${p.learned} photo${p.learned === 1 ? "" : "s"} to another group. This is saved on this phone only.`}</Text>
          <Button label="Forget what it learned" kind="ghost" onPress={p.onForget} />
        </View>
      )}
      <Button label="Speed test" kind="ghost" onPress={p.onPhoneAi} disabled={p.progress !== null} />
    </ScrollView>
  );
}
