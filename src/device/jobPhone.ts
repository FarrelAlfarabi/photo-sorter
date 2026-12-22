// The progress notification. Not unit tested: it needs a real device. The rules are in src/app/job.ts.
import { AppState, PermissionsAndroid, Platform } from "react-native";
import type { JobPhone } from "../app/job";
import { phoneModel } from "./phoneModel";

export const jobPhone: JobPhone | null = phoneModel && {
  workStarted: (title) => phoneModel!.workStarted(title),
  workProgress: (text, done, total) => phoneModel!.workProgress(text, done, total),
  workFinished: (title, text) => phoneModel!.workFinished(title, text),
  now: () => performance.now(),
  onScreen: () => AppState.currentState === "active",
};

/** Android 13 and up ask the user. Everything works without a yes, only the notification stays away. */
export async function askNotifications(): Promise<void> {
  if (Platform.OS !== "android" || Platform.Version < 33) return;
  try {
    await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
  } catch {
    // Not a reason to stop the job.
  }
}
