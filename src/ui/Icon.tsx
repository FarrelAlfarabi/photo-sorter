import { Text } from "react-native";
import { colors } from "./theme";

/** The few pictures of Material Design Icons that the app uses. The font is in modules/phone-ai, see its README to add one. */
const GLYPHS = {
  back: 0xf004d,
  photos: 0xf02ef,
  clean: 0xf00e2,
  more: 0xf0b8d,
  check: 0xf012c,
  next: 0xf0142,
  calendar: 0xf0679,
  pick: 0xf0741,
  trash: 0xf0a7a,
  copy: 0xf018f,
  move: 0xf1246,
  undo: 0xf054d,
  close: 0xf0156,
  full: 0xf0293,
  screenshot: 0xf0a35,
  blurry: 0xf00b5,
  duplicate: 0xf02f9,
  sparkle: 0xf0674,
  learn: 0xf1180,
  speed: 0xf04c5,
  lock: 0xf0ccc,
  view: 0xf0616,
  folder: 0xf024f,
  unsure: 0xf0625,
} as const;

export type IconName = keyof typeof GLYPHS;

/** Only decoration: the button around it says what it does. */
export function Icon({ name, size = 24, color = colors.ink }: { name: IconName; size?: number; color?: string }) {
  return (
    <Text allowFontScaling={false} accessible={false} importantForAccessibility="no" style={{ fontFamily: "icons", fontSize: size, lineHeight: size, width: size, color, textAlign: "center" }}>
      {String.fromCodePoint(GLYPHS[name])}
    </Text>
  );
}
