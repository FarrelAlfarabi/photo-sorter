import { Pressable, Text } from "react-native";
import { s } from "./theme";

export function Button(props: { label: string; onPress(): void; kind?: "main" | "ghost" | "danger"; disabled?: boolean }) {
  const kind = props.kind ?? "main";
  return (
    <Pressable
      accessibilityRole="button"
      onPress={props.onPress}
      disabled={props.disabled}
      style={[s.button, kind === "ghost" && s.buttonGhost, kind === "danger" && s.buttonDanger, props.disabled && s.buttonDisabled]}
    >
      <Text style={kind === "ghost" ? s.buttonGhostText : s.buttonText}>{props.label}</Text>
    </Pressable>
  );
}
