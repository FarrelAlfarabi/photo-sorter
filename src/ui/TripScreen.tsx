import { useState } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { leftOutText, sortTrip, type SortTripResult } from "../app/sortTrip";
import { albumPlan } from "../core/albums";
import type { CleanupPlan } from "../core/cleanup";
import { NOT_SURE } from "../core/groups";
import type { PhotoMeta } from "../core/types";
import { createAlbums, removeAlbums } from "../device/scan";
import type { PhoneSorter } from "../phoneAi/runSort";
import { Button } from "./Button";
import { PhotoStrip } from "./PhotoStrip";
import { s } from "./theme";

const EXAMPLES = ["food, beach, selfies", "people, food, animals", "by day", "makanan, pantai, orang"];

interface Props {
  title: string;
  photos: PhotoMeta[];
  cleanup: CleanupPlan;
  uris: Record<string, string>;
  sorter: PhoneSorter | null;
  tz: number;
  onBack(): void;
}

export function TripScreen(p: Props) {
  const [request, setRequest] = useState("");
  const [working, setWorking] = useState<string | null>(null);
  const [result, setResult] = useState<SortTripResult | null>(null);
  const [madeAlbums, setMadeAlbums] = useState<string[]>([]);

  async function run() {
    if (!request.trim()) return;
    setResult(null);
    setMadeAlbums([]);
    setWorking("Getting ready...");
    try {
      const out = await sortTrip({
        request,
        photos: p.photos,
        cleanup: p.cleanup,
        uris: p.uris,
        sorter: p.sorter,
        tzOffsetMinutes: p.tz,
        onProgress: (d, t) => setWorking(`Reading photo ${d} of ${t}`),
      });
      setResult(out);
    } catch (e) {
      Alert.alert("Could not sort", e instanceof Error ? e.message : String(e));
    } finally {
      setWorking(null);
    }
  }

  async function makeAlbums() {
    if (!result) return;
    const plan = albumPlan(p.title, result.groups, { skip: [NOT_SURE] });
    try {
      setWorking("Creating albums...");
      const ids = await createAlbums(plan);
      setMadeAlbums(ids);
      Alert.alert("Albums created", `${ids.length} albums made. Your photos were copied, not moved. Tap Undo to remove them.`);
    } catch {
      Alert.alert("Could not create albums", "Check that the app may change your photo library.");
    } finally {
      setWorking(null);
    }
  }

  async function undo() {
    if (await removeAlbums(madeAlbums)) setMadeAlbums([]);
  }

  return (
    <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
      <Pressable onPress={p.onBack} accessibilityRole="button">
        <Text style={s.back}>‹ Trips</Text>
      </Pressable>
      <Text style={s.title}>{p.title}</Text>
      <Text style={s.small}>{p.photos.length} photos</Text>
      {!result && <PhotoStrip ids={p.photos.map((x) => x.id)} uris={p.uris} max={18} size={56} />}

      <View style={s.card}>
        <Text style={s.h3}>How should I sort this trip?</Text>
        <TextInput
          style={s.input}
          value={request}
          onChangeText={setRequest}
          placeholder="e.g. food, views, selfies"
          maxLength={300}
          returnKeyType="go"
          onSubmitEditing={() => run()}
        />
        <View style={s.row}>
          {EXAMPLES.map((ex) => (
            <Pressable key={ex} style={s.chip} onPress={() => setRequest(ex)} accessibilityRole="button">
              <Text style={s.chipText}>{ex}</Text>
            </Pressable>
          ))}
        </View>
        <Button label="Sort" onPress={() => run()} disabled={!request.trim() || working !== null} />
        <Text style={s.small}>English or Indonesian. The first sort reads each photo once, so sorting again is quick.</Text>
      </View>

      {working && (
        <View style={s.card}>
          <ActivityIndicator />
          <Text style={[s.body, { textAlign: "center" }]}>{working}</Text>
        </View>
      )}

      {result && !working && (
        <View style={{ gap: 12 }}>
          <Text style={s.small}>
            {result.source === "time" ? "Sorted by the time each photo was taken." : "Sorted by the AI on this phone."}
            {result.unread > 0 && ` ${result.unread} could not be opened and went to Not sure.`}
          </Text>
          {leftOutText(result.leftOut) !== "" && <Text style={s.small}>{leftOutText(result.leftOut)}</Text>}
          {result.groups.map((g) => (
            <View key={g.name} style={s.card}>
              <Text style={s.h3}>{`${g.name} (${g.photoIds.length})`}</Text>
              <PhotoStrip ids={g.photoIds} uris={p.uris} max={12} size={64} />
            </View>
          ))}
          {madeAlbums.length > 0 && <Button label="Undo albums" kind="ghost" onPress={undo} />}
          {madeAlbums.length === 0 && result.groups.some((g) => g.name !== NOT_SURE) && (
            <Button label="Create these albums" onPress={makeAlbums} />
          )}
          <Text style={s.small}>Photos in "Not sure" are left where they are.</Text>
        </View>
      )}
    </ScrollView>
  );
}
