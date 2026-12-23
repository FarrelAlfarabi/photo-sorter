import { useMemo, useState } from "react";
import { Image, ScrollView, Text, TextInput, View } from "react-native";
import { scanText, type Days } from "../core/choice";
import { momentTitle, photosIn, spread, type Shot } from "../core/moments";
import { Button, Link } from "./Button";
import { Dates } from "./ChooseScreen";
import { Screen, Working, type Work } from "./Screen";
import { s, SIDE } from "./theme";

interface Props {
  moment: Days & { name?: string; away: boolean };
  shots: Shot[];
  msPerPhoto: number;
  work: Work | null;
  onStart(days: Days, name: string): void;
  onStop(): void;
  onHide(): void;
  onBack(): void;
}

/** The user decides what a busy period was: right dates, own name. */
export function MomentScreen(p: Props) {
  const [days, setDays] = useState<Days>({ from: p.moment.from, to: p.moment.to });
  const [name, setName] = useState(p.moment.name ?? "");
  const inside = useMemo(() => photosIn(p.shots, days), [p.shots, days]);
  const previews = useMemo(() => spread(inside, 12), [inside]);

  return (
    <Screen
      title={momentTitle({ ...days, name })}
      onBack={p.onBack}
      foot={
        p.work ? (
          <Working work={p.work} onStop={p.onStop} />
        ) : (
          <>
            <Text style={s.small}>{scanText({ count: inside.length, guessedDates: inside.filter((x) => x.roughTime).length }, p.msPerPhoto)}</Text>
            <Button label="Scan and sort" onPress={() => p.onStart(days, name.trim())} disabled={!inside.length} />
          </>
        )
      }
    >
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -SIDE }} contentContainerStyle={[s.row, { paddingHorizontal: SIDE }]}>
        {previews.map((x) => (
          <Image key={x.id} source={{ uri: x.uri }} resizeMethod="resize" style={[s.photo, { width: 120, height: 120 }]} />
        ))}
      </ScrollView>
      <View style={[{ gap: 24 }, p.work && s.buttonDisabled]} pointerEvents={p.work ? "none" : "auto"}>
        <View style={{ gap: 8 }}>
          <Text style={s.h3}>What was this?</Text>
          <TextInput style={s.input} value={name} onChangeText={setName} placeholder="e.g. Hong Kong" maxLength={40} accessibilityLabel="Name" />
          <Text style={s.small}>The name goes on your albums. Leave it empty to use the dates.</Text>
        </View>
        <View style={{ gap: 8 }}>
          <Text style={s.h3}>Are the dates right?</Text>
          <Dates days={days} onDays={setDays} />
        </View>
        <Link label="Do not suggest this again" onPress={p.onHide} />
      </View>
    </Screen>
  );
}
