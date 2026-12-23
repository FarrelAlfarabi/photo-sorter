import { cleanupSteps, type CleanupPlan } from "../core/cleanup";
import type { PhotoAnalysis, PhotoMeta } from "../core/types";
import type { Progress } from "./job";

/** Work this long, then let the screen and the Stop button have a turn. */
const TURN_MS = 40;

interface Outside {
  now(): number;
  pause(): Promise<void>;
  onProgress: Progress;
  stopped(): boolean;
}

/** The clean up plan without freezing the app. Comparing a whole gallery can take a minute or more. */
export async function planInSteps(photos: PhotoMeta[], analysis: Record<string, PhotoAnalysis>, out: Outside): Promise<CleanupPlan> {
  const total = Object.keys(analysis).length;
  const steps = cleanupSteps(photos, analysis);
  let turn = out.now();
  let step = steps.next();
  while (!step.done) {
    if (out.now() - turn >= TURN_MS) {
      out.onProgress(step.value, total);
      await out.pause();
      turn = out.now();
    }
    step = steps.next(out.stopped());
  }
  out.onProgress(total, total);
  return step.value;
}
