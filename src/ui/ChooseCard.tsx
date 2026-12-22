import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { chosenText, RECENT, type Choice } from "../core/choice";
import { photoAlbums, type AlbumInfo } from "../device/scan";
import { Button } from "./Button";
import { Calendar } from "./Calendar";
import { s } from "./theme";

const KINDS: { label: string; start: Choice }[] = [
  { label: "Recent", start: RECENT },
  { label: "Dates", start: { kind: "dates" } },
  { label: "Albums", start: { kind: "albums", ids: [] } },
  { label: "Pick photos", start: { kind: "picked", ids: [] } },
];

interface Props {
  choice: Choice;
  onChoice(choice: Choice): void;
  onPick(): void;
  recentLimit: number;
  disabled: boolean;
}

export function ChooseCard({ choice, onChoice, onPick, recentLimit, disabled }: Props) {
  return (
    <View style={[s.card, disabled && s.buttonDisabled]} pointerEvents={disabled ? "none" : "auto"}>
      <Text style={s.h3}>Which photos?</Text>
      <View style={s.row}>
        {KINDS.map(({ label, start }) => {
          const on = start.kind === choice.kind;
          return (
            <Pressable
              key={label}
              style={[s.chip, on && s.chipOn]}
              onPress={() => !on && onChoice(start)}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
            >
              <Text style={on ? s.chipOnText : s.chipText}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={s.body}>{chosenText(choice, recentLimit)}</Text>
      {choice.kind === "dates" && <Calendar days={choice} onDays={(days) => onChoice({ kind: "dates", ...days })} />}
      {choice.kind === "albums" && <Albums ids={choice.ids} onIds={(ids) => onChoice({ kind: "albums", ids })} />}
      {choice.kind === "picked" && <Button label={choice.ids.length ? "Change picked photos" : "Pick photos"} kind="ghost" onPress={onPick} />}
      <Text style={s.small}>Photos you do not choose are not scanned, sorted or suggested for removal.</Text>
    </View>
  );
}

function Albums({ ids, onIds }: { ids: string[]; onIds(ids: string[]): void }) {
  const [albums, setAlbums] = useState<AlbumInfo[] | null>(null);
  useEffect(() => {
    photoAlbums().then(setAlbums, () => setAlbums([]));
  }, []);
  if (!albums) return <Text style={s.small}>Looking for albums...</Text>;
  if (!albums.length) return <Text style={s.small}>No albums with photos found.</Text>;
  return (
    <View style={s.row}>
      {albums.map((a) => {
        const on = ids.includes(a.id);
        return (
          <Pressable
            key={a.id}
            style={[s.chip, on && s.chipOn]}
            onPress={() => onIds(on ? ids.filter((id) => id !== a.id) : [...ids, a.id])}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on }}
          >
            <Text style={on ? s.chipOnText : s.chipText}>{`${a.title} (${a.count})`}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
