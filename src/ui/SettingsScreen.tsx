import { Alert, Pressable, ScrollView, Text, View } from "react-native";
import type { UsageInfo } from "../ai/client";
import { CONSENT_VERSION, canUpload, consentText, type Consent } from "../core/consent";
import { descriptionCache, saveConsent } from "../device/storage";
import { Button } from "./Button";
import { AI_PROVIDER } from "./ConsentCard";
import { s } from "./theme";

interface Props {
  consent: Consent | null;
  usage: UsageInfo | null;
  isDemo: boolean;
  onConsent(c: Consent): void;
  onBack(): void;
}

// No photos here: ads would be allowed, but settings stay ad free on purpose.
export function SettingsScreen(p: Props) {
  const on = canUpload(p.consent);

  async function toggle() {
    const c = { version: CONSENT_VERSION, agreed: !on };
    await saveConsent(c);
    p.onConsent(c);
  }

  async function clear() {
    await descriptionCache.clear();
    Alert.alert("Cleared", "Saved photo descriptions were deleted from this phone.");
  }

  return (
    <ScrollView contentContainerStyle={s.scroll}>
      <Pressable onPress={p.onBack} accessibilityRole="button">
        <Text style={s.back}>‹ Back</Text>
      </Pressable>
      <Text style={s.title}>Settings</Text>

      <View style={s.card}>
        <Text style={s.h3}>AI sorting</Text>
        <Text style={s.body}>{on ? "On. Small previews are sent when you sort by content." : "Off. Nothing is uploaded."}</Text>
        <Button label={on ? "Turn off AI sorting" : "Turn on AI sorting"} kind="ghost" onPress={toggle} />
        <Text style={s.small}>{consentText(AI_PROVIDER)}</Text>
      </View>

      <View style={s.card}>
        <Text style={s.h3}>Your AI photos</Text>
        {p.isDemo && <Text style={s.body}>Demo mode: no server is set up, so there is no limit and no real AI.</Text>}
        {!p.isDemo && p.usage && (
          <Text style={s.body}>{`${p.usage.freeLeft} free this month · ${p.usage.packPhotosLeft} from trip packs`}</Text>
        )}
        <Button
          label="Buy a trip pack ($2.99, 2,000 photos, no ads)"
          onPress={() => Alert.alert("Coming soon", "Trip packs need Google Play billing, which is not set up yet.")}
        />
      </View>

      <View style={s.card}>
        <Text style={s.h3}>Privacy</Text>
        <Text style={s.body}>Ads are non-personalized and never see your photos, descriptions or places.</Text>
        <Button label="Delete saved descriptions" kind="danger" onPress={clear} />
      </View>
    </ScrollView>
  );
}
