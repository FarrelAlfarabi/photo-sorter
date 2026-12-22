/** The part that needs a real phone: the notification and the clock. See modules/phone-ai. */
export interface JobPhone {
  /** Shows the notification. While it is there, Android lets the app work behind other apps. */
  workStarted(title: string): void;
  workProgress(text: string, done: number, total: number): void;
  /** Takes the progress away and shows a pop up. No pop up when the title is empty. */
  workFinished(title: string, text: string): void;
  now(): number;
  /** True when the user is looking at the app, so a pop up would only be in the way. */
  onScreen(): boolean;
}

export type Progress = (done: number, total: number) => void;

export interface Job<T> {
  title: string;
  doneTitle: string;
  /** For the pop up. Null when there is nothing to tell, such as when the user stopped the job. */
  doneText(result: T): string | null;
  /** For the text inside the app. */
  onProgress?: Progress;
}

/** Android drops updates that come faster than a few times a second. */
const UPDATE_MS = 500;

/** Runs a long job with a progress notification around it. */
export async function runJob<T>(phone: JobPhone | null, job: Job<T>, work: (progress: Progress) => Promise<T>): Promise<T> {
  if (!phone) return work((done, total) => job.onProgress?.(done, total));
  const start = phone.now();
  let shown = -Infinity;
  phone.workStarted(job.title);
  try {
    const result = await work((done, total) => {
      job.onProgress?.(done, total);
      const now = phone.now();
      if (now - shown < UPDATE_MS && done < total) return;
      shown = now;
      phone.workProgress(`${done} of ${total}${timeLeft(done, total, now - start)}`, done, total);
    });
    const text = phone.onScreen() ? null : job.doneText(result);
    phone.workFinished(text === null ? "" : job.doneTitle, text ?? "");
    return result;
  } catch (e) {
    if (phone.onScreen()) phone.workFinished("", "");
    else phone.workFinished(`${job.title} did not finish`, "Open the app to try again.");
    throw e;
  }
}

/** Empty when it is too early to say. */
export function timeLeft(done: number, total: number, passedMs: number): string {
  if (passedMs < 5000 || done < 5 || done >= total) return "";
  const left = ((passedMs / done) * (total - done)) / 60_000;
  if (left < 1) return ", less than a minute left";
  return `, about ${Math.ceil(left)} minute${left === 1 ? "" : "s"} left`;
}
