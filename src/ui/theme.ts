import { StatusBar, StyleSheet } from "react-native";

export const colors = {
  bg: "#f3f6f7",
  card: "#ffffff",
  ink: "#172125",
  muted: "#55656d",
  line: "#dde4e7",
  brand: "#0a6a5c",
  brandSoft: "#e1f1ee",
  danger: "#a3302a",
};

export const s = StyleSheet.create({
  // Android draws the app behind the clock and the navigation buttons. Keep both clear.
  root: { flex: 1, backgroundColor: colors.bg, paddingTop: StatusBar.currentHeight ?? 24 },
  scroll: { padding: 16, paddingTop: 28, paddingBottom: 96, gap: 12 },
  title: { fontSize: 28, fontWeight: "700", color: colors.ink },
  h2: { fontSize: 20, fontWeight: "700", color: colors.ink },
  h3: { fontSize: 16, fontWeight: "700", color: colors.ink, marginTop: 4 },
  body: { fontSize: 15, color: colors.muted, lineHeight: 21 },
  small: { fontSize: 13, color: colors.muted },
  card: { backgroundColor: colors.card, borderRadius: 10, padding: 16, gap: 8, borderWidth: 1, borderColor: colors.line },
  button: { backgroundColor: colors.brand, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 10, alignItems: "center" },
  buttonGhost: { backgroundColor: colors.brandSoft },
  buttonDanger: { backgroundColor: colors.danger },
  buttonDisabled: { opacity: 0.5 },
  buttonText: { color: "#fff", fontWeight: "600", fontSize: 16 },
  buttonGhostText: { color: colors.brand, fontWeight: "600", fontSize: 16 },
  input: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, borderRadius: 10, padding: 12, fontSize: 16, color: colors.ink },
  chip: { backgroundColor: colors.brandSoft, borderRadius: 99, paddingVertical: 6, paddingHorizontal: 12 },
  chipOn: { backgroundColor: colors.brand },
  chipOnText: { color: "#fff", fontWeight: "600" },
  chipText: { color: colors.brand, fontWeight: "600" },
  /** A bar at the bottom, clear of Android's navigation buttons. */
  foot: { padding: 16, paddingBottom: 64, borderTopWidth: 1, borderColor: colors.line, backgroundColor: colors.card },
  day: { width: "14.28%", height: 44, alignItems: "center", justifyContent: "center" },
  row: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  back: { color: colors.brand, fontSize: 16, fontWeight: "600" },
});
