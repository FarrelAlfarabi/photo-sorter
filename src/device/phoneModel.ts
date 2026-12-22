// Talks to the model inside the app (modules/phone-ai). Not unit tested: it needs a real device.
import { requireOptionalNativeModule } from "expo";
import type { PhoneModel } from "../phoneAi/runSort";

interface Notices {
  workStarted(title: string): void;
  workProgress(text: string, done: number, total: number): void;
  workFinished(title: string, text: string): void;
}

interface Trash {
  /** False before Android 11, which has no trash for photos. */
  hasTrash: boolean;
  /** Shows Android's own question. False when the user says no. */
  trash(ids: string[]): Promise<boolean>;
}

export const phoneModel = requireOptionalNativeModule<PhoneModel & Trash & Notices & { phone: string }>("PhoneAi");
