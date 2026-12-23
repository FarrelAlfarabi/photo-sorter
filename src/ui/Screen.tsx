import type { ReactNode } from "react";
import { ActivityIndicator, Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Icon, type IconName } from "./Icon";
import { bottomSpace, colors, s, SIDE } from "./theme";

/** The same top on every screen: back, the name of the screen, and at most one action. */
export function TopBar({ title, onBack, right, light }: { title: string; onBack(): void; right?: ReactNode; light?: boolean }) {
  return (
    <View style={styles.top}>
      <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel="Back" style={styles.back}>
        <Icon name="back" color={light ? "#fff" : colors.ink} />
      </Pressable>
      <Text style={[s.h2, { flex: 1 }, light && { color: "#fff" }]} numberOfLines={1} accessibilityRole="header">{title}</Text>
      {right}
    </View>
  );
}

/** One step: what it is at the top, the content, and the main button always in reach at the bottom. */
export function Screen(p: { title: string; onBack(): void; right?: ReactNode; foot?: ReactNode; children: ReactNode }) {
  return (
    <View style={{ flex: 1 }}>
      <TopBar title={p.title} onBack={p.onBack} right={p.right} />
      <ScrollView contentContainerStyle={[styles.body, !p.foot && { paddingBottom: bottomSpace() + 24 }]} keyboardShouldPersistTaps="handled">
        {p.children}
      </ScrollView>
      {p.foot && <Foot>{p.foot}</Foot>}
    </View>
  );
}

/** `above` is set when something of the app is below it, so it need not stay clear of Android's buttons. */
export function Foot({ children, above }: { children: ReactNode; above?: boolean }) {
  return <View style={[styles.foot, { paddingBottom: above ? 12 : bottomSpace() + 12 }]}>{children}</View>;
}

interface RowProps {
  icon?: IconName;
  /** A photo in place of the icon. */
  uri?: string;
  title: string;
  text?: string;
  onPress?(): void;
  /** Shown at the end. An arrow when the row opens something and nothing is given. */
  end?: ReactNode;
  disabled?: boolean;
}

/** One thing in a list. */
export function Row({ icon, uri, title, text, onPress, end, disabled }: RowProps) {
  const inside = (
    <>
      {uri ? <Image source={{ uri }} resizeMethod="resize" style={[s.photo, styles.thumb]} /> : icon && <View style={styles.icon}><Icon name={icon} color={colors.brand} /></View>}
      <View style={{ flex: 1 }}>
        <Text style={s.h3}>{title}</Text>
        {text ? <Text style={s.small}>{text}</Text> : null}
      </View>
      {end ?? (onPress && <Icon name="next" color={colors.muted} />)}
    </>
  );
  if (!onPress) return <View style={styles.row}>{inside}</View>;
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" style={({ pressed }) => [styles.row, (pressed || disabled) && { opacity: 0.5 }]}>
      {inside}
    </Pressable>
  );
}

/** Two or three choices, one of them on. */
export function Segments<T extends string>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T; onChange(value: T): void }) {
  return (
    <View style={styles.segments} accessibilityRole="radiogroup">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} onPress={() => !on && onChange(o.value)} accessibilityRole="radio" accessibilityState={{ checked: on }} style={[styles.segment, on && styles.segmentOn]}>
            <Text style={on ? s.chipOnText : s.chipText}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A panel from the bottom for one decision. Tapping beside it closes it. */
export function Sheet({ title, onClose, children }: { title: string; onClose(): void; children: ReactNode }) {
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <Pressable style={styles.shade} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" />
      <View style={[styles.sheet, { paddingBottom: bottomSpace() + 16 }]}>
        <Text style={s.h2} accessibilityRole="header">{title}</Text>
        {children}
      </View>
    </Modal>
  );
}

export interface Work {
  text: string;
  done?: number;
  total?: number;
}

/** Long work, the same look everywhere. */
export function Working({ work, onStop }: { work: Work; onStop?(): void }) {
  const share = work.total ? (work.done ?? 0) / work.total : 0;
  return (
    <View style={styles.working}>
      <View style={s.row}>
        {!work.total && <ActivityIndicator color={colors.brand} />}
        <Text style={[s.h3, { flex: 1 }]} accessibilityLiveRegion="polite">{work.text}</Text>
        {onStop && (
          <Pressable onPress={onStop} accessibilityRole="button" hitSlop={12} style={{ minHeight: 48, justifyContent: "center" }}>
            <Text style={s.link}>Stop</Text>
          </Pressable>
        )}
      </View>
      {work.total ? (
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${Math.round(share * 100)}%` }]} />
        </View>
      ) : null}
      <Text style={s.small}>You can use other apps meanwhile.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { minHeight: 56, flexDirection: "row", alignItems: "center", paddingRight: SIDE, paddingLeft: 4 },
  back: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  body: { paddingHorizontal: SIDE, paddingTop: 8, paddingBottom: 24, gap: 16 },
  foot: { paddingHorizontal: SIDE, paddingTop: 12, gap: 8, borderTopWidth: 1, borderColor: colors.line, backgroundColor: colors.bg },
  row: { minHeight: 64, flexDirection: "row", alignItems: "center", gap: 16, paddingVertical: 8 },
  icon: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.brandSoft, alignItems: "center", justifyContent: "center" },
  thumb: { width: 56, height: 56 },
  segments: { flexDirection: "row", backgroundColor: colors.soft, borderRadius: 24, padding: 2 },
  segment: { flex: 1, minHeight: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  segmentOn: { backgroundColor: colors.brand },
  shade: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)" },
  sheet: { backgroundColor: colors.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, gap: 16, marginTop: -24 },
  working: { backgroundColor: colors.soft, borderRadius: 16, padding: 16, gap: 8 },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.line, overflow: "hidden" },
  fill: { height: 8, borderRadius: 4, backgroundColor: colors.brand },
});
