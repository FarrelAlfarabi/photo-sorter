import { Pressable, StyleSheet, Text, View } from "react-native";
import { Icon, type IconName } from "./Icon";
import { bottomSpace, colors } from "./theme";

export type Tab = "sort" | "clean" | "more";
const TABS: { tab: Tab; label: string; icon: IconName }[] = [
  { tab: "sort", label: "Sort", icon: "photos" },
  { tab: "clean", label: "Clean up", icon: "clean" },
  { tab: "more", label: "More", icon: "more" },
];

export function TabBar({ tab, onTab }: { tab: Tab; onTab(tab: Tab): void }) {
  return (
    <View style={[styles.bar, { paddingBottom: bottomSpace() }]} accessibilityRole="tablist">
      {TABS.map((t) => {
        const on = t.tab === tab;
        return (
          <Pressable key={t.tab} onPress={() => onTab(t.tab)} accessibilityRole="tab" accessibilityState={{ selected: on }} style={styles.tab}>
            <View style={[styles.pill, on && { backgroundColor: colors.brandSoft }]}>
              <Icon name={t.icon} color={on ? colors.brand : colors.muted} />
            </View>
            <Text style={[styles.label, { color: on ? colors.brand : colors.muted }]}>{t.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", borderTopWidth: 1, borderColor: colors.line, backgroundColor: colors.bg },
  tab: { flex: 1, minHeight: 68, alignItems: "center", justifyContent: "center", gap: 4 },
  pill: { width: 64, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  label: { fontSize: 13, fontWeight: "600" },
});
