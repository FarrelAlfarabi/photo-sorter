import { Pressable, ScrollView, Text, View } from "react-native";
import { tripTitle } from "../core/albums";
import type { Trip } from "../core/trips";
import type { CleanupPlan } from "../core/cleanup";
import { Button } from "./Button";
import { s } from "./theme";

interface Props {
  scanLimit: number;
  progress: string | null;
  trips: Trip[] | null;
  plan: CleanupPlan | null;
  tz: number;
  onScan(): void;
  onOpenTrip(index: number): void;
  onReviewJunk(): void;
  onPhoneAi(): void;
}

export function HomeScreen(p: Props) {
  const counts = p.plan?.cuts.reduce<Record<string, number>>((acc, c) => ({ ...acc, [c.reason]: (acc[c.reason] ?? 0) + 1 }), {}) ?? {};
  const bigTrips = (p.trips ?? []).map((t, i) => ({ t, i })).filter(({ t }) => t.photoIds.length >= 5);
  return (
    <ScrollView contentContainerStyle={s.scroll}>
      <Text style={s.title}>Photo Sorter</Text>
      <Text style={s.body}>
        Finds your trips, duplicates, blurry shots and screenshots in your latest {p.scanLimit} photos, then sorts each trip the way you ask.
      </Text>
      <Text style={s.small}>Everything runs on this phone. The app cannot use the internet, so your photos cannot leave it.</Text>
      <Button label={p.progress ?? (p.trips ? "Scan again" : "Scan my photos")} onPress={p.onScan} disabled={p.progress !== null} />

      {p.plan && (
        <View style={s.card}>
          <Text style={s.h2}>Clean up</Text>
          <Text style={s.body}>
            {`Blurry: ${counts.blurry ?? 0}   Screenshots: ${counts.screenshot ?? 0}   Duplicates: ${counts.duplicate ?? 0}`}
          </Text>
          <Text style={s.small}>The sharpest shot of each burst is always kept. Nothing is removed until you confirm.</Text>
          <Button label="Review suggested junk" kind="ghost" onPress={p.onReviewJunk} disabled={!p.plan.cuts.length} />
        </View>
      )}

      {p.trips && (
        <View style={s.card}>
          <Text style={s.h2}>Trips ({bigTrips.length})</Text>
          {bigTrips.length === 0 && <Text style={s.body}>No trips with 5 or more photos found.</Text>}
          {bigTrips.map(({ t, i }) => (
            <Pressable key={t.start} onPress={() => p.onOpenTrip(i)} accessibilityRole="button" style={{ paddingVertical: 8 }}>
              <Text style={s.h3}>{tripTitle(t, p.tz)}</Text>
              <Text style={s.small}>{t.photoIds.length} photos · tap to sort</Text>
            </Pressable>
          ))}
        </View>
      )}
      <Button label="Speed test" kind="ghost" onPress={p.onPhoneAi} disabled={p.progress !== null} />
    </ScrollView>
  );
}
