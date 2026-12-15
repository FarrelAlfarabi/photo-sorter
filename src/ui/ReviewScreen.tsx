import { Pressable, ScrollView, Text, View } from "react-native";
import type { CleanupPlan, CutReason } from "../core/cleanup";
import { Button } from "./Button";
import { PhotoStrip } from "./PhotoStrip";
import { s } from "./theme";

const LABEL: Record<CutReason, string> = { blurry: "Blurry", screenshot: "Screenshots", duplicate: "Duplicates (best shot kept)" };

// The user's photos are on screen: no ads here.
export function ReviewScreen(p: { plan: CleanupPlan; uris: Record<string, string>; onBack(): void; onRemove(): void }) {
  const reasons: CutReason[] = ["blurry", "screenshot", "duplicate"];
  return (
    <ScrollView contentContainerStyle={s.scroll}>
      <Pressable onPress={p.onBack} accessibilityRole="button">
        <Text style={s.back}>‹ Back</Text>
      </Pressable>
      <Text style={s.title}>Suggested junk</Text>
      <Text style={s.body}>Check these before removing. Android will ask you to confirm too.</Text>
      {reasons.map((r) => {
        const ids = p.plan.cuts.filter((c) => c.reason === r).map((c) => c.id);
        if (!ids.length) return null;
        return (
          <View key={r} style={s.card}>
            <Text style={s.h3}>{`${LABEL[r]} (${ids.length})`}</Text>
            <PhotoStrip ids={ids} uris={p.uris} max={24} />
          </View>
        );
      })}
      <Button label={`Remove ${p.plan.cuts.length} photos`} kind="danger" onPress={p.onRemove} disabled={!p.plan.cuts.length} />
    </ScrollView>
  );
}
