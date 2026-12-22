import { useState } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { AiLimitError, AiRateLimitError, type AiClient } from "../ai/client";
import { leftOutText, sortTrip, type SortTripResult } from "../app/sortTrip";
import { albumPlan } from "../core/albums";
import type { CleanupPlan } from "../core/cleanup";
import { CONSENT_VERSION, type Consent } from "../core/consent";
import { NOT_SURE } from "../core/localSort";
import type { PhotoMeta } from "../core/types";
import { AdBanner } from "../device/AdBanner";
import { createAlbums, makePreview, removeAlbums } from "../device/scan";
import { descriptionCache, saveConsent } from "../device/storage";
import { Button } from "./Button";
import { ConsentCard } from "./ConsentCard";
import { PhotoStrip } from "./PhotoStrip";
import { s } from "./theme";

const EXAMPLES = ["Food, views, selfies", "By day", "People, places, food", "Outfits, buildings, nature"];

interface Props {
  title: string;
  photos: PhotoMeta[];
  cleanup: CleanupPlan;
  uris: Record<string, string>;
  client: AiClient;
  consent: Consent | null;
  adsOff: boolean;
  tz: number;
  onConsent(c: Consent): void;
  onUsageChanged(): void;
  onBack(): void;
}

type Done = Extract<SortTripResult, { kind: "done" }>;

export function TripScreen(p: Props) {
  const [request, setRequest] = useState("");
  const [working, setWorking] = useState<string | null>(null);
  const [askConsent, setAskConsent] = useState<number | null>(null);
  const [result, setResult] = useState<Done | null>(null);
  const [madeAlbums, setMadeAlbums] = useState<string[]>([]);

  async function run(consent: Consent | null = p.consent) {
    if (!request.trim()) return;
    setResult(null);
    setMadeAlbums([]);
    setWorking("Getting ready...");
    try {
      const out = await sortTrip({
        request,
        photos: p.photos,
        cleanup: p.cleanup,
        cache: descriptionCache,
        client: p.client,
        loadPreview: makePreview,
        consent,
        tzOffsetMinutes: p.tz,
        onProgress: (d, t) => setWorking(`Describing photo ${d} of ${t}...`),
      });
      if (out.kind === "needs-consent") setAskConsent(out.toDescribe);
      else {
        setResult(out);
        if (out.newlyDescribed) p.onUsageChanged();
      }
    } catch (e) {
      if (e instanceof AiLimitError) Alert.alert("Out of AI photos", "You have used this month's free AI photos. A trip pack adds 2,000 more.");
      else if (e instanceof AiRateLimitError) Alert.alert("Slow down", e.message);
      else Alert.alert("Could not sort", "Check your connection and try again. Sorting by day still works offline.");
    } finally {
      setWorking(null);
    }
  }

  async function agree() {
    const c = { version: CONSENT_VERSION, agreed: true };
    await saveConsent(c);
    p.onConsent(c);
    setAskConsent(null);
    await run(c);
  }

  async function makeAlbums() {
    if (!result) return;
    const plan = albumPlan(p.title, result.groups, { skip: [NOT_SURE, "Other"] });
    try {
      setWorking("Creating albums...");
      const ids = await createAlbums(plan);
      setMadeAlbums(ids);
      Alert.alert("Albums created", `${ids.length} albums made. Your photos were copied, not moved. Tap Undo to remove them.`);
    } catch {
      Alert.alert("Could not create albums", "Check that the app may change your photo library.");
    } finally {
      setWorking(null);
    }
  }

  async function undo() {
    if (await removeAlbums(madeAlbums)) setMadeAlbums([]);
  }

  return (
    <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
      <Pressable onPress={p.onBack} accessibilityRole="button">
        <Text style={s.back}>‹ Trips</Text>
      </Pressable>
      <Text style={s.title}>{p.title}</Text>
      <Text style={s.small}>{p.photos.length} photos</Text>
      {!result && <PhotoStrip ids={p.photos.map((x) => x.id)} uris={p.uris} max={18} size={56} />}

      <View style={s.card}>
        <Text style={s.h3}>How should I sort this trip?</Text>
        <TextInput
          style={s.input}
          value={request}
          onChangeText={setRequest}
          placeholder="e.g. food, views, selfies"
          maxLength={300}
          returnKeyType="go"
          onSubmitEditing={() => run()}
        />
        <View style={s.row}>
          {EXAMPLES.map((ex) => (
            <Pressable key={ex} style={s.chip} onPress={() => setRequest(ex)} accessibilityRole="button">
              <Text style={s.chipText}>{ex}</Text>
            </Pressable>
          ))}
        </View>
        <Button label="Sort" onPress={() => run()} disabled={!request.trim() || working !== null} />
        <Text style={s.small}>Re-sorting is free: each photo is only described once. Blurry shots and duplicates are never sent.</Text>
      </View>

      {askConsent !== null && <ConsentCard count={askConsent} onAgree={agree} onDecline={() => setAskConsent(null)} />}

      {working && (
        // The photo grid is hidden while working, so an ad is allowed here.
        <View style={s.card}>
          <ActivityIndicator />
          <Text style={[s.body, { textAlign: "center" }]}>{working}</Text>
          <AdBanner screen="working" adsOff={p.adsOff} />
        </View>
      )}

      {result && !working && (
        <View style={{ gap: 12 }}>
          <Text style={s.small}>
            {result.source === "built-in" && "Sorted on your phone."}
            {result.source === "ai" && `Sorted by AI from saved descriptions.${p.client.isDemo ? " (Demo labels)" : ""}`}
            {result.source === "offline" && "AI was unavailable, so this used the simple offline sort."}
            {result.hitLimit && ` ${result.notDescribed} photos were not described because your AI photos ran out.`}
          </Text>
          {leftOutText(result.leftOut) !== "" && <Text style={s.small}>{leftOutText(result.leftOut)}</Text>}
          {result.groups.map((g) => (
            <View key={g.name} style={s.card}>
              <Text style={s.h3}>{`${g.name} (${g.photoIds.length})`}</Text>
              <PhotoStrip ids={g.photoIds} uris={p.uris} max={12} size={64} />
            </View>
          ))}
          {madeAlbums.length ? (
            <Button label="Undo albums" kind="ghost" onPress={undo} />
          ) : (
            <Button label="Create these albums" onPress={makeAlbums} />
          )}
          <Text style={s.small}>Photos in "Not sure" or "Other" are left where they are.</Text>
        </View>
      )}
    </ScrollView>
  );
}
