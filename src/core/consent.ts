/** Bump when the wording changes in a way users must agree to again. */
export const CONSENT_VERSION = 1;

export interface Consent {
  version: number;
  agreed: boolean;
}

export function canUpload(consent: Consent | null): boolean {
  return !!consent && consent.agreed && consent.version === CONSENT_VERSION;
}

export function consentText(provider: string): string {
  return [
    `To sort by what is in your photos, the app sends a small copy of each photo (512 pixels wide) to ${provider} through our server.`,
    "Location and camera data are removed first. Blurry shots, screenshots and duplicates are not sent.",
    `${provider} returns a one-line description. Descriptions are kept on this phone so re-sorting sends nothing.`,
    "Free AI services may use what they receive to improve their products. Do not use this on photos you would not share.",
    "You can turn this off any time in Settings. Trips, duplicates and blur checks keep working without it.",
  ].join("\n\n");
}
