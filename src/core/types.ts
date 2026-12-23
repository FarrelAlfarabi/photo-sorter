export interface PhotoMeta {
  id: string;
  /** Capture time, milliseconds since epoch. */
  takenAt: number;
  /** True when no capture time was saved, so `takenAt` is a guess. Good enough for trips and days, not for "taken seconds apart". */
  roughTime?: true;
  lat?: number;
  lon?: number;
  width: number;
  height: number;
  filename: string;
  /** When the file was last changed. Scans saved by 1.5.0 and older do not have it. */
  changedAt?: number;
  /** True when the file has a camera make/model in its EXIF. Screenshots do not. */
  hasCameraExif?: boolean;
}

/** Numbers worked out from the pixels of each photo (see analysis.ts). */
export interface PhotoAnalysis {
  /** 64-bit difference hash as 16 hex characters. */
  hash: string;
  /** Laplacian variance. Higher means sharper. */
  sharpness: number;
  /** 0 to 1: how much fine detail a photo loses when it is blurred again. A smeared photo has little left to lose. */
  crispness: number;
  /** The picture as 90 by 80 grey values, to be sure that two photos with the same hash are the same picture. */
  detail: Uint8Array;
}
