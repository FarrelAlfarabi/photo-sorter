// Talks to the model inside the app (modules/phone-ai). Not unit tested: it needs a real device.
import * as MediaLibrary from "expo-media-library/legacy";
import { requireOptionalNativeModule } from "expo";
import type { PhoneModel, PhonePhoto } from "../phoneAi/runSort";

export const phoneModel = requireOptionalNativeModule<PhoneModel & { phone: string }>("PhoneAi");

export async function latestPhotos(count: number): Promise<PhonePhoto[]> {
  const page = await MediaLibrary.getAssetsAsync({ first: count, mediaType: "photo", sortBy: [[MediaLibrary.SortBy.creationTime, false]] });
  return page.assets.map((a) => ({ id: a.id, uri: a.uri }));
}
