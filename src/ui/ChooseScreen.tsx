import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { chosenText, isReady, lastDays, scanText, setDay, type Choice, type Days, type Found } from "../core/choice";
import { photoAlbums, type AlbumInfo } from "../device/scan";
import { Button, Link } from "./Button";
import { Calendar } from "./Calendar";
import { Icon } from "./Icon";
import { Row, Screen, Segments, Working, type Work } from "./Screen";
import { colors, s } from "./theme";

const KINDS = [
  { value: "dates", label: "Dates" },
  { value: "albums", label: "Albums" },
  { value: "picked", label: "One by one" },
] as const;
type Kind = (typeof KINDS)[number]["value"];
const START: Record<Kind, () => Choice> = {
  dates: () => ({ kind: "dates", ...lastDays(30, Date.now()) }),
  albums: () => ({ kind: "albums", ids: [] }),
  picked: () => ({ kind: "picked", ids: [] }),
};
const PRESETS: [label: string, days: number][] = [["Last 7 days", 7], ["Last 30 days", 30], ["Last year", 365]];

interface Props {
  choice: Choice;
  onChoice(choice: Choice): void;
  onPick(): void;
  /** Null until they are counted. */
  found: Found | null;
  msPerPhoto: number;
  work: Work | null;
  someOnly: boolean;
  onSelectMore(): void;
  onScan(): void;
  onStop(): void;
  onBack(): void;
}

/** Which photos to scan. Nothing else is opened, sorted or suggested for removal. */
export function ChooseScreen(p: Props) {
  const { choice } = p;
  const kind: Kind = choice.kind === "all" ? "dates" : choice.kind;
  const ready = isReady(choice);
  const label = p.found?.count ? `Scan ${p.found.count} photo${p.found.count === 1 ? "" : "s"}` : "Scan these photos";
  return (
    <Screen
      title="Choose photos"
      onBack={p.onBack}
      foot={
        p.work ? (
          <Working work={p.work} onStop={p.onStop} />
        ) : (
          <>
            {ready && p.found && <Text style={s.small}>{scanText(p.found, p.msPerPhoto)}</Text>}
            <Button label={label} onPress={p.onScan} disabled={!ready || p.found?.count === 0} />
          </>
        )
      }
    >
      <View style={[{ gap: 16 }, p.work && s.buttonDisabled]} pointerEvents={p.work ? "none" : "auto"}>
        <Segments options={[...KINDS]} value={kind} onChange={(k) => p.onChoice(START[k]())} />
        {choice.kind === "dates" && <Dates days={choice} onDays={(days) => p.onChoice({ kind: "dates", ...days })} presets={PRESETS} />}
        {choice.kind === "albums" && <Albums ids={choice.ids} onIds={(ids) => p.onChoice({ kind: "albums", ids })} />}
        {choice.kind === "picked" && <Row icon="pick" title={choice.ids.length ? "Change picked photos" : "Pick photos"} text={chosenText(choice)} onPress={p.onPick} />}
        {p.someOnly && (
          <View>
            <Text style={s.small}>Android shows this app only the photos you selected.</Text>
            <Link label="Select more photos" onPress={p.onSelectMore} />
          </View>
        )}
      </View>
    </Screen>
  );
}

const dayText = (day: string) => day.split("-").reverse().join("/");

export function Dates({ days, onDays, presets = [] }: { days: Days; onDays(days: Days): void; presets?: typeof PRESETS }) {
  const [open, setOpen] = useState<keyof Days | null>(null);
  const field = (label: string, end: keyof Days) => (
    <Pressable
      style={[s.input, { flex: 1, borderWidth: 2, borderColor: open === end ? colors.brand : colors.soft }]}
      onPress={() => setOpen(open === end ? null : end)}
      accessibilityRole="button"
      accessibilityLabel={`${label} ${dayText(days[end])}`}
      accessibilityState={{ expanded: open === end }}
    >
      <Text style={s.small}>{label}</Text>
      <Text style={s.h3}>{dayText(days[end])}</Text>
    </Pressable>
  );
  return (
    <View style={{ gap: 12 }}>
      <View style={s.row}>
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
      {presets.length > 0 && (
        <View style={s.wrap}>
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
      )}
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
    <View>
      {albums.map((a) => {
        const on = ids.includes(a.id);
        return (
          <Pressable
            key={a.id}
            onPress={() => onIds(on ? ids.filter((id) => id !== a.id) : [...ids, a.id])}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on }}
            accessibilityLabel={`${a.title}, ${a.count} photos`}
            style={[s.row, { minHeight: 56, gap: 16 }]}
          >
            <Tick on={on} />
            <Text style={[s.h3, { flex: 1 }]} numberOfLines={1}>{a.title}</Text>
            <Text style={s.small}>{a.count}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** The one look of "ticked" in the whole app. */
export function Tick({ on, danger }: { on: boolean; danger?: boolean }) {
  const color = danger ? colors.danger : colors.brand;
  return (
    <View style={{ width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: on ? "#fff" : colors.muted, backgroundColor: on ? color : "rgba(255,255,255,0.85)", alignItems: "center", justifyContent: "center" }}>
      {on && <Icon name="check" size={18} color="#fff" />}
    </View>
  );
}
