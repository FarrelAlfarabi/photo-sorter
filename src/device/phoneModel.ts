// Talks to the model inside the app (modules/phone-ai). Not unit tested: it needs a real device.
import { requireOptionalNativeModule } from "expo";
import type { PhoneModel, PhonePhoto } from "../phoneAi/runSort";
import type { Choice } from "../core/choice";
import { chosenAssets } from "./scan";

export const phoneModel = requireOptionalNativeModule<PhoneModel & { phone: string }>("PhoneAi");

export async function chosenPhotos(choice: Choice, count: number): Promise<PhonePhoto[]> {
  return (await chosenAssets(choice, count)).photos.map((a) => ({ id: a.id, uri: a.uri }));
}
