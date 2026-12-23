import { useEffect, useState } from "react";
import { FlatList, Image, Pressable, StyleSheet, Text, View } from "react-native";
import { newestAssets } from "../device/scan";
import { Button } from "./Button";
import { Tick } from "./ChooseScreen";
import { Foot, TopBar } from "./Screen";
import { colors, s, SIDE } from "./theme";

const STEP = 400;

interface Props {
  picked: string[];
  onBack(): void;
  onDone(ids: string[]): void;
}

/** A grid of the whole photo library, newest first. Loads more while scrolling. */
export function PickScreen({ picked, onBack, onDone }: Props) {
  const [ids, setIds] = useState<ReadonlySet<string>>(new Set(picked));
  const [wanted, setWanted] = useState(STEP);
  const [photos, setPhotos] = useState<{ id: string; uri: string }[] | null>(null);

  useEffect(() => {
    let old = false;
    newestAssets(wanted).then(
      (found) => !old && setPhotos(found.map(({ id, uri }) => ({ id, uri }))),
      () => !old && setPhotos((p) => p ?? []),
    );
    return () => {
      old = true;
    };
  }, [wanted]);

  function toggle(id: string) {
    const next = new Set(ids);
    if (!next.delete(id)) next.add(id);
    setIds(next);
  }

  return (
    <View style={{ flex: 1 }}>
      <TopBar title={ids.size ? `${ids.size} picked` : "Pick photos"} onBack={onBack} />
      {photos?.length === 0 && <Text style={[s.body, { padding: SIDE }]}>No photos found.</Text>}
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
              <View style={styles.tick}>
                <Tick on={on} />
              </View>
            </Pressable>
          );
        }}
      />
      <Foot>
        <Button label={ids.size ? `Use ${ids.size} photo${ids.size === 1 ? "" : "s"}` : "Nothing picked"} onPress={() => onDone([...ids])} disabled={!ids.size} />
      </Foot>
    </View>
  );
}

const styles = StyleSheet.create({
  cell: { width: "25%", aspectRatio: 1, padding: 2 },
  photo: { flex: 1, borderRadius: 6, backgroundColor: colors.line },
  photoOn: { borderWidth: 4, borderColor: colors.brand },
  tick: { position: "absolute", top: 6, right: 6 },
});
