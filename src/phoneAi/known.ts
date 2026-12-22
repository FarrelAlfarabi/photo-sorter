import type { Vector } from "./match";
import notPhoto from "./notPhoto.json";
import words from "./wordVectors.json";

/** What the app knows about the picture model up front. Made with modules/phone-ai/tools, so it only fits that model. */
export interface Known {
  /** What the model makes of this phrase. Undefined when the word model has to be asked. */
  word(phrase: string): Vector | undefined;
  /** True for a picture of a screen, a paper or a drawn poster. Takes a picture vector of length 1. */
  isNotPhoto(picture: Vector): boolean;
}

/** Saved as whole numbers of 2 bytes, the low byte first. */
function unpack(base64: string): Float32Array {
  const bytes = atob(base64);
  const out = new Float32Array(bytes.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = ((bytes.charCodeAt(2 * i) | (bytes.charCodeAt(2 * i + 1) << 8)) << 16) >> 16;
  return out;
}

const packed = new Map(Object.entries(words));
let weights: Float32Array | null = null;

export const known: Known = {
  word(phrase) {
    const base64 = packed.get(phrase.toLowerCase());
    if (!base64) return undefined;
    const v = unpack(base64);
    const length = Math.hypot(...v);
    return v.map((x) => x / length);
  },
  isNotPhoto(picture) {
    weights ??= unpack(notPhoto.weights);
    let sum = 0;
    for (let i = 0; i < weights.length; i++) sum += weights[i] * picture[i];
    return sum * notPhoto.scale + notPhoto.bias > 0;
  },
};
