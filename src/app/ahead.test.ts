import { describe, expect, it } from "vitest";
import { workAhead } from "./ahead";

/** Jobs that end when the test says so. */
function manual() {
  const open = new Map<number, (v: string) => void>();
  const started: number[] = [];
  const work = (n: number) => {
    started.push(n);
    return new Promise<string>((done) => open.set(n, done));
  };
  const finish = async (n: number) => {
    open.get(n)!(`r${n}`);
    await new Promise((r) => setTimeout(r));
  };
  return { started, work, finish };
}

describe("workAhead", () => {
  it("runs a few at once, never more, and keeps the order of the list", async () => {
    const m = manual();
    const all = workAhead([0, 1, 2, 3], 2, m.work);
    expect(m.started).toEqual([0, 1]);
    await m.finish(1);
    expect(m.started).toEqual([0, 1, 2]);
    await m.finish(2);
    await m.finish(3);
    await m.finish(0);
    expect(await all).toEqual(["r0", "r1", "r2", "r3"]);
  });
  it("counts what is done, whatever order it ends in", async () => {
    const m = manual();
    const seen: number[] = [];
    const all = workAhead([0, 1, 2], 3, m.work, { onDone: (n) => seen.push(n) });
    for (const n of [2, 0, 1]) await m.finish(n);
    await all;
    expect(seen).toEqual([1, 2, 3]);
  });
  it("starts nothing new after a stop and gives back an unbroken first part", async () => {
    const m = manual();
    let stop = false;
    const all = workAhead([0, 1, 2, 3], 2, m.work, { stopped: () => stop });
    stop = true;
    await m.finish(1);
    await m.finish(0);
    expect(await all).toEqual(["r0", "r1"]);
    expect(m.started).toEqual([0, 1]);
  });
  it("fails when a job fails", async () => {
    await expect(workAhead([1], 2, async () => Promise.reject(new Error("no")))).rejects.toThrow("no");
  });
  it("is fine with an empty list", async () => expect(await workAhead([], 3, async () => 1)).toEqual([]));
});
