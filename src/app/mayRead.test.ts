import { describe, expect, it } from "vitest";
import { mayRead } from "./mayRead";

const fresh = { access: true, findMoments: false, chose: false, hasScan: false };

describe("mayRead", () => {
  it("reads nothing when the app has just opened, even with access to the photos", () => {
    expect(mayRead(fresh)).toEqual({ allDates: false, count: false });
  });
  it("reads all dates only after the user asked for moments", () => {
    expect(mayRead({ ...fresh, findMoments: true }).allDates).toBe(true);
  });
  it("counts photos only after the user chose some, and not while a scan of them is there", () => {
    expect(mayRead({ ...fresh, chose: true }).count).toBe(true);
    expect(mayRead({ ...fresh, chose: true, hasScan: true }).count).toBe(false);
  });
  it("reads nothing without access", () => {
    expect(mayRead({ access: false, findMoments: true, chose: true, hasScan: false })).toEqual({ allDates: false, count: false });
  });
});
