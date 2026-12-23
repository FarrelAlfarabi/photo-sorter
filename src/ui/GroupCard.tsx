import { Image, Pressable, Text, View } from "react-native";
import type { Group } from "../core/groups";
import { Button } from "./Button";
import { colors, s } from "./theme";

const FEW = 12;

interface Props {
  group: Group;
  uris: Record<string, string>;
  /** Opens the album: large at one photo, or the whole grid when null. */
  onOpen(index: number | null): void;
  /** Whether an album is made of it. Left out for groups that never become one. */
  tick?: { on: boolean; onToggle(): void };
  /** The album is in the gallery already. */
  made?: boolean;
}

/** One sorted group with its first photos. */
export function GroupCard({ group, uris, onOpen, tick, made }: Props) {
  return (
    <View style={s.card}>
      <View style={[s.row, { justifyContent: "space-between", flexWrap: "nowrap" }]}>
        <Text style={[s.h3, { flexShrink: 1 }]}>{`${group.name} (${group.photoIds.length})`}</Text>
        {made && <Text style={s.small}>In your gallery</Text>}
        {tick && !made && (
          <Pressable
            onPress={tick.onToggle}
            hitSlop={10}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: tick.on }}
            accessibilityLabel={`Create album ${group.name}`}
            style={[s.chip, tick.on && s.chipOn]}
          >
            <Text style={tick.on ? s.chipOnText : s.chipText}>{tick.on ? "✓ Create" : "Skipped"}</Text>
          </Pressable>
        )}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 4 }}>
        {group.photoIds.slice(0, FEW).map((id, i) => (
          <Pressable key={id} onPress={() => onOpen(i)} accessibilityRole="button" accessibilityLabel={`${group.name} photo ${i + 1}`}>
            <Image source={{ uri: uris[id] }} resizeMethod="resize" style={{ width: 72, height: 72, borderRadius: 6, backgroundColor: colors.line }} />
          </Pressable>
        ))}
      </View>
      {group.photoIds.length > 1 && <Button label={`View all ${group.photoIds.length} in ${group.name}`} kind="ghost" onPress={() => onOpen(null)} />}
    </View>
  );
}
