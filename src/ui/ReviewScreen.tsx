import { useState } from "react";
import { FlatList, Image, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import type { CleanupPlan, CutReason } from "../core/cleanup";
import { junkCounts, onlyReason } from "../core/junk";
import { reviewRows, withoutKept, type Kept } from "../core/review";
import { reviewSet } from "../core/viewer";
import { Button, Link } from "./Button";
import { Tick } from "./ChooseScreen";
import { Icon } from "./Icon";
import { PhotoViewer } from "./PhotoViewer";
import { Foot, TopBar } from "./Screen";
import { bottomSpace, colors, s, SIDE } from "./theme";

const LABEL: Record<CutReason, string> = { blurry: "Blurry", screenshot: "Screenshots", duplicate: "Duplicates" };
const ONE: Record<CutReason, string> = { blurry: "Blurry photo", screenshot: "Screenshot", duplicate: "Duplicate" };

interface Props {
  plan: CleanupPlan;
  kept: Kept;
  uris: Record<string, string>;
  onToggle(id: string): void;
  onTickAll(reason: CutReason, tick: boolean): void;
  /** Left out when this is a tab. */
  onBack?(): void;
  /** Left out on phones without a trash. */
  onRemove?(): void;
  /** Set when this is the junk of the whole gallery. Nothing is ticked in advance there. */
  gallery?: { found: string; notes: string[]; onScanAgain(): void };
}

const COLUMNS = 3;
const GAP = 4;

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
  const { width } = useWindowDimensions();
  const cell = { width: (width - 2 * SIDE - (COLUMNS - 1) * GAP) / COLUMNS, height: (width - 2 * SIDE - (COLUMNS - 1) * GAP) / COLUMNS };
  const howTo = p.onRemove
    ? `${p.gallery ? "Tick what you want to remove." : "Untick what you want to keep."} It goes to your phone's trash, which keeps it for about 30 days.`
    : p.gallery
      ? "This phone's Android has no trash, so remove photos in your gallery app."
      : "Ticked photos are left out when you sort. This phone's Android has no trash, so nothing is removed.";
  return (
    <View style={{ flex: 1 }}>
      {p.onBack && <TopBar title="Suggested junk" onBack={p.onBack} />}
      <FlatList
        // Rows, not one big grid, so hundreds of photos do not all load at once.
        data={reviewRows(onlyReason(p.plan, shown), COLUMNS)}
        extraData={p.kept}
        keyExtractor={(r) => r.cells[0].id}
        contentContainerStyle={[styles.list, !p.gallery && !p.onRemove && { paddingBottom: bottomSpace() + 24 }]}
        ListHeaderComponent={
          <View style={{ gap: 12 }}>
            {p.gallery && (
              <View style={[s.row, { justifyContent: "space-between", paddingTop: 8 }]}>
                <Text style={s.title} accessibilityRole="header">Clean up</Text>
                <Link label="Scan again" onPress={p.gallery.onScanAgain} />
              </View>
            )}
            {p.gallery && <Text style={s.body}>{p.gallery.found}</Text>}
            {p.gallery?.notes.map((note) => <Text key={note} style={s.small}>{note}</Text>)}
            <Text style={s.body}>{counts.length ? howTo : "There is nothing on this list now."}</Text>
            {counts.length > 1 && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -SIDE }} contentContainerStyle={[s.row, { paddingHorizontal: SIDE }]}>
                {[null, ...counts.map((c) => c.reason)].map((reason) => (
                  <Pressable key={reason ?? "all"} style={[s.chip, shown === reason && s.chipOn]} onPress={() => setOnly(reason)} accessibilityRole="button" accessibilityState={{ selected: shown === reason }}>
                    <Text style={shown === reason ? s.chipOnText : s.chipText}>{reason ? `${LABEL[reason]} ${counts.find((c) => c.reason === reason)!.count}` : "All"}</Text>
                  </Pressable>
                ))}
              </ScrollView>
            )}
          </View>
        }
        renderItem={({ item: { reason, keptId, cells, title } }) => {
          const { count: total, ticked } = counts.find((c) => c.reason === reason)!;
          return (
          <View style={{ gap: GAP }}>
            {title && (
              <View style={[s.row, styles.head]}>
                <Text style={[s.h2, { flex: 1 }]}>{LABEL[reason]}</Text>
                <Text style={s.small}>{`${ticked} of ${total}`}</Text>
                <Link label={ticked < total ? "Tick all" : "Untick all"} says={`${ticked < total ? "Tick" : "Untick"} all: ${LABEL[reason]}`} onPress={() => p.onTickAll(reason, ticked < total)} />
              </View>
            )}
            {title && reason === "duplicate" && <Text style={[s.small, { marginBottom: 8 }]}>The first photo in each row stays. Look closely before you remove its copies.</Text>}
            <View style={styles.row}>
              {keptId && (
                <Pressable style={cell} onPress={() => look(keptId, cells[0].id)} accessibilityRole="button" accessibilityLabel="Photo that stays, look at it large">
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
                    style={cell}
                  >
                    <Image source={{ uri: p.uris[id] }} resizeMethod="resize" style={[styles.photo, remove && { opacity: 0.6 }]} />
                    <View style={styles.box}>
                      <Tick on={remove} danger />
                    </View>
                    <Pressable onPress={() => look(id)} accessibilityRole="button" accessibilityLabel={`Look at ${ONE[reason].toLowerCase()} ${number}`} style={styles.look}>
                      <View style={styles.lookIcon}>
                        <Icon name="view" size={18} color="#fff" />
                      </View>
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
          title="Suggested junk"
          ids={open.ids}
          uris={p.uris}
          startAt={open.at}
          note={(id) => (!isCut.has(id) ? "This one stays." : p.kept.has(id) ? "Not ticked, so it stays." : p.onRemove ? "Ticked for the trash." : "Ticked, left out when you sort.")}
          actionsFor={([id]) => (isCut.has(id) ? [{ label: p.kept.has(id) ? "Tick this photo" : "Keep this photo", run: () => p.onToggle(id) }] : [])}
          onClose={() => setOpen(null)}
        />
      )}
      {p.onRemove && (count > 0 || !p.gallery) && (
        <Foot above={!!p.gallery}>
          <Button label={count ? `Move ${count} photo${count === 1 ? "" : "s"} to the trash` : "Nothing ticked"} kind="danger" onPress={p.onRemove} disabled={!count} />
        </Foot>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: SIDE, paddingTop: 8, paddingBottom: 24, gap: GAP },
  row: { flexDirection: "row", gap: GAP },
  head: { marginTop: 16, gap: 12 },
  photo: { flex: 1, borderRadius: 8, backgroundColor: colors.line },
  photoStays: { borderWidth: 3, borderColor: colors.brand },
  stays: { position: "absolute", left: 8, bottom: 8, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8, overflow: "hidden", backgroundColor: colors.brand, color: "#fff", fontSize: 13, fontWeight: "700" },
  box: { position: "absolute", top: 6, right: 6 },
  /** Bigger than it looks, so it is easy to hit. */
  look: { position: "absolute", left: 0, bottom: 0, width: 48, height: 48, justifyContent: "flex-end", padding: 6 },
  lookIcon: { width: 28, height: 28, borderRadius: 14, backgroundColor: "rgba(0,0,0,0.6)", alignItems: "center", justifyContent: "center" },
});
