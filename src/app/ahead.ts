interface Options {
  /** After each finished job, with the number finished so far. */
  onDone?(done: number): void;
  /** When this turns true no new job starts. Jobs that run already may finish. */
  stopped?(): boolean;
}

/** Runs `work` on a list, `atOnce` at a time. The results keep the order of the list, also when it was stopped halfway. */
export async function workAhead<T, R>(list: readonly T[], atOnce: number, work: (item: T) => Promise<R>, { onDone, stopped }: Options = {}): Promise<R[]> {
  const results: R[] = [];
  let next = 0;
  let done = 0;
  const worker = async () => {
    while (next < list.length && !stopped?.()) {
      const i = next++;
      results[i] = await work(list[i]);
      onDone?.(++done);
    }
  };
  await Promise.all(Array.from({ length: Math.min(atOnce, list.length) }, worker));
  return results;
}
