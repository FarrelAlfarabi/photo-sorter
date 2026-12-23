import { requireNativeView } from "expo";
import type { ViewProps } from "react-native";

/** One photo to pinch, drag and double tap. The code is in modules/phone-ai (ZoomView.kt). */
export const ZoomPhoto = requireNativeView<ViewProps & { uri: string; onPress(): void }>("PhoneAi");
