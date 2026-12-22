import { FlatList, Image, Pressable, StyleSheet, Text, View } from "react-native";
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
  /** Left out on phones without a trash. */
  onRemove?(): void;
}

const COLUMNS = 3;
type Row = { reason: CutReason; ids: string[]; from: number; all: string[] };

export function ReviewScreen(p: Props) {
  const count = withoutKept(p.plan, p.kept).cuts.length;
  // Rows, not one big grid, so hundreds of photos do not all load at once.
  const rows = reviewSections(p.plan).flatMap(({ reason, ids }) =>
    Array.from({ length: Math.ceil(ids.length / COLUMNS) }, (_, i): Row => {
      const from = i * COLUMNS;
      return { reason, ids: ids.slice(from, from + COLUMNS), from, all: ids };
    }),
  );
  return (
    <View style={{ flex: 1 }}>
      <FlatList
        data={rows}
        extraData={p.kept}
        keyExtractor={(r) => `${r.reason} ${r.from}`}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <View style={{ gap: 12 }}>
            <Pressable onPress={p.onBack} accessibilityRole="button">
              <Text style={s.back}>‹ Back</Text>
            </Pressable>
            <Text style={s.title}>Suggested junk</Text>
            <Text style={s.body}>
              {p.onRemove
                ? "Only ticked photos move to your phone's trash, where Android keeps them for about 30 days. Tap a photo to keep it. Android will ask you to confirm too."
                : "Ticked photos are left out when you sort. Tap a photo to keep it. This phone's Android has no trash, so the app does not remove photos here."}
            </Text>
          </View>
        }
        renderItem={({ item: { reason, ids, from, all } }) => (
          <View style={{ gap: 6 }}>
            {from === 0 && (
              <Text style={[s.h3, { marginTop: 16 }]}>{`${LABEL[reason]} (${all.filter((id) => !p.kept.has(id)).length} of ${all.length} ticked)`}</Text>
            )}
            <View style={styles.row}>
              {ids.map((id, i) => {
                const ticked = !p.kept.has(id);
                return (
                  <Pressable
                    key={id}
                    onPress={() => p.onToggle(id)}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: ticked }}
                    accessibilityLabel={`${ONE[reason]} ${from + i + 1}, remove`}
                    style={styles.cell}
                  >
                    <Image source={{ uri: p.uris[id] }} resizeMethod="resize" style={[styles.photo, ticked && styles.photoTicked]} />
                    <View style={[styles.box, ticked && styles.boxTicked]}>{ticked && <Text style={styles.tick}>✓</Text>}</View>
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}
      />
      {p.onRemove && (
        <View style={s.foot}>
          <Button
            label={count ? `Move ${count} photo${count === 1 ? "" : "s"} to the trash` : "Nothing ticked"}
            kind="danger"
            onPress={p.onRemove}
            disabled={!count}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { padding: 16, paddingTop: 28, gap: 6 },
  row: { flexDirection: "row", gap: 6 },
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
