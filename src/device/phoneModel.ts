// Talks to the model inside the app (modules/phone-ai). Not unit tested: it needs a real device.
import { requireOptionalNativeModule } from "expo";
import type { PhoneModel, PhonePhoto } from "../phoneAi/runSort";
import { latestAssets } from "./scan";

export const phoneModel = requireOptionalNativeModule<PhoneModel & { phone: string }>("PhoneAi");

export async function latestPhotos(count: number): Promise<PhonePhoto[]> {
  return (await latestAssets(count)).map((a) => ({ id: a.id, uri: a.uri }));
}
