import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { momentTitle, type Moment } from "../core/moments";
import { Button } from "./Button";
import { PhotoStrip } from "./PhotoStrip";
import { s } from "./theme";

export type MomentCard = Moment & { name?: string };
const AT_FIRST = 5;

interface Props {
  /** Null while the dates are being read. */
  moments: MomentCard[] | null;
  hidden: number;
  disabled: boolean;
  onOpen(moment: MomentCard): void;
  onShowHidden(): void;
}

export function MomentsCard({ moments, hidden, disabled, onOpen, onShowHidden }: Props) {
  const [shown, setShown] = useState(AT_FIRST);
  return (
    <View style={s.card}>
      <Text style={s.h2}>Moments</Text>
      <Text style={s.small}>Days when you took far more photos than usual. A trip, a wedding, a birthday: tap one, name it and sort it.</Text>
      {!moments && <Text style={s.body}>Looking at the dates of your photos...</Text>}
      {moments?.length === 0 && <Text style={s.body}>No days stand out. Choose the dates yourself below.</Text>}
      {moments?.slice(0, shown).map((m) => (
        <Pressable
          key={`${m.from} ${m.to}`}
          onPress={() => onOpen(m)}
          disabled={disabled}
          accessibilityRole="button"
          accessibilityLabel={`${momentTitle(m)}, ${m.count} photos`}
          style={{ paddingVertical: 8, gap: 6 }}
        >
          <PhotoStrip ids={m.previews.map((x) => x.id)} uris={Object.fromEntries(m.previews.map((x) => [x.id, x.uri]))} />
          <Text style={s.h3}>{momentTitle(m)}</Text>
          <Text style={s.small}>
            {[m.name ? momentTitle({ from: m.from, to: m.to }) : "", `${m.count} photo${m.count === 1 ? "" : "s"}`, m.away ? "away from your usual area" : ""].filter(Boolean).join(" · ")}
          </Text>
        </Pressable>
      ))}
      {(moments?.length ?? 0) > shown && <Button label="Show more" kind="ghost" onPress={() => setShown(shown + 10)} />}
      {hidden > 0 && <Button label={`Suggest hidden ones again (${hidden})`} kind="ghost" onPress={onShowHidden} disabled={disabled} />}
      <Text style={s.small}>For this the app reads the date, and sometimes the place and time zone, of all your photos. It opens no pictures except the previews you see, and saves only the names and dates you choose.</Text>
    </View>
  );
}
