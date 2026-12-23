import { useRef, useState } from "react";
import { FlatList, Image, Modal, Pressable, ScrollView, StatusBar, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { stayAt } from "../core/viewer";
import { Link } from "./Button";
import { Tick } from "./ChooseScreen";
import { Icon } from "./Icon";
import { Foot, TopBar } from "./Screen";
import { bottomSpace, colors, s, SIDE } from "./theme";
import { ZoomPhoto } from "./ZoomPhoto";

const COLUMNS = 3;
const GAP = 4;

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
  /** Full screen: only the photo. */
  const [bare, setBare] = useState(false);
  const at = stayAt(large, p.ids.length);
  // From a large photo back to the grid, but straight out when the user never saw the grid.
  const back = () => (at !== null && p.startAt === null ? setLarge(null) : p.onClose());
  return (
    <Modal visible animationType="none" onRequestClose={bare ? () => setBare(false) : back} statusBarTranslucent navigationBarTranslucent>
      {at === null ? <Grid {...p} width={width} onOpen={setLarge} /> : <Large {...p} at={at} width={width} onAt={setLarge} onBack={back} bare={bare} onBare={setBare} />}
    </Modal>
  );
}

function Grid({ title, ids, uris, actionsFor, actionsTitle, canSelect, onClose, width, onOpen }: Props & { width: number; onOpen(index: number): void }) {
  /** Null when the user is not picking photos. */
  const [picking, setPicking] = useState<ReadonlySet<string> | null>(null);
  const picked = ids.filter((id) => picking?.has(id)); // Moved photos are not here any more.
  const canPick = (id: string) => actionsFor([id]).length > 0;
  const cell = (width - 2 * (SIDE - GAP / 2)) / COLUMNS;

  function toggle(id: string) {
    const next = new Set(picking);
    if (!next.delete(id)) next.add(id);
    setPicking(next);
  }

  return (
    <View style={s.root}>
      <TopBar
        title={picking ? `${picked.length} selected` : `${title} (${ids.length})`}
        onBack={picking ? () => setPicking(null) : onClose}
        right={
          canSelect && ids.length > 0 ? (
            picking ? <Link label="Select all" onPress={() => setPicking(new Set(ids.filter(canPick)))} /> : <Link label="Select" onPress={() => setPicking(new Set())} />
          ) : undefined
        }
      />
      <FlatList
        data={ids}
        extraData={picking}
        keyExtractor={(id) => id}
        numColumns={COLUMNS}
        contentContainerStyle={{ paddingHorizontal: SIDE - GAP / 2, paddingBottom: bottomSpace() + 16 }}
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
              style={{ width: cell, height: cell, padding: GAP / 2 }}
            >
              <Image source={{ uri: uris[item] }} resizeMethod="resize" style={[styles.small, on && styles.smallOn, picking && !canPick(item) && { opacity: 0.35 }]} />
              {picking && canPick(item) && (
                <View style={styles.tick}>
                  <Tick on={on} />
                </View>
              )}
            </Pressable>
          );
        }}
      />
      {picking && (
        <Foot>
          {picked.length ? <Actions title={actionsTitle} actions={actionsFor(picked)} onDone={() => setPicking(null)} /> : <Text style={s.body}>Tap the photos you want to move.</Text>}
        </Foot>
      )}
    </View>
  );
}

/** One photo at a time. Swipe for the next one, pinch or double tap to zoom, tap once to hide everything else. */
function Large({ ids, uris, at, width, onAt, onBack, note, actionsFor, actionsTitle, bare, onBare }: Props & { at: number; width: number; onAt(index: number): void; onBack(): void; bare: boolean; onBare(bare: boolean): void }) {
  const first = useRef(at).current;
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
            {index === at && <ZoomPhoto key={uris[item]} uri={uris[item]} onPress={() => onBare(!bare)} style={StyleSheet.absoluteFill} />}
          </View>
        )}
      />
      {!bare && (
        <View style={styles.top}>
          <TopBar
            title={`${at + 1} of ${ids.length}`}
            onBack={onBack}
            light
            right={
              <Pressable onPress={() => onBare(true)} accessibilityRole="button" accessibilityLabel="Full screen" style={styles.full}>
                <Icon name="full" color="#fff" />
              </Pressable>
            }
          />
        </View>
      )}
      {!bare && (
        <View style={[styles.bottom, { paddingBottom: bottomSpace() + 12 }]}>
          <Text style={s.h3}>{note(id)}</Text>
          <Actions title={actionsTitle} actions={actionsFor([id])} />
        </View>
      )}
    </View>
  );
}

function Actions({ title, actions, onDone }: { title?: string; actions: Action[]; onDone?(): void }) {
  if (!actions.length) return null;
  return (
    <View style={{ gap: 8 }}>
      {title && <Text style={s.small}>{title}</Text>}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -SIDE }} contentContainerStyle={[s.row, { paddingHorizontal: SIDE }]}>
        {actions.map(({ label, run }) => (
          <Pressable
            key={label}
            style={[s.chip, { backgroundColor: colors.brandSoft }]}
            onPress={() => {
              run();
              onDone?.();
            }}
            accessibilityRole="button"
            accessibilityLabel={title ? `${title} ${label}` : label}
          >
            <Text style={[s.chipText, { color: colors.brand }]}>{label}</Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  small: { flex: 1, borderRadius: 8, backgroundColor: colors.line },
  smallOn: { borderWidth: 4, borderColor: colors.brand },
  tick: { position: "absolute", top: 8, right: 8 },
  dark: { flex: 1, backgroundColor: "#000" },
  top: { position: "absolute", top: 0, left: 0, right: 0, paddingTop: StatusBar.currentHeight ?? 24, backgroundColor: "rgba(0,0,0,0.55)" },
  full: { width: 48, height: 48, alignItems: "center", justifyContent: "center", marginRight: -12 },
  bottom: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: SIDE, paddingTop: 12, gap: 8, backgroundColor: colors.bg },
});
