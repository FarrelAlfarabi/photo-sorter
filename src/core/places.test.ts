import { describe, expect, it } from "vitest";
import { awayDays, distanceKm, type Clue } from "./places";

const JAKARTA = { lat: -6.2088, lon: 106.8456 };
const BANDUNG = { lat: -6.9175, lon: 107.6191 };
const BOGOR = { lat: -6.595, lon: 106.8166 };
const day = (n: number) => new Date(Date.UTC(2026, 0, 1 + n)).toISOString().slice(0, 10);
const days = (from: number, to: number, clue: Clue) => Array.from({ length: to - from }, (_, i) => [day(from + i), clue] as const);
const away = (...clues: (readonly [string, Clue])[]) => [...awayDays(new Map(clues))].filter(([, x]) => x).map(([d]) => d);

describe("distanceKm", () => {
  it("is zero for the same point", () => {
    expect(distanceKm(0, 0, 0, 0)).toBe(0);
  });
  it("matches a known distance (Jakarta to Bandung is about 120 km)", () => {
    const d = distanceKm(JAKARTA.lat, JAKARTA.lon, BANDUNG.lat, BANDUNG.lon);
    expect(d).toBeGreaterThan(110);
    expect(d).toBeLessThan(130);
  });
});

describe("awayDays", () => {
  it("knows the days far from where the user normally is", () => {
    expect(away(...days(0, 20, JAKARTA), ...days(20, 22, BANDUNG), ...days(22, 30, JAKARTA))).toEqual([day(20), day(21)]);
  });
  it("does not call the next town away", () => {
    expect(away(...days(0, 20, JAKARTA), ...days(20, 22, BOGOR), ...days(22, 30, JAKARTA))).toEqual([]);
  });
  it("knows a second place the user keeps coming back to", () => {
    const visits = [5, 12, 19, 26].flatMap((n) => days(n, n + 1, BANDUNG));
    expect(away(...days(0, 30, JAKARTA), ...visits)).toEqual([]);
  });
  it("uses another time zone when there is no place", () => {
    expect(away(...days(0, 20, { offset: 420 }), ...days(20, 23, { offset: 480 }))).toEqual([day(20), day(21), day(22)]);
  });
  it("trusts the place over the time zone", () => {
    expect(away(...days(0, 30, { ...JAKARTA, offset: 420 }), ...days(30, 31, { ...JAKARTA, offset: 480 }))).toEqual([]);
  });
  it("does not guess when too few days show what is usual", () => {
    expect(away(...days(0, 3, JAKARTA), ...days(3, 5, BANDUNG))).toEqual([]);
    expect(away(...days(0, 4, { offset: 420 }), ...days(4, 6, { offset: 480 }))).toEqual([]);
    expect(away(...days(0, 9, {}))).toEqual([]);
  });
  it("says nothing about days without any clue", () => {
    expect(awayDays(new Map([...days(0, 30, JAKARTA), ...days(30, 31, {})])).has(day(30))).toBe(false);
  });
});
