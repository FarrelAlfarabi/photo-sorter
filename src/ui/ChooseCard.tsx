import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { chosenText, lastDays, setDay, type Choice, type Days } from "../core/choice";
import { photoAlbums, type AlbumInfo } from "../device/scan";
import { Button } from "./Button";
import { Calendar } from "./Calendar";
import { colors, s } from "./theme";

const KINDS: { label: string; start(): Choice }[] = [
  { label: "By date", start: () => ({ kind: "dates", ...lastDays(30, Date.now()) }) },
  { label: "Albums", start: () => ({ kind: "albums", ids: [] }) },
  { label: "Pick by hand", start: () => ({ kind: "picked", ids: [] }) },
];
const PRESETS: [label: string, days: number][] = [["Last 7 days", 7], ["Last 30 days", 30], ["Last year", 365]];

interface Props {
  choice: Choice;
  onChoice(choice: Choice): void;
  onPick(): void;
  disabled: boolean;
}

export function ChooseCard({ choice, onChoice, onPick, disabled }: Props) {
  return (
    <View style={[s.card, disabled && s.buttonDisabled]} pointerEvents={disabled ? "none" : "auto"}>
      <Text style={s.h2}>Or choose photos yourself</Text>
      <View style={s.row}>
        {KINDS.map(({ label, start }) => {
          const on = start().kind === choice.kind;
          return (
            <Pressable
              key={label}
              style={[s.chip, on && s.chipOn]}
              onPress={() => !on && onChoice(start())}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
            >
              <Text style={on ? s.chipOnText : s.chipText}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
      {choice.kind !== "dates" && <Text style={s.body}>{chosenText(choice)}</Text>}
      {choice.kind === "dates" && <Dates days={choice} onDays={(days) => onChoice({ kind: "dates", ...days })} presets={PRESETS} />}
      {choice.kind === "albums" && <Albums ids={choice.ids} onIds={(ids) => onChoice({ kind: "albums", ids })} />}
      {choice.kind === "picked" && <Button label={choice.ids.length ? "Change picked photos" : "Pick photos"} kind="ghost" onPress={onPick} />}
      <Text style={s.small}>Photos you do not choose are not scanned, sorted or suggested for removal.</Text>
    </View>
  );
}

const dayText = (day: string) => day.split("-").reverse().join("/");

export function Dates({ days, onDays, presets = [] }: { days: Days; onDays(days: Days): void; presets?: typeof PRESETS }) {
  const [open, setOpen] = useState<keyof Days | null>(null);
  const field = (label: string, end: keyof Days) => (
    <Pressable
      style={[s.input, { flex: 1 }, open === end && { borderColor: colors.brand, borderWidth: 2 }]}
      onPress={() => setOpen(open === end ? null : end)}
      accessibilityRole="button"
    >
      <Text style={s.small}>{label}</Text>
      <Text style={s.h3}>{dayText(days[end])}</Text>
    </Pressable>
  );
  return (
    <>
      <View style={[s.row, { flexWrap: "nowrap" }]}>
        {field("From", "from")}
        {field("To", "to")}
      </View>
      {open && (
        <Calendar
          key={open}
          days={days}
          start={days[open]}
          onDay={(day) => {
            onDays(setDay(days, open, day));
            setOpen(null);
          }}
        />
      )}
      <View style={s.row}>
        {presets.map(([label, n]) => {
          const preset = lastDays(n, Date.now());
          const on = preset.from === days.from && preset.to === days.to;
          return (
            <Pressable key={label} style={[s.chip, on && s.chipOn]} onPress={() => onDays(preset)} accessibilityRole="button" accessibilityState={{ selected: on }}>
              <Text style={on ? s.chipOnText : s.chipText}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
    </>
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
