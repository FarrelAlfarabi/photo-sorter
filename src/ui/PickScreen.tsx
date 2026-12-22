import { useEffect, useState } from "react";
import { FlatList, Image, Pressable, StyleSheet, Text, View } from "react-native";
import { RECENT } from "../core/choice";
import { chosenAssets } from "../device/scan";
import { Button } from "./Button";
import { colors, s } from "./theme";

const STEP = 400;

interface Props {
  picked: string[];
  max: number;
  onBack(): void;
  onDone(ids: string[]): void;
}

/** A grid of the whole photo library, newest first. Loads more while scrolling. */
export function PickScreen({ picked, max, onBack, onDone }: Props) {
  const [ids, setIds] = useState<ReadonlySet<string>>(new Set(picked));
  const [wanted, setWanted] = useState(STEP);
  const [photos, setPhotos] = useState<{ id: string; uri: string }[] | null>(null);

  useEffect(() => {
    let old = false;
    chosenAssets(RECENT, wanted).then(
      (found) => !old && setPhotos(found.photos.map(({ id, uri }) => ({ id, uri }))),
      () => !old && setPhotos((p) => p ?? []),
    );
    return () => {
      old = true;
    };
  }, [wanted]);

  function toggle(id: string) {
    const next = new Set(ids);
    if (!next.delete(id) && next.size < max) next.add(id);
    setIds(next);
  }

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.head}>
        <Pressable onPress={onBack} accessibilityRole="button">
          <Text style={s.back}>‹ Back</Text>
        </Pressable>
        <Text style={s.title}>Pick photos</Text>
        <Text style={s.body}>{photos && !photos.length ? "No photos found." : "Tap the photos to scan. Newest first."}</Text>
      </View>
      <FlatList
        data={photos ?? []}
        extraData={ids}
        keyExtractor={(p) => p.id}
        numColumns={4}
        contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: 16 }}
        onEndReached={() => photos && photos.length >= wanted && setWanted(wanted + STEP)}
        renderItem={({ item, index }) => {
          const on = ids.has(item.id);
          return (
            <Pressable
              onPress={() => toggle(item.id)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              accessibilityLabel={`Photo ${index + 1}`}
              style={styles.cell}
            >
              <Image source={{ uri: item.uri }} resizeMethod="resize" style={[styles.photo, on && styles.photoOn]} />
              {on && (
                <View style={styles.tick}>
                  <Text style={s.chipOnText}>✓</Text>
                </View>
              )}
            </Pressable>
          );
        }}
      />
      <View style={styles.foot}>
        <Button label={ids.size ? `Use ${ids.size} photo${ids.size === 1 ? "" : "s"}` : "Nothing picked"} onPress={() => onDone([...ids])} disabled={!ids.size} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { padding: 16, paddingTop: 28, gap: 12 },
  // Clear of Android's navigation buttons.
  foot: { padding: 16, paddingBottom: 64, borderTopWidth: 1, borderColor: colors.line, backgroundColor: colors.card },
  cell: { width: "25%", aspectRatio: 1, padding: 2 },
  photo: { flex: 1, borderRadius: 6, backgroundColor: colors.line },
  photoOn: { borderWidth: 4, borderColor: colors.brand },
  tick: { position: "absolute", top: 6, right: 6, width: 24, height: 24, borderRadius: 12, backgroundColor: colors.brand, alignItems: "center", justifyContent: "center" },
});
