import { useState } from "react";
import { FlatList, Image, Pressable, StyleSheet, Text, View } from "react-native";
import type { CleanupPlan, CutReason } from "../core/cleanup";
import { junkCounts, onlyReason } from "../core/junk";
import { reviewRows, withoutKept, type Kept } from "../core/review";
import { reviewSet } from "../core/viewer";
import { Button } from "./Button";
import { PhotoViewer } from "./PhotoViewer";
import { colors, s } from "./theme";

const LABEL: Record<CutReason, string> = { blurry: "Blurry", screenshot: "Screenshots", duplicate: "Duplicates" };
const ONE: Record<CutReason, string> = { blurry: "Blurry photo", screenshot: "Screenshot", duplicate: "Duplicate" };

interface Props {
  plan: CleanupPlan;
  kept: Kept;
  uris: Record<string, string>;
  onToggle(id: string): void;
  onTickAll(reason: CutReason, tick: boolean): void;
  onBack(): void;
  /** Left out on phones without a trash. */
  onRemove?(): void;
  /** Set when this is the junk of the whole gallery. Nothing is ticked in advance there. */
  gallery?: { found: string; notes: string[]; onScanAgain(): void };
}

const COLUMNS = 3;

export function ReviewScreen(p: Props) {
  /** The photo to look at in full, among the ones that belong with it. */
  const [open, setOpen] = useState<{ ids: string[]; at: number } | null>(null);
  const [only, setOnly] = useState<CutReason | null>(null);
  const isCut = new Set(p.plan.cuts.map((c) => c.id));
  const look = (id: string, cutId = id) => {
    const ids = reviewSet(p.plan, cutId);
    setOpen({ ids, at: ids.indexOf(id) });
  };
  const count = withoutKept(p.plan, p.kept).cuts.length;
  const counts = junkCounts(p.plan, p.kept);
  // The last photo of a kind may just have gone to the trash.
  const shown = counts.some((c) => c.reason === only) ? only : null;
  const howTo = p.onRemove
    ? `${p.gallery ? "Nothing is ticked for you. Tick what you want to remove, or View to see a photo large. T" : "Tap a photo to keep it, or View to see it large. T"}icked photos move to your phone's trash, where Android keeps them for about 30 days. Android will ask you to confirm too.`
    : p.gallery
      ? "This phone's Android has no trash, so the app does not remove photos here. You can look at them and remove them in your gallery."
      : "Ticked photos are left out when you sort. Tap a photo to keep it, or View to see it large. This phone's Android has no trash, so the app does not remove photos here.";
  return (
    <View style={{ flex: 1 }}>
      <FlatList
        // Rows, not one big grid, so hundreds of photos do not all load at once.
        data={reviewRows(onlyReason(p.plan, shown), COLUMNS)}
        extraData={p.kept}
        keyExtractor={(r) => r.cells[0].id}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <View style={{ gap: 12 }}>
            <Pressable onPress={p.onBack} accessibilityRole="button">
              <Text style={s.back}>‹ Back</Text>
            </Pressable>
            <Text style={s.title}>{p.gallery ? "Junk in your gallery" : "Suggested junk"}</Text>
            {p.gallery && <Text style={s.body}>{p.gallery.found}</Text>}
            {p.gallery?.notes.map((note) => <Text key={note} style={s.small}>{note}</Text>)}
            <Text style={s.body}>{counts.length ? howTo : "There is nothing on this list now."}</Text>
            {counts.length > 1 && (
              <View style={s.row}>
                {[null, ...counts.map((c) => c.reason)].map((reason) => (
                  <Pressable key={reason ?? "all"} style={[s.chip, shown === reason && s.chipOn]} onPress={() => setOnly(reason)} accessibilityRole="button" accessibilityState={{ selected: shown === reason }}>
                    <Text style={shown === reason ? s.chipOnText : s.chipText}>
                      {reason ? `${LABEL[reason]} (${counts.find((c) => c.reason === reason)!.count})` : "Show all"}
                    </Text>
                  </Pressable>
                ))}
              </View>
            )}
            {p.gallery && <Button label="Scan my gallery again" kind="ghost" onPress={p.gallery.onScanAgain} />}
          </View>
        }
        renderItem={({ item: { reason, keptId, cells, title } }) => {
          const { count: total, ticked } = counts.find((c) => c.reason === reason)!;
          return (
          <View style={{ gap: 6 }}>
            {title && (
              <View style={[s.row, styles.head]}>
                <Text style={s.h3}>{`${LABEL[reason]} (${ticked} of ${total} ticked)`}</Text>
                <Pressable style={s.chip} onPress={() => p.onTickAll(reason, ticked < total)} accessibilityRole="button" accessibilityLabel={`${ticked < total ? "Tick" : "Untick"} all: ${LABEL[reason]}`}>
                  <Text style={s.chipText}>{ticked < total ? "Tick all" : "Untick all"}</Text>
                </Pressable>
              </View>
            )}
            {title && reason === "duplicate" && <Text style={s.small}>The first photo in each row stays. Tap View and swipe to compare them.</Text>}
            <View style={styles.row}>
              {keptId && (
                <Pressable style={styles.cell} onPress={() => look(keptId, cells[0].id)} accessibilityRole="button" accessibilityLabel="Photo that stays, look at it large">
                  <Image source={{ uri: p.uris[keptId] }} resizeMethod="resize" style={[styles.photo, styles.photoStays]} />
                  <Text style={styles.stays}>Stays</Text>
                </Pressable>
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
                    <Pressable onPress={() => look(id)} hitSlop={6} accessibilityRole="button" accessibilityLabel={`Look at ${ONE[reason].toLowerCase()} ${number}`} style={styles.look}>
                      <Text style={styles.lookText}>View</Text>
                    </Pressable>
                  </Pressable>
                );
              })}
            </View>
          </View>
          );
        }}
      />
      {open && (
        <PhotoViewer
          title={p.gallery ? "Junk in your gallery" : "Suggested junk"}
          ids={open.ids}
          uris={p.uris}
          startAt={open.at}
          note={(id) => (!isCut.has(id) ? "This one stays." : p.kept.has(id) ? "Not ticked, so it stays." : p.onRemove ? "Ticked for the trash." : "Ticked, left out when you sort.")}
          actionsFor={([id]) => (isCut.has(id) ? [{ label: p.kept.has(id) ? "Tick this photo" : "Keep this photo", run: () => p.onToggle(id) }] : [])}
          onClose={() => setOpen(null)}
        />
      )}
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
  head: { marginTop: 16, justifyContent: "space-between" },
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
  look: { position: "absolute", left: 6, bottom: 6, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, backgroundColor: colors.card },
  lookText: { color: colors.brand, fontSize: 13, fontWeight: "700" },
  boxTicked: { backgroundColor: colors.danger, borderColor: colors.card },
  tick: { color: colors.card, fontSize: 15, fontWeight: "700", lineHeight: 18 },
});
