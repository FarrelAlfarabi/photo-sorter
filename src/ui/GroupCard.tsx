import { useState } from "react";
import { Image, Pressable, Text, View } from "react-native";
import type { Group } from "../core/groups";
import { colors, s } from "./theme";

const FEW = 12;

interface Props {
  group: Group;
  uris: Record<string, string>;
  /** The photo being moved, if any. */
  picked: string | null;
  /** Leave out when photos cannot be moved. */
  onPick?(id: string): void;
}

/** One sorted group. Shows a few photos first, all of them on request. */
export function GroupCard({ group, uris, picked, onPick }: Props) {
  const [all, setAll] = useState(false);
  const ids = all ? group.photoIds : group.photoIds.slice(0, FEW);
  return (
    <View style={s.card}>
      <Text style={s.h3}>{`${group.name} (${group.photoIds.length})`}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 4 }}>
        {ids.map((id, i) => (
          <Pressable
            key={id}
            onPress={onPick && (() => onPick(id))}
            disabled={!onPick}
            accessibilityRole="button"
            accessibilityLabel={`${group.name} photo ${i + 1}`}
            accessibilityState={{ selected: id === picked }}
          >
            <Image
              source={{ uri: uris[id] }}
              resizeMethod="resize"
              style={{
                width: 72,
                height: 72,
                borderRadius: 6,
                backgroundColor: colors.line,
                borderWidth: id === picked ? 4 : 0,
                borderColor: colors.brand,
              }}
            />
          </Pressable>
        ))}
      </View>
      {group.photoIds.length > FEW && (
        <Pressable onPress={() => setAll(!all)} accessibilityRole="button">
          <Text style={s.back}>{all ? "Show fewer" : `Show all ${group.photoIds.length}`}</Text>
        </Pressable>
      )}
    </View>
  );
}
