import { ScrollView, StyleSheet, Switch, Text } from "react-native";
import app from "../../app.json";
import { madeCount, type MadeAlbums } from "../app/madeAlbums";
import { shortList } from "../core/albums";
import { Link } from "./Button";
import { Row } from "./Screen";
import { colors, s, SIDE } from "./theme";

interface Props {
  busy: boolean;
  made: MadeAlbums | null;
  onUndoAlbums(made: MadeAlbums): void;
  findMoments: boolean;
  onFindMoments(on: boolean): void;
  hiddenMoments: number;
  onShowHidden(): void;
  learned: number;
  onForget(): void;
  /** Android shows the app only the photos the user selected. */
  someOnly: boolean;
  onSelectMore(): void;
  onSpeedTest(): void;
}

/** Everything that is not needed while sorting or cleaning up. */
export function MoreScreen(p: Props) {
  const photos = (n: number) => `${n} photo${n === 1 ? "" : "s"}`;
  return (
    <ScrollView contentContainerStyle={styles.body}>
      <Text style={[s.title, { marginBottom: 12 }]} accessibilityRole="header">More</Text>
      {p.made && (
        <Row icon="folder" title="Albums made last" text={`${shortList(p.made.names)}. ${photos(madeCount(p.made))}.`} end={<Link label="Undo" says="Undo these albums" onPress={() => p.onUndoAlbums(p.made!)} disabled={p.busy} />} />
      )}
      {p.someOnly && <Row icon="photos" title="Select more photos" text="Android shows this app only the photos you selected." onPress={p.onSelectMore} disabled={p.busy} />}
      <Row
        icon="calendar"
        title="Find moments"
        text="Checks the dates of your photos when you open the app. Saves only the names and dates you choose."
        end={<Switch value={p.findMoments} onValueChange={p.onFindMoments} disabled={p.busy} accessibilityLabel="Find moments" trackColor={{ true: colors.brand, false: colors.line }} thumbColor="#fff" />}
      />
      {p.hiddenMoments > 0 && <Row icon="undo" title={`Show ${p.hiddenMoments} hidden moment${p.hiddenMoments === 1 ? "" : "s"} again`} onPress={p.onShowHidden} disabled={p.busy} />}
      <Row
        icon="learn"
        title="What the app learned"
        text={p.learned ? `You moved ${photos(p.learned)} to another group. The next sort uses that.` : "When you move a photo to another group, the next sort uses that."}
        end={p.learned ? <Link label="Forget" says="Forget what it learned" onPress={p.onForget} disabled={p.busy} /> : <></>}
      />
      <Row icon="speed" title="Speed test" text="Measures the AI on this phone" onPress={p.onSpeedTest} disabled={p.busy} />
      <Row icon="lock" title="Private" text="Everything stays on this phone. The app cannot use the internet." />
      <Text style={[s.small, { marginTop: 12 }]}>{`Version ${app.expo.version}`}</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({ body: { paddingHorizontal: SIDE, paddingTop: 16, paddingBottom: 24, gap: 4 } });
