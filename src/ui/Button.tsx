import { Pressable, Text } from "react-native";
import { s } from "./theme";

export function Button(props: { label: string; onPress(): void; kind?: "main" | "ghost" | "danger"; disabled?: boolean }) {
  const kind = props.kind ?? "main";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: props.disabled }}
      onPress={props.onPress}
      disabled={props.disabled}
      style={({ pressed }) => [s.button, kind === "ghost" && s.buttonGhost, kind === "danger" && s.buttonDanger, pressed && { opacity: 0.75 }, props.disabled && s.buttonDisabled]}
    >
      <Text style={kind === "ghost" ? s.buttonGhostText : s.buttonText}>{props.label}</Text>
    </Pressable>
  );
}

/** A small action in words. The area to tap is bigger than the text. */
export function Link({ label, says, onPress, disabled }: { label: string; says?: string; onPress(): void; disabled?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={says} style={({ pressed }) => [{ minHeight: 48, justifyContent: "center" }, (pressed || disabled) && { opacity: 0.5 }]}>
      <Text style={s.link}>{label}</Text>
    </Pressable>
  );
}
