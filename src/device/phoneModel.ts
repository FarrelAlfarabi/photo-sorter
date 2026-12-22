// Talks to the model inside the app (modules/phone-ai). Not unit tested: it needs a real device.
import { requireOptionalNativeModule } from "expo";
import type { PhoneModel } from "../phoneAi/runSort";

export const phoneModel = requireOptionalNativeModule<PhoneModel & { phone: string }>("PhoneAi");
