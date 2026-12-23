import { useMemo, useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { scanText, type Days } from "../core/choice";
import { momentTitle, photosIn, spread, type Shot } from "../core/moments";
import { Button } from "./Button";
import { Dates } from "./ChooseCard";
import { PhotoStrip } from "./PhotoStrip";
import { s } from "./theme";

interface Props {
  moment: Days & { name?: string; away: boolean };
  shots: Shot[];
  msPerPhoto: number;
  progress: string | null;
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
  const busy = p.progress !== null;

  return (
    <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
      <Pressable onPress={p.onBack} accessibilityRole="button">
        <Text style={s.back}>‹ Back</Text>
      </Pressable>
      <Text style={s.title}>{momentTitle({ ...days, name })}</Text>
      {p.moment.away && <Text style={s.small}>Away from your usual area.</Text>}
      <PhotoStrip ids={previews.map((x) => x.id)} uris={Object.fromEntries(previews.map((x) => [x.id, x.uri]))} size={72} />

      <View style={[s.card, busy && s.buttonDisabled]} pointerEvents={busy ? "none" : "auto"}>
        <Text style={s.h3}>What was this?</Text>
        <TextInput style={s.input} value={name} onChangeText={setName} placeholder="e.g. Hong Kong" maxLength={40} accessibilityLabel="Name" />
        <Text style={s.small}>The name goes on your albums, like "Hong Kong - Food". Leave it empty to use the dates.</Text>
        <Text style={s.h3}>Are the dates right?</Text>
        <Dates days={days} onDays={setDays} />
      </View>

      <Text style={s.body}>{scanText({ count: inside.length, guessedDates: inside.filter((x) => x.roughTime).length }, p.msPerPhoto)}</Text>
      {busy ? (
        <>
          <Text style={[s.h3, { textAlign: "center" }]}>{p.progress}</Text>
          <Button label="Stop" kind="ghost" onPress={p.onStop} />
        </>
      ) : (
        <>
          <Button label="Scan and sort" onPress={() => p.onStart(days, name.trim())} disabled={!inside.length} />
          <Text style={s.small}>This opens each photo on these days to look for blurry photos, screenshots and duplicates. Then you choose the groups. Nothing is removed until you confirm.</Text>
          <Button label="Do not suggest this" kind="ghost" onPress={p.onHide} />
        </>
      )}
    </ScrollView>
  );
}
