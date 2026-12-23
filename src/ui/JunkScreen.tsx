import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { scanText, type Found } from "../core/choice";
import { countChosen } from "../device/scan";
import { Button } from "./Button";
import { Foot, Row, Working, type Work } from "./Screen";
import { s, SIDE } from "./theme";

interface Props {
  msPerPhoto: number;
  work: Work | null;
  /** Android shows the app only the photos the user selected. */
  someOnly: boolean;
  onScan(): void;
  onStop(): void;
}

/** The second tab before a scan of the whole gallery. It only counts: photos are opened after a tap on the button. */
export function JunkScreen(p: Props) {
  const [found, setFound] = useState<Found | null>(null);
  useEffect(() => {
    countChosen({ kind: "all" }).then(setFound, () => {});
  }, []);
  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={styles.body}>
        <Text style={s.title} accessibilityRole="header">Clean up</Text>
        <Text style={s.body}>Finds junk in your whole gallery. You choose what goes to the trash.</Text>
        <View>
          <Row icon="screenshot" title="Screenshots" />
          <Row icon="blurry" title="Blurry photos" />
          <Row icon="duplicate" title="Duplicates" text="Shown next to the photo that stays" />
        </View>
        {p.someOnly && <Text style={s.small}>Android shows this app only the photos you selected, so only those are scanned.</Text>}
      </ScrollView>
      <Foot above>
        {p.work ? (
          <>
            <Working work={p.work} onStop={p.onStop} />
            <Text style={s.small}>If you stop, you still see the junk found so far.</Text>
          </>
        ) : (
          <>
            <Text style={s.small}>{found ? scanText({ ...found, guessedDates: 0 }, p.msPerPhoto) : "Counting your photos..."}</Text>
            <Button label="Scan all my photos" onPress={p.onScan} disabled={!found?.count} />
          </>
        )}
      </Foot>
    </View>
  );
}

const styles = StyleSheet.create({ body: { paddingHorizontal: SIDE, paddingTop: 16, paddingBottom: 24, gap: 16 } });
