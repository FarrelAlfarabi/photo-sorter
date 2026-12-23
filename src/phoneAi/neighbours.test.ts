import { describe, expect, it } from "vitest";
import { askNeighbours, type Moment } from "./neighbours";

const MIN = 60_000;
/** Every photo: its group (-1 = Not sure), its scores for two groups, and when and where. */
const run = (rows: [group: number, scores: number[], moment?: Moment][]) =>
  askNeighbours(rows.map(([group, scores, moment], i) => ({ id: String(i), group, scores, moment })));

describe("askNeighbours", () => {
  it("puts an unclear photo with the ones taken around it when it nearly fits there", () => {
    expect(run([[0, [3, 0], { takenAt: 0 }], [0, [3, 0], { takenAt: MIN }], [-1, [1.5, 0], { takenAt: 2 * MIN }]])[2]).toBe(0);
  });
  it("does not when the photo looks nothing like that group", () => {
    expect(run([[0, [3, 0], { takenAt: 0 }], [-1, [0.5, 0], { takenAt: MIN }]])[1]).toBe(-1);
  });
  it("does not when the photos around it disagree", () => {
    expect(run([[0, [3, 0], { takenAt: 0 }], [1, [0, 3], { takenAt: MIN }], [-1, [1.5, 1.5], { takenAt: MIN }]])[2]).toBe(-1);
  });
  it("does not when they were taken over 5 minutes apart", () => {
    expect(run([[0, [3, 0], { takenAt: 0 }], [-1, [1.5, 0], { takenAt: 6 * MIN }]])[1]).toBe(-1);
  });
  it("does not when they were taken at another place", () => {
    const here = { takenAt: 0, lat: -6.2, lon: 106.8 };
    const there = { takenAt: MIN, lat: -6.25, lon: 106.8 };
    expect(run([[0, [3, 0], here], [-1, [1.5, 0], there]])[1]).toBe(-1);
    expect(run([[0, [3, 0], here], [-1, [1.5, 0], { ...here, takenAt: MIN }]])[1]).toBe(0);
  });
  it("leaves photos without a date alone, and never moves a sure one", () => {
    expect(run([[0, [3, 0], { takenAt: 0 }], [-1, [1.5, 0]], [1, [1.5, 2], { takenAt: MIN }]])).toEqual([0, -1, 1]);
  });
  it("does not pass a guess on to the next photo", () => {
    const sure: [number, number[], Moment] = [0, [3, 0], { takenAt: 0 }];
    expect(run([sure, sure, [-1, [1.5, 0], { takenAt: 4 * MIN }], [-1, [1.5, 0], { takenAt: 8 * MIN }]])).toEqual([0, 0, 0, -1]);
  });
});
