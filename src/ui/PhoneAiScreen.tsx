import { useMemo, useState } from "react";
import { Pressable, ScrollView, Share, Text, TextInput, View } from "react-native";
import type { Choice } from "../core/choice";
import type { Group } from "../core/groups";
import { chosenPhotos, phoneModel } from "../device/phoneModel";
import { askAccess } from "../device/scan";
import { createPhoneSorter } from "../phoneAi/runSort";
import { speedReport } from "../phoneAi/speed";
import { Button } from "./Button";
import { PhotoStrip } from "./PhotoStrip";
import { s } from "./theme";

const COUNTS = [20, 100, 300];
const EXAMPLES = ["food, beach, selfies", "food and drinks, mountains, city, animals", "orang, makanan, pantai"];

/** Test screen: sorts the chosen photos with the model inside the app and shows how long it took. */
export function PhoneAiScreen({ choice, onBack }: { choice: Choice; onBack(): void }) {
  const sorter = useMemo(() => (phoneModel ? createPhoneSorter(phoneModel, () => performance.now()) : null), []);
  const [request, setRequest] = useState(EXAMPLES[0]);
  const [count, setCount] = useState(100);
  const [working, setWorking] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ groups: Group[]; uris: Record<string, string>; report: string } | null>(null);

  async function run() {
    if (!sorter || !phoneModel) return;
    setError(null);
    setDone(null);
    setWorking("Starting the model...");
    try {
      if ((await askAccess()) === "none") throw new Error("Allow photo access so the app can read your photos on this phone.");
      const photos = await chosenPhotos(choice, count);
      const { groups, speed } = await sorter.sort(request, photos, (d, t) => {
        if (d % 5 === 0 || d === t) setWorking(`Reading photo ${d} of ${t}`);
      });
      setDone({ groups, uris: Object.fromEntries(photos.map((p) => [p.id, p.uri])), report: speedReport(phoneModel.phone, speed, groups) });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setWorking(null);
    }
  }

  return (
    <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
      <Pressable onPress={onBack} accessibilityRole="button">
        <Text style={s.back}>‹ Home</Text>
      </Pressable>
      <Text style={s.title}>Speed test</Text>
      <Text style={s.body}>Sorts the photos you chose on the first screen, newest first, and shows how long it took. For a battery number, unplug the phone first.</Text>
      {!sorter && <Text style={s.body}>The phone model is missing from this build. Install the Android test build.</Text>}

      <View style={s.card}>
        <Text style={s.h3}>Groups, in English or Indonesian</Text>
        <TextInput style={s.input} value={request} onChangeText={setRequest} placeholder="food, beach, selfies" maxLength={300} />
        <View style={s.row}>
          {EXAMPLES.map((ex) => (
            <Pressable key={ex} style={s.chip} onPress={() => setRequest(ex)} accessibilityRole="button">
              <Text style={s.chipText}>{ex}</Text>
            </Pressable>
          ))}
        </View>
        <Text style={s.h3}>How many photos</Text>
        <View style={s.row}>
          {COUNTS.map((n) => (
            <Pressable key={n} style={[s.chip, n === count && s.button]} onPress={() => setCount(n)} accessibilityRole="button" accessibilityState={{ selected: n === count }}>
              <Text style={n === count ? s.buttonText : s.chipText}>{n}</Text>
            </Pressable>
          ))}
        </View>
        <Button label={working ?? "Sort on this phone"} onPress={run} disabled={!sorter || working !== null || !request.trim()} />
        {error && <Text style={s.body}>{error}</Text>}
      </View>

      {done && (
        <>
          <View style={s.card}>
            <Text style={s.h2}>Speed</Text>
            <Text style={s.body} selectable>{done.report}</Text>
            <Text style={s.small}>Sorting again reuses photos already read, so time per photo is only for new ones. Close and reopen the app for a fresh speed test.</Text>
            <Button label="Share these numbers" kind="ghost" onPress={() => Share.share({ message: done.report })} />
          </View>
          {done.groups.map((g) => (
            <View key={g.name} style={s.card}>
              <Text style={s.h3}>{`${g.name} (${g.photoIds.length})`}</Text>
              <PhotoStrip ids={g.photoIds} uris={done.uris} max={60} size={72} />
            </View>
          ))}
        </>
      )}
    </ScrollView>
  );
}
