import { useMemo, useState } from "react";
import { Pressable, ScrollView, Share, Text, TextInput, View } from "react-native";
import { runJob } from "../app/job";
import { sortTrip } from "../app/sortTrip";
import type { CleanupPlan } from "../core/cleanup";
import type { PhotoMeta } from "../core/types";
import type { Group } from "../core/groups";
import { askNotifications, jobPhone } from "../device/jobPhone";
import { phoneModel } from "../device/phoneModel";
import { createPhoneSorter } from "../phoneAi/runSort";
import { speedReport } from "../phoneAi/speed";
import { Button } from "./Button";
import { PhotoStrip } from "./PhotoStrip";
import { s } from "./theme";

const COUNTS = [20, 100, 300];
const EXAMPLES = ["food, beach, selfies", "food and drinks, mountains, city, animals", "orang, makanan, pantai"];

interface Props {
  /** From the last scan, newest first. Empty before a scan. */
  photos: PhotoMeta[];
  cleanup: CleanupPlan;
  uris: Record<string, string>;
  onBack(): void;
  /** Goes to the first screen and starts a scan. */
  onScan(): void;
}

/** Test screen: the same sort as everywhere else, with a clock on it. */
export function PhoneAiScreen({ photos, cleanup, uris, onBack, onScan }: Props) {
  const sorter = useMemo(() => (phoneModel ? createPhoneSorter(phoneModel, () => performance.now()) : null), []);
  const [request, setRequest] = useState(EXAMPLES[0]);
  const [count, setCount] = useState(100);
  const [working, setWorking] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ groups: Group[]; report: string } | null>(null);

  async function run() {
    if (!sorter || !phoneModel) return;
    setError(null);
    setDone(null);
    setWorking("Starting the model...");
    try {
      const junk = new Set(cleanup.cuts.map((c) => c.id));
      const chosen = photos.filter((p) => !junk.has(p.id)).slice(0, count);
      await askNotifications();
      const job = {
        title: "Speed test",
        doneTitle: "Speed test finished",
        doneText: () => "Open the app to see the numbers.",
        onProgress: (d: number, t: number) => setWorking(`Reading photo ${d} of ${t}`),
      };
      const { groups, speed } = await runJob(jobPhone, job, (onProgress) =>
        sortTrip({ request, photos: chosen, cleanup, uris, sorter, tzOffsetMinutes: 0, onProgress }),
      );
      if (!speed) throw new Error("That sort only needs the clock, not the AI. Try food, beach, selfies.");
      setDone({ groups, report: speedReport(phoneModel.phone, speed, groups) });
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
      <Text style={s.body}>Sorts the photos from your last scan, newest first, and shows how long it took. This is only a test: it makes no albums and changes nothing in your gallery. Suggested junk is left out, as in a normal sort. For a battery number, unplug the phone and use 300 photos.</Text>
      {!sorter && <Text style={s.body}>The phone model is missing from this build. Install the Android test build.</Text>}

      {!photos.length && (
        <View style={s.card}>
          <Text style={s.body}>There is no scan to test with yet. The scan uses the dates on the first screen. Come back here when it is done.</Text>
          <Button label="Scan photos first" onPress={onScan} />
        </View>
      )}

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
            <Pressable key={n} style={[s.chip, n === count && s.chipOn]} onPress={() => setCount(n)} accessibilityRole="button" accessibilityState={{ selected: n === count }}>
              <Text style={n === count ? s.chipOnText : s.chipText}>{n}</Text>
            </Pressable>
          ))}
        </View>
        {photos.length > 0 && <Button label={working ?? "Sort on this phone"} onPress={run} disabled={!sorter || working !== null || !request.trim()} />}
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
              <PhotoStrip ids={g.photoIds} uris={uris} max={60} size={72} />
            </View>
          ))}
        </>
      )}
    </ScrollView>
  );
}
