import { FlatList, Image, Pressable, StyleSheet, Text, View } from "react-native";
import type { CleanupPlan, CutReason } from "../core/cleanup";
import { reviewRows, reviewSections, withoutKept, type Kept } from "../core/review";
import { Button } from "./Button";
import { colors, s } from "./theme";

const LABEL: Record<CutReason, string> = { blurry: "Blurry", screenshot: "Screenshots", duplicate: "Duplicates" };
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

export function ReviewScreen(p: Props) {
  const count = withoutKept(p.plan, p.kept).cuts.length;
  const ticked = (reason: CutReason) => {
    const ids = reviewSections(p.plan).find((section) => section.reason === reason)?.ids ?? [];
    return `${ids.filter((id) => !p.kept.has(id)).length} of ${ids.length} ticked`;
  };
  return (
    <View style={{ flex: 1 }}>
      <FlatList
        // Rows, not one big grid, so hundreds of photos do not all load at once.
        data={reviewRows(p.plan, COLUMNS)}
        extraData={p.kept}
        keyExtractor={(r) => r.cells[0].id}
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
        renderItem={({ item: { reason, keptId, cells, title } }) => (
          <View style={{ gap: 6 }}>
            {title && <Text style={[s.h3, { marginTop: 16 }]}>{`${LABEL[reason]} (${ticked(reason)})`}</Text>}
            {title && reason === "duplicate" && <Text style={s.small}>The first photo in each row stays. Look at both before you remove one.</Text>}
            <View style={styles.row}>
              {keptId && (
                <View style={styles.cell} accessible accessibilityLabel="Photo that stays">
                  <Image source={{ uri: p.uris[keptId] }} resizeMethod="resize" style={[styles.photo, styles.photoStays]} />
                  <Text style={styles.stays}>Stays</Text>
                </View>
              )}
              {cells.map(({ id, number }) => {
                const remove = !p.kept.has(id);
                return (
                  <Pressable
                    key={id}
                    onPress={() => p.onToggle(id)}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: remove }}
                    accessibilityLabel={`${ONE[reason]} ${number}, remove`}
                    style={styles.cell}
                  >
                    <Image source={{ uri: p.uris[id] }} resizeMethod="resize" style={[styles.photo, remove && styles.photoTicked]} />
                    <View style={[styles.box, remove && styles.boxTicked]}>{remove && <Text style={styles.tick}>✓</Text>}</View>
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
  photoStays: { borderWidth: 3, borderColor: colors.brand },
  stays: {
    position: "absolute",
    left: 6,
    bottom: 6,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    overflow: "hidden",
    backgroundColor: colors.card,
    color: colors.ink,
    fontSize: 13,
    fontWeight: "700",
  },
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
