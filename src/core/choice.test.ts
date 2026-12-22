import { describe, expect, it } from "vitest";
import { calendar, chosenText, dayRange, isReady, lastDays, pickDay, scanText, toDay } from "./choice";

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

describe("lastDays", () => {
  it("ends today and counts today as one of the days", () => {
    const now = new Date(2026, 11, 22, 7).getTime();
    expect(lastDays(1, now)).toEqual({ from: "2026-12-22", to: "2026-12-22" });
    expect(lastDays(30, now)).toEqual({ from: "2026-11-23", to: "2026-12-22" });
  });
});

describe("isReady", () => {
  it("needs something chosen before a scan may start", () => {
    expect(isReady({ kind: "dates", from: "2026-06-01", to: "2026-06-01" })).toBe(true);
    expect(isReady({ kind: "albums", ids: [] })).toBe(false);
    expect(isReady({ kind: "picked", ids: ["1"] })).toBe(true);
  });
});

describe("chosenText", () => {
  it("says in plain words what was chosen", () => {
    expect(chosenText({ kind: "dates", from: "2026-06-01", to: "2026-06-03" })).toBe("Taken from 1 to 3 Jun 2026.");
    expect(chosenText({ kind: "dates", from: "2026-06-01", to: "2026-06-01" })).toBe("Taken on 1 Jun 2026.");
    expect(chosenText({ kind: "albums", ids: ["a"] })).toBe("1 album.");
    expect(chosenText({ kind: "albums", ids: [] })).toBe("Tap the albums to scan.");
    expect(chosenText({ kind: "picked", ids: ["a", "b"] })).toBe("2 photos you picked.");
    expect(chosenText({ kind: "picked", ids: [] })).toBe("No photos picked yet.");
  });
});

describe("scanText", () => {
  it("gives the count and a rough time before the scan starts", () => {
    expect(scanText({ count: 0, guessedDates: 0 }, 100)).toBe("No photos found.");
    expect(scanText({ count: 1, guessedDates: 0 }, 100)).toBe("1 photo, a few seconds to scan.");
    expect(scanText({ count: 300, guessedDates: 0 }, 100)).toBe("300 photos, about 30 seconds to scan.");
    expect(scanText({ count: 5000, guessedDates: 0 }, 100)).toBe("5000 photos, about 9 minutes to scan.");
  });
  it("says when the file date had to stand in for the date taken", () => {
    expect(scanText({ count: 300, guessedDates: 1 }, 100)).toBe(
      "300 photos, about 30 seconds to scan. 1 has no date taken, so the day in its name or its file date is used.",
    );
    expect(scanText({ count: 300, guessedDates: 12 }, 100)).toContain("12 have no date taken, so the day in their name or their file date is used.");
  });
});
