import { useRef, useState } from "react";
import { FlatList, Image, Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { stayAt } from "../core/viewer";
import { colors, s } from "./theme";
import { ZoomPhoto } from "./ZoomPhoto";

const COLUMNS = 3;
const SIDE = 14;

export interface Action {
  label: string;
  run(): void;
}

interface Props {
  title: string;
  ids: string[];
  uris: Record<string, string>;
  /** The photo to open large at once. Null shows all of them in a grid. */
  startAt: number | null;
  /** One line under a large photo: where it went. */
  note(id: string): string;
  /** What the user can do with these photos. */
  actionsFor(ids: string[]): Action[];
  /** Said before the actions, such as "Move to". */
  actionsTitle?: string;
  /** Lets the user tick several photos in the grid. */
  canSelect?: boolean;
  onClose(): void;
}

/** All photos of one album or moment. Only the photos near the screen are loaded, so big albums stay quick. */
export function PhotoViewer(p: Props) {
  const { width } = useWindowDimensions();
  const [large, setLarge] = useState(p.startAt);
  const at = stayAt(large, p.ids.length);
  // From a large photo back to the grid, but straight out when the user never saw the grid.
  const back = () => (at !== null && p.startAt === null ? setLarge(null) : p.onClose());
  return (
    <Modal visible animationType="none" onRequestClose={back} statusBarTranslucent navigationBarTranslucent>
      {at === null ? <Grid {...p} width={width} onOpen={setLarge} /> : <Large {...p} at={at} width={width} onAt={setLarge} onBack={back} />}
    </Modal>
  );
}

function Grid({ title, ids, uris, actionsFor, actionsTitle, canSelect, onClose, width, onOpen }: Props & { width: number; onOpen(index: number): void }) {
  /** Null when the user is not picking photos. */
  const [picking, setPicking] = useState<ReadonlySet<string> | null>(null);
  const picked = ids.filter((id) => picking?.has(id)); // Moved photos are not here any more.
  const canPick = (id: string) => actionsFor([id]).length > 0;
  const cell = (width - 2 * SIDE) / COLUMNS;

  function toggle(id: string) {
    const next = new Set(picking);
    if (!next.delete(id)) next.add(id);
    setPicking(next);
  }

  return (
    <View style={s.root}>
      <View style={styles.head}>
        <View style={[s.row, { justifyContent: "space-between" }]}>
          <Pressable onPress={onClose} accessibilityRole="button">
            <Text style={s.back}>‹ Back</Text>
          </Pressable>
          {canSelect && ids.length > 0 && (
            <View style={[s.row, { gap: 20 }]}>
              {picking && (
                <Pressable onPress={() => setPicking(new Set(ids.filter(canPick)))} accessibilityRole="button">
                  <Text style={s.back}>Select all</Text>
                </Pressable>
              )}
              <Pressable onPress={() => setPicking(picking ? null : new Set())} accessibilityRole="button">
                <Text style={s.back}>{picking ? "Cancel" : "Select"}</Text>
              </Pressable>
            </View>
          )}
        </View>
        <Text style={s.h2} numberOfLines={1}>{`${title} (${ids.length})`}</Text>
      </View>
      <FlatList
        data={ids}
        extraData={picking}
        keyExtractor={(id) => id}
        numColumns={COLUMNS}
        contentContainerStyle={{ paddingHorizontal: SIDE, paddingBottom: 64 }}
        getItemLayout={(_, row) => ({ length: cell, offset: cell * row, index: row })}
        ListEmptyComponent={<Text style={s.body}>No photos left here.</Text>}
        renderItem={({ item, index }) => {
          const on = picking?.has(item) ?? false;
          return (
            <Pressable
              onPress={() => (picking ? toggle(item) : onOpen(index))}
              onLongPress={canSelect && canPick(item) ? () => toggle(item) : undefined}
              disabled={picking !== null && !canPick(item)}
              accessibilityRole={picking ? "checkbox" : "button"}
              accessibilityState={picking ? { checked: on } : undefined}
              accessibilityLabel={`${title} photo ${index + 1}`}
              style={{ width: cell, height: cell, padding: 2 }}
            >
              <Image source={{ uri: uris[item] }} resizeMethod="resize" style={[styles.small, on && styles.smallOn, picking && !canPick(item) && { opacity: 0.35 }]} />
              {on && (
                <View style={styles.tick}>
                  <Text style={s.chipOnText}>✓</Text>
                </View>
              )}
            </Pressable>
          );
        }}
      />
      {picking && (
        <View style={s.foot}>
          <Text style={s.h3}>{picked.length ? `${picked.length} selected` : "Tap the photos you want"}</Text>
          <Actions title={actionsTitle} actions={picked.length ? actionsFor(picked) : []} onDone={() => setPicking(null)} />
        </View>
      )}
    </View>
  );
}

/** One photo at a time. Swipe for the next one, pinch or double tap to zoom, tap once to hide everything else. */
function Large({ ids, uris, at, width, onAt, onBack, note, actionsFor, actionsTitle }: Props & { at: number; width: number; onAt(index: number): void; onBack(): void }) {
  const first = useRef(at).current;
  const [bare, setBare] = useState(false);
  const id = ids[at];
  return (
    <View style={styles.dark}>
      <FlatList
        style={StyleSheet.absoluteFill}
        data={ids}
        extraData={at}
        keyExtractor={(x) => x}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        initialScrollIndex={first}
        initialNumToRender={1}
        windowSize={3}
        getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
        onMomentumScrollEnd={(e) => onAt(Math.round(e.nativeEvent.contentOffset.x / width))}
        renderItem={({ item, index }) => (
          <View style={{ width, height: "100%" }}>
            {/* Quick to load, and it stays when the zoom view cannot open this kind of file. */}
            <Image source={{ uri: uris[item] }} resizeMethod="resize" resizeMode="contain" style={StyleSheet.absoluteFill} />
            {index === at && <ZoomPhoto key={uris[item]} uri={uris[item]} onPress={() => setBare(!bare)} style={StyleSheet.absoluteFill} />}
          </View>
        )}
      />
      {!bare && (
        <View style={styles.top}>
          <Pressable onPress={onBack} accessibilityRole="button" hitSlop={12}>
            <Text style={styles.light}>‹ Back</Text>
          </Pressable>
          <Pressable onPress={() => setBare(true)} accessibilityRole="button" hitSlop={12}>
            <Text style={styles.light}>Full screen</Text>
          </Pressable>
        </View>
      )}
      {!bare && (
        <View style={styles.bottom}>
          <Text style={s.h3}>{`${at + 1} of ${ids.length}. ${note(id)}`}</Text>
          <Text style={s.small}>Pinch or double tap to zoom. Tap the photo for full screen, tap again to come back.</Text>
          <Actions title={actionsTitle} actions={actionsFor([id])} />
        </View>
      )}
    </View>
  );
}

function Actions({ title, actions, onDone }: { title?: string; actions: Action[]; onDone?(): void }) {
  if (!actions.length) return null;
  return (
    <View style={[s.row, { marginTop: 10 }]}>
      {title && <Text style={s.body}>{title}</Text>}
      {actions.map(({ label, run }) => (
        <Pressable
          key={label}
          style={s.chip}
          onPress={() => {
            run();
            onDone?.();
          }}
          accessibilityRole="button"
          accessibilityLabel={title ? `${title} ${label}` : label}
        >
          <Text style={s.chipText}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  head: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 12, gap: 6 },
  small: { flex: 1, borderRadius: 6, backgroundColor: colors.line },
  smallOn: { borderWidth: 4, borderColor: colors.brand },
  tick: { position: "absolute", top: 8, right: 8, width: 24, height: 24, borderRadius: 12, backgroundColor: colors.brand, alignItems: "center", justifyContent: "center" },
  dark: { flex: 1, backgroundColor: "#000" },
  top: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    paddingTop: 48,
    paddingBottom: 14,
    paddingHorizontal: 16,
    flexDirection: "row",
    justifyContent: "space-between",
    backgroundColor: "rgba(0,0,0,0.55)",
  },
  light: { color: "#fff", fontSize: 16, fontWeight: "600" },
  bottom: { position: "absolute", left: 0, right: 0, bottom: 0, padding: 16, paddingBottom: 56, backgroundColor: colors.card },
});
