import { Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import type { CleanupPlan, CutReason } from "../core/cleanup";
import { reviewSections, withoutKept, type Kept } from "../core/review";
import { Button } from "./Button";
import { colors, s } from "./theme";

const LABEL: Record<CutReason, string> = { blurry: "Blurry", screenshot: "Screenshots", duplicate: "Duplicates (best shot kept)" };
const ONE: Record<CutReason, string> = { blurry: "Blurry photo", screenshot: "Screenshot", duplicate: "Duplicate" };

interface Props {
  plan: CleanupPlan;
  kept: Kept;
  uris: Record<string, string>;
  onToggle(id: string): void;
  onBack(): void;
  onRemove(): void;
}

// The user's photos are on screen: no ads here.
export function ReviewScreen(p: Props) {
  const count = withoutKept(p.plan, p.kept).cuts.length;
  return (
    <ScrollView contentContainerStyle={s.scroll}>
      <Pressable onPress={p.onBack} accessibilityRole="button">
        <Text style={s.back}>‹ Back</Text>
      </Pressable>
      <Text style={s.title}>Suggested junk</Text>
      <Text style={s.body}>Only ticked photos are removed. Tap a photo to keep it. Android will ask you to confirm too.</Text>
      {reviewSections(p.plan).map(({ reason, ids }) => (
        <View key={reason} style={s.card}>
          <Text style={s.h3}>{`${LABEL[reason]} (${ids.filter((id) => !p.kept.has(id)).length} of ${ids.length} ticked)`}</Text>
          <View style={styles.grid}>
            {ids.map((id, i) => {
              const ticked = !p.kept.has(id);
              return (
                <Pressable
                  key={id}
                  onPress={() => p.onToggle(id)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: ticked }}
                  accessibilityLabel={`${ONE[reason]} ${i + 1}, remove`}
                  style={styles.cell}
                >
                  <Image source={{ uri: p.uris[id] }} resizeMethod="resize" style={[styles.photo, ticked && styles.photoTicked]} />
                  <View style={[styles.box, ticked && styles.boxTicked]}>{ticked && <Text style={styles.tick}>✓</Text>}</View>
                </Pressable>
              );
            })}
          </View>
        </View>
      ))}
      <Button
        label={count ? `Remove ${count} ticked photo${count === 1 ? "" : "s"}` : "Nothing ticked"}
        kind="danger"
        onPress={p.onRemove}
        disabled={!count}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  cell: { width: "31.5%", aspectRatio: 1 },
  photo: { flex: 1, borderRadius: 8, backgroundColor: colors.line },
  photoTicked: { opacity: 0.7 },
  box: {
    position: "absolute",
    top: 6,
    right: 6,
    width: 26,
    height: 26,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: colors.ink,
    backgroundColor: colors.card,
    alignItems: "center",
    justifyContent: "center",
  },
  boxTicked: { backgroundColor: colors.danger, borderColor: colors.card },
  tick: { color: colors.card, fontSize: 15, fontWeight: "700", lineHeight: 18 },
});
