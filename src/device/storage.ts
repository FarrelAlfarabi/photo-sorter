// Phone storage: AsyncStorage keeps descriptions and the consent choice on this phone.
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { Consent } from "../core/consent";
import { createDescriptionCache } from "../core/descriptionCache";

export const descriptionCache = createDescriptionCache(AsyncStorage);

const CONSENT_KEY = "consent.v1";

export async function loadConsent(): Promise<Consent | null> {
  try {
    const raw = await AsyncStorage.getItem(CONSENT_KEY);
    return raw ? (JSON.parse(raw) as Consent) : null;
  } catch {
    return null;
  }
}

export async function saveConsent(c: Consent): Promise<void> {
  await AsyncStorage.setItem(CONSENT_KEY, JSON.stringify(c));
}
