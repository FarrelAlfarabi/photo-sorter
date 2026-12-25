import { useState } from "react";
import { Image, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import type { PhotoSet, PhotoSets } from "../core/days";
import { momentTitle, type Moment } from "../core/moments";
import { Button, Link } from "./Button";
import { Icon } from "./Icon";
import { Row, Working, type Work } from "./Screen";
import { colors, s, SIDE } from "./theme";

export type MomentCard = Moment & { name?: string };
const AT_FIRST = 6;
const GAP = 12;

interface Props {
  /** The last scan. Null when there is none. */
  sets: PhotoSets | null;
  uris: Record<string, string>;
  /** Suggested as junk, so not counted with the photos to sort. */
  junk: ReadonlySet<string>;
  notes: string[];
  work: Work | null;
  onStop(): void;
  onOpen(set: PhotoSet): void;
  /** False until the user asks for moments. */
  findMoments: boolean;
  onFindMoments(): void;
  /** Null while the dates are being read. */
  moments: MomentCard[] | null;
  onMoment(moment: MomentCard): void;
  onChoose(): void;
}

/** The first tab: go on with the last scan, tap a moment, or choose photos. */
export function HomeScreen(p: Props) {
  const [shown, setShown] = useState(AT_FIRST);
  const { width } = useWindowDimensions();
  const cell = (width - 2 * SIDE - GAP) / 2;
  const busy = p.work !== null;
  const all = p.sets?.all;
  const count = (set: PhotoSet) => set.photoIds.filter((id) => !p.junk.has(id)).length;
  const photos = (n: number) => `${n} photo${n === 1 ? "" : "s"}`;
  const choose = <Row icon="pick" title="Choose photos yourself" text="By date, from an album, or one by one" onPress={p.onChoose} disabled={busy} />;

  return (
    <ScrollView contentContainerStyle={styles.body}>
      <Text style={s.title} accessibilityRole="header">Photo Sorter</Text>
      {p.work && <Working work={p.work} onStop={p.onStop} />}
      {p.notes.map((note) => (
        <Text key={note} style={s.small}>{note}</Text>
      ))}

      {all && (
        <View style={styles.last}>
          <Row uri={p.uris[all.photoIds.find((id) => !p.junk.has(id)) ?? all.photoIds[0]]} title={`Continue with ${all.title}`} text={`${photos(count(all))}, scanned and ready to sort`} onPress={() => p.onOpen(all)} disabled={busy} />
          {p.sets!.months.length > 0 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.row}>
              {p.sets!.months.map((m) => (
                <Pressable key={`${m.title} ${m.start}`} onPress={() => p.onOpen(m)} disabled={busy} accessibilityRole="button" style={[s.chip, { backgroundColor: colors.bg }]}>
                  <Text style={s.chipText}>{`${m.title} (${count(m)})`}</Text>
                </Pressable>
              ))}
            </ScrollView>
          )}
        </View>
      )}

      {p.findMoments ? (
        <>
          {/* Above the moments, because there can be many of them. */}
          {choose}
          <View>
            <Text style={s.h2} accessibilityRole="header">Moments</Text>
            <Text style={s.small}>
              {!p.moments ? "Checking dates for new moments. This is not a scan." : p.moments.length ? "Days when you took many more photos than usual. Tap one to sort it." : "No days stand out. Choose your photos yourself."}
            </Text>
          </View>
          <View style={styles.grid}>
            {p.moments?.slice(0, shown).map((m) => (
              <Pressable
                key={`${m.from} ${m.to}`}
                onPress={() => p.onMoment(m)}
                disabled={busy}
                accessibilityRole="button"
                accessibilityLabel={`${momentTitle(m)}, ${photos(m.count)}`}
                style={({ pressed }) => [{ width: cell }, (pressed || busy) && { opacity: 0.5 }]}
              >
                <Image source={{ uri: m.previews[0]?.uri }} resizeMethod="resize" style={[s.photo, { width: cell, height: cell }]} />
                <Text style={[s.h3, { marginTop: 8 }]} numberOfLines={2}>{momentTitle(m)}</Text>
                <Text style={s.small}>{[photos(m.count), m.away ? "away from home" : ""].filter(Boolean).join(", ")}</Text>
              </Pressable>
            ))}
          </View>
          {(p.moments?.length ?? 0) > shown && <Link label="Show more" onPress={() => setShown(shown + 10)} />}
        </>
      ) : (
        <View style={styles.find}>
          <Icon name="calendar" size={32} color={colors.brand} />
          <Text style={s.h2}>Find your trips and events</Text>
          <Text style={s.body}>Shows the days when you took many more photos than usual.</Text>
          <Button label="Find my moments" onPress={p.onFindMoments} disabled={busy} />
          <Text style={s.small}>Reads only the dates of your photos, and sometimes the place and time zone. This is not a scan.</Text>
        </View>
      )}
      {!p.findMoments && choose}
    </ScrollView>
  );
}

/** Before Android lets the app see any photo. */
export function WelcomeScreen({ onAllow }: { onAllow(): void }) {
  return (
    <View style={styles.welcome}>
      <Image source={require("../../assets/icon.png")} resizeMethod="resize" accessible={false} style={styles.logo} />
      <Text style={s.title}>Photo Sorter</Text>
      <Text style={s.body}>Sorts your photos into albums, and finds the junk. Everything stays on this phone: the app cannot use the internet.</Text>
      <Button label="Let the app see my photos" onPress={onAllow} />
    </View>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: SIDE, paddingTop: 16, paddingBottom: 24, gap: 20 },
  last: { backgroundColor: colors.soft, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8, gap: 8 },
  grid: { flexDirection: "row", flexWrap: "wrap", columnGap: GAP, rowGap: 20 },
  find: { backgroundColor: colors.soft, borderRadius: 16, padding: 20, gap: 12 },
  logo: { width: 80, height: 80, borderRadius: 20 },
  welcome: { flex: 1, justifyContent: "center", padding: 24, gap: 20 },
});
