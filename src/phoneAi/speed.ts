import type { Group } from "../core/groups";

export interface Battery {
  percent: number;
  /** Charge left. Some phones do not report it. */
  microAmpHours: number | null;
  charging: boolean;
}

export interface SpeedRun {
  perPhotoMs: number[];
  failed: number;
  loadMs: number;
  wordsMs: number;
  totalMs: number;
  before: Battery;
  after: Battery;
}

export interface SpeedSummary {
  photos: number;
  medianMs: number;
  /** 95 in 100 photos were at least this quick. */
  slowMs: number;
  usedMah: number | null;
  usedPercent: number | null;
}

export function summarise(run: SpeedRun): SpeedSummary {
  const ms = [...run.perPhotoMs].sort((a, b) => a - b);
  const n = ms.length;
  const medianMs = n ? (ms[Math.floor((n - 1) / 2)] + ms[Math.ceil((n - 1) / 2)]) / 2 : 0;
  const slowMs = n ? ms[Math.ceil(n * 0.95) - 1] : 0;
  const { before, after } = run;
  let usedMah: number | null = null;
  let usedPercent: number | null = null;
  if (!before.charging && !after.charging && before.microAmpHours && after.microAmpHours && after.microAmpHours < before.microAmpHours) {
    const used = before.microAmpHours - after.microAmpHours;
    usedMah = used / 1000;
    if (before.percent > 0) usedPercent = (used / (before.microAmpHours / (before.percent / 100))) * 100;
  }
  return { photos: n, medianMs, slowMs, usedMah, usedPercent };
}

const secs = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

/** Text the tester can share. Holds counts and times only, never photo names or ids. */
export function speedReport(phone: string, run: SpeedRun, groups: Group[]): string {
  const s = summarise(run);
  const charging = run.before.charging || run.after.charging;
  const battery =
    s.usedMah !== null
      ? `${s.usedMah.toFixed(1)} mAh${s.usedPercent !== null ? ` (about ${s.usedPercent.toFixed(2)}% of a full battery)` : ""}`
      : charging
        ? "not measured (phone was charging, unplug and try again)"
        : run.before.microAmpHours && run.before.microAmpHours === run.after.microAmpHours
          ? "too little to measure. Try more photos"
          : `this phone gives no exact number. Shown level: ${run.before.percent}% to ${run.after.percent}%`;
  return [
    `Phone: ${phone}`,
    `Photos read: ${s.photos}, could not read: ${run.failed}`,
    `Middle photo: ${Math.round(s.medianMs)} ms`,
    `Slow photo (95 in 100 are quicker): ${Math.round(s.slowMs)} ms`,
    `Total: ${secs(run.totalMs)} (start-up ${secs(run.loadMs)}, words ${secs(run.wordsMs)})`,
    `Battery: ${battery}`,
    ...groups.map((g) => `${g.name}: ${g.photoIds.length}`),
  ].join("\n");
}
