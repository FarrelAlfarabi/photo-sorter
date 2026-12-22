import { Pressable, Text, View } from "react-native";
import { hasGroup, READY_GROUPS, toggleGroup } from "../phoneAi/describe";
import { s } from "./theme";

/** Tap to add a tested group to the request, tap again to take it out. */
export function GroupButtons({ request, onChange }: { request: string; onChange(request: string): void }) {
  return (
    <View style={s.row}>
      {READY_GROUPS.map((g) => {
        const on = hasGroup(request, g);
        return (
          <Pressable
            key={g}
            style={[s.chip, on && s.chipOn]}
            onPress={() => onChange(toggleGroup(request, g))}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
          >
            <Text style={on ? s.chipOnText : s.chipText}>{g}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
