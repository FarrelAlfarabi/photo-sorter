// Talks to the model inside the app (modules/phone-ai). Not unit tested: it needs a real device.
import { requireOptionalNativeModule } from "expo";
import type { PhoneModel } from "../phoneAi/runSort";

interface Notices {
  workStarted(title: string): void;
  workProgress(text: string, done: number, total: number): void;
  workFinished(title: string, text: string): void;
}

interface Gallery {
  /** Shows Android's own question. True only means that the user tapped yes, not that every photo went. */
  trash(ids: string[]): Promise<boolean>;
  /** How many of these photos Android has now, in the trash or outside it. */
  countPhotos(ids: string[], inTrash: boolean): Promise<number>;
  /** Copies a photo with its date and place into Pictures/<album>. */
  copyToAlbum(id: string, album: string): Promise<{ id: string; albumId: string }>;
  /** Only works for photos this app made, so Android asks nothing. Returns how many went. */
  trashOwn(ids: string[]): Promise<number>;
  /** Where the camera says these photos were taken. Photos that cannot be read are left out. */
  placesOf(ids: string[]): Promise<{ id: string; lat: number | null; lon: number | null; zone: string | null }[]>;
  showPhoto(id: string): Promise<void>;
}

export const phoneModel = requireOptionalNativeModule<PhoneModel & Gallery & Notices & { phone: string }>("PhoneAi");
