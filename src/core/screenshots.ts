import type { PhotoMeta } from "./types";

const NAME = /screen[\s_-]?shot/i;
/** WhatsApp renames what it saves and strips the camera data, so its photos carry no other clue. */
const CHAT_PHOTO = /^(IMG|VID)-\d{8}-WA\d+/i;
/**
 * Phone screens since about 2018 are 2.0 to 2.33 times as long as wide.
 * 16:9 (1.78) is left out on purpose: normal photos use it too, and they lose their camera data when shared.
 */
const MIN_SCREEN_RATIO = 1.95;
const MAX_SCREEN_RATIO = 2.4;

export const looksLikeScreenshotName = (filename: string): boolean => NAME.test(filename);

/** By name, or by a phone-screen shape with no camera data. Unclear photos are kept: a wrong flag could cost a memory. */
export function looksLikeScreenshot(p: PhotoMeta): boolean {
  if (looksLikeScreenshotName(p.filename)) return true;
  if (p.hasCameraExif !== false || CHAT_PHOTO.test(p.filename)) return false;
  const long = Math.max(p.width, p.height);
  const short = Math.min(p.width, p.height);
  if (short <= 0) return false;
  const ratio = long / short;
  return ratio >= MIN_SCREEN_RATIO && ratio <= MAX_SCREEN_RATIO;
}
