import { StatusBar, StyleSheet } from "react-native";
import { phoneModel } from "../device/phoneModel";

/** The photos bring the colour. Green is only for what can be tapped, red only for the trash. */
export const colors = {
  bg: "#ffffff",
  soft: "#f1f4f4",
  ink: "#14201d",
  muted: "#54625e",
  line: "#dfe5e3",
  brand: "#0a6a5c",
  brandSoft: "#e1f1ee",
  danger: "#a3302a",
};

/** Space on the left and right of every screen. */
export const SIDE = 16;

/** Android draws the app behind its own buttons, so the bottom of each screen stays clear of them. */
export function bottomSpace(): number {
  known ??= phoneModel?.bottomBar() ?? null;
  return known ?? 48;
}
let known: number | null = null;

export const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, paddingTop: StatusBar.currentHeight ?? 24 },
  title: { fontSize: 28, lineHeight: 36, fontWeight: "700", color: colors.ink },
  h2: { fontSize: 20, lineHeight: 28, fontWeight: "700", color: colors.ink },
  h3: { fontSize: 16, lineHeight: 24, fontWeight: "700", color: colors.ink },
  body: { fontSize: 16, lineHeight: 24, color: colors.muted },
  small: { fontSize: 14, lineHeight: 20, color: colors.muted },
  button: { minHeight: 52, backgroundColor: colors.brand, paddingVertical: 12, paddingHorizontal: 20, borderRadius: 26, alignItems: "center", justifyContent: "center" },
  buttonGhost: { backgroundColor: colors.brandSoft },
  buttonDanger: { backgroundColor: colors.danger },
  buttonDisabled: { opacity: 0.45 },
  buttonText: { color: "#fff", fontWeight: "700", fontSize: 16 },
  buttonGhostText: { color: colors.brand, fontWeight: "700", fontSize: 16 },
  link: { color: colors.brand, fontSize: 16, lineHeight: 24, fontWeight: "700" },
  input: { minHeight: 52, backgroundColor: colors.soft, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 12, fontSize: 16, color: colors.ink },
  chip: { minHeight: 44, justifyContent: "center", backgroundColor: colors.soft, borderRadius: 22, paddingHorizontal: 16 },
  chipOn: { backgroundColor: colors.brand },
  chipOnText: { color: "#fff", fontSize: 15, fontWeight: "600" },
  chipText: { color: colors.ink, fontSize: 15, fontWeight: "600" },
  day: { width: "14.28%", height: 44, alignItems: "center", justifyContent: "center" },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  wrap: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  photo: { backgroundColor: colors.line, borderRadius: 12 },
});
