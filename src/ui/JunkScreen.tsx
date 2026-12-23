import { useEffect, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { scanText, type Found } from "../core/choice";
import { countChosen } from "../device/scan";
import { Button } from "./Button";
import { s } from "./theme";

interface Props {
  msPerPhoto: number;
  progress: string | null;
  /** Android shows the app only the photos the user selected. */
  someOnly: boolean;
  onScan(): void;
  onStop(): void;
  onBack(): void;
}

/** Before the scan of the whole gallery. It only counts: photos are opened after a tap on the button. */
export function JunkScreen(p: Props) {
  const [found, setFound] = useState<Found | null>(null);
  useEffect(() => {
    countChosen({ kind: "all" }).then(setFound, () => {});
  }, []);
  return (
    <ScrollView contentContainerStyle={s.scroll}>
      <Pressable onPress={p.onBack} accessibilityRole="button">
        <Text style={s.back}>‹ Back</Text>
      </Pressable>
      <Text style={s.title}>Find junk</Text>
      <Text style={s.body}>Looks through your whole gallery for screenshots, blurry photos and duplicates. You see them by kind, with nothing ticked. You choose what goes to the trash.</Text>
      {p.someOnly && <Text style={s.body}>Android only lets this app see the photos you selected, so only those are scanned.</Text>}
      <Text style={s.body}>{found ? scanText({ ...found, guessedDates: 0 }, p.msPerPhoto) : "Counting your photos..."}</Text>
      {p.progress !== null ? (
        <>
          <Text style={[s.h3, { textAlign: "center" }]}>{p.progress}</Text>
          <Button label="Stop" kind="ghost" onPress={p.onStop} />
        </>
      ) : (
        <Button label="Scan all my photos" onPress={p.onScan} disabled={!found?.count} />
      )}
      <View style={s.card}>
        <Text style={s.small}>You can use other apps while it scans. If you stop, you get the junk in the photos it already looked at, the newest first. Your last scan for sorting stays as it is.</Text>
      </View>
    </ScrollView>
  );
}
