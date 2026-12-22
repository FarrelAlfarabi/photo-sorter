import { describe, expect, it } from "vitest";
import { calendar, chosenText, dayRange, isReady, pickDay, RECENT, sortableTrips, toDay } from "./choice";
import type { PhotoMeta } from "./types";

const DAY = 24 * 3600_000;
const photo = (id: string, day: number): PhotoMeta => ({ id, takenAt: new Date(2026, 5, day, 12).getTime(), width: 1, height: 1, filename: id });

describe("dayRange", () => {
  it("covers both days in full, in the phone's own time", () => {
    const { start, end } = dayRange("2026-06-01", "2026-06-02");
    expect(start).toBe(new Date(2026, 5, 1).getTime());
    expect(end).toBe(new Date(2026, 5, 3).getTime());
    expect(toDay(end - 1)).toBe("2026-06-02");
  });
});

describe("pickDay", () => {
  it("takes the first tap as the start and the second as the end", () => {
    const one = pickDay({}, "2026-06-05");
    expect(one).toEqual({ from: "2026-06-05", to: "2026-06-05" });
    expect(pickDay(one, "2026-06-09")).toEqual({ from: "2026-06-05", to: "2026-06-09" });
  });
  it("swaps them when the second tap is earlier, and starts over on the third", () => {
    const two = pickDay({ from: "2026-06-05", to: "2026-06-05" }, "2026-06-01");
    expect(two).toEqual({ from: "2026-06-01", to: "2026-06-05" });
    expect(pickDay(two, "2026-07-01")).toEqual({ from: "2026-07-01", to: "2026-07-01" });
  });
});

describe("calendar", () => {
  it("lists the days of a month under Monday to Sunday", () => {
    const june = calendar(2026, 5); // 1 June 2026 is a Monday
    expect(june[0]).toBe("2026-06-01");
    expect(june.filter(Boolean)).toHaveLength(30);
    const feb = calendar(2028, 1); // leap year, 1 February 2028 is a Tuesday
    expect(feb.slice(0, 2)).toEqual([null, "2028-02-01"]);
    expect(feb.at(-1)).toBe("2028-02-29");
  });
});

describe("isReady", () => {
  it("needs something chosen before a scan may start", () => {
    expect(isReady(RECENT)).toBe(true);
    expect(isReady({ kind: "dates" })).toBe(false);
    expect(isReady({ kind: "dates", from: "2026-06-01", to: "2026-06-01" })).toBe(true);
    expect(isReady({ kind: "albums", ids: [] })).toBe(false);
    expect(isReady({ kind: "picked", ids: ["1"] })).toBe(true);
  });
});

describe("chosenText", () => {
  it("says in plain words what will be scanned", () => {
    expect(chosenText(RECENT, 500)).toBe("Your latest 500 photos.");
    expect(chosenText({ kind: "dates", from: "2026-06-01", to: "2026-06-03" }, 500)).toBe("Photos from 1 to 3 Jun 2026.");
    expect(chosenText({ kind: "dates" }, 500)).toBe("Tap the first day, then the last day.");
    expect(chosenText({ kind: "albums", ids: ["a"] }, 500)).toBe("1 album.");
    expect(chosenText({ kind: "albums", ids: [] }, 500)).toBe("Tap the albums to scan.");
    expect(chosenText({ kind: "picked", ids: ["a", "b"] }, 500)).toBe("2 photos you picked.");
    expect(chosenText({ kind: "picked", ids: [] }, 500)).toBe("No photos picked yet.");
  });
});

describe("sortableTrips", () => {
  const five = [1, 1, 1, 1, 1].map((d, i) => photo(`a${i}`, d));
  it("hides trips under 5 photos when scanning recent photos", () => {
    const trips = sortableTrips([...five, photo("b", 20)], RECENT);
    expect(trips.map((t) => t.photoIds.length)).toEqual([5]);
  });
  it("shows everything the user chose, however few, and offers it as one set first", () => {
    const trips = sortableTrips([photo("a", 1), photo("b", 20)], { kind: "picked", ids: ["a", "b"] });
    expect(trips.map((t) => [t.photoIds, t.everything])).toEqual([[["a", "b"], true], [["a"], undefined], [["b"], undefined]]);
    expect(trips[0].end - trips[0].start).toBe(19 * DAY);
  });
  it("offers one trip only once, and nothing when there are no photos", () => {
    const choice = { kind: "picked" as const, ids: ["a"] };
    expect(sortableTrips([photo("a", 1)], choice)).toHaveLength(1);
    expect(sortableTrips([], choice)).toEqual([]);
  });
});
