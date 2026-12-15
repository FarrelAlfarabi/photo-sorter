import { Text, View } from "react-native";
import { consentText } from "../core/consent";
import { Button } from "./Button";
import { s } from "./theme";

export const AI_PROVIDER = "Google Gemini";

/** Shown before the first upload. Names the provider, what is sent, and how to turn it off. */
export function ConsentCard(p: { count: number; onAgree(): void; onDecline(): void }) {
  return (
    <View style={[s.card, { borderColor: "#0a6a5c" }]}>
      <Text style={s.h2}>Use AI to sort by content?</Text>
      <Text style={s.body}>{consentText(AI_PROVIDER)}</Text>
      <Text style={s.small}>{`This trip needs ${p.count} new photo descriptions.`}</Text>
      <Button label="Agree and continue" onPress={p.onAgree} />
      <Button label="Not now" kind="ghost" onPress={p.onDecline} />
    </View>
  );
}
