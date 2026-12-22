import { describe, expect, it } from "vitest";
import { distanceKm, findTrips, groupByDay, photoSets } from "./trips";
import type { PhotoMeta } from "./types";

const H = 3600_000;
const T0 = Date.UTC(2026, 5, 1, 9, 0, 0);
const photo = (id: string, hoursAfter: number, extra: Partial<PhotoMeta> = {}): PhotoMeta => ({
  id, takenAt: T0 + hoursAfter * H, width: 4000, height: 3000, filename: `${id}.jpg`, ...extra,
});

describe("distanceKm", () => {
  it("is zero for the same point", () => {
    expect(distanceKm(0, 0, 0, 0)).toBe(0);
  });
  it("matches a known distance (Jakarta to Bandung is about 120 km)", () => {
    const d = distanceKm(-6.2088, 106.8456, -6.9175, 107.6191);
    expect(d).toBeGreaterThan(110);
    expect(d).toBeLessThan(130);
  });
});

const JAKARTA = { lat: -6.2, lon: 106.82 };
const BOGOR = { lat: -6.3, lon: 106.9 }; // same area, under 20 km
const BANDUNG = { lat: -6.92, lon: 107.61 }; // about 120 km away
const camera = (id: string, day: number, hour = 12, place?: { lat: number; lon: number }) =>
  photo(id, day * 24 + hour, { hasCameraExif: true, ...place });
/** A photo every day for `days` days, so there is never a quiet gap. */
const dailyLife = (days: number, place?: { lat: number; lon: number }) =>
  Array.from({ length: days }, (_, d) => camera(`home${d}`, d, 12, place));
const ids = (trips: { photoIds: string[] }[]) => trips.map((t) => t.photoIds);

describe("findTrips", () => {
  it("finds no trip in weeks of everyday photos around home", () => {
    expect(findTrips([...dailyLife(24, JAKARTA), camera("x", 9, 20, BOGOR)])).toEqual([]);
  });

  const weekend = [0, 1, 2, 3, 4, 5].map((i) => camera(`away${i}`, 10 + (i > 2 ? 1 : 0), 13 + (i % 3) * 3, BANDUNG));
  const life = dailyLife(24, JAKARTA).filter((p) => !["home10", "home11"].includes(p.id));

  it("finds the days spent far from the usual places", () => {
    const [trip, ...others] = findTrips([...life, ...weekend]);
    expect(others).toEqual([]);
    expect(trip.photoIds).toEqual(weekend.map((p) => p.id));
    expect(trip.start).toBe(weekend[0].takenAt);
    expect(trip.end).toBe(weekend[5].takenAt);
  });

  it("adds camera photos without a place when they were taken during the trip", () => {
    const indoors = camera("indoors", 10, 17);
    expect(ids(findTrips([...life, ...weekend, indoors]))[0]).toContain("indoors");
  });

  it("never adds screenshots or saved pictures, nor lets them stretch the dates", () => {
    const saved = photo("saved", 10 * 24 + 17, { hasCameraExif: false });
    const shot = photo("Screenshot_1", 10 * 24 + 17, { hasCameraExif: true });
    const guessed = { ...camera("guessed", 10, 17), roughTime: true as const };
    const [trip] = findTrips([...life, ...weekend, saved, shot, guessed]);
    expect(trip.photoIds).toHaveLength(6);
  });

  it("does not call a short stop or a handful of photos a trip", () => {
    const stop = [0, 1, 2, 3, 4, 5].map((i) => camera(`s${i}`, 10, 12 + i * 0.2, BANDUNG));
    expect(findTrips([...life, ...stop])).toEqual([]);
    expect(findTrips([...life, ...weekend.slice(2, 6)])).toEqual([]);
  });

  it("makes two trips when the user came home in between", () => {
    const later = weekend.map((p) => ({ ...p, id: `b${p.id}`, takenAt: p.takenAt + 6 * 24 * H }));
    const between = life.filter((p) => !["home16", "home17"].includes(p.id));
    expect(findTrips([...between, ...weekend, ...later])).toHaveLength(2);
  });

  it("learns a second usual place, such as the family's town, from separate visits", () => {
    const visits = [2, 9, 16, 23].flatMap((d) => [0, 1, 2, 3, 4, 5].map((i) => camera(`v${d}-${i}`, d, 8 + i * 2, BANDUNG)));
    const rest = dailyLife(24, JAKARTA).filter((p) => !["home2", "home9", "home16", "home23"].includes(p.id));
    expect(findTrips([...rest, ...visits])).toEqual([]);
  });

  it("finds no trip when the chosen days are only the trip itself", () => {
    expect(findTrips(weekend)).toEqual([]);
  });

  it("learns home from other photos when the chosen days are only the trip, and never puts those photos in it", () => {
    expect(ids(findTrips(weekend, life))).toEqual([weekend.map((p) => p.id)]);
    expect(photoSets(weekend, [], 0, life).trips).toHaveLength(1);
    expect(photoSets(weekend, [], 0, life).all?.photoIds).toHaveLength(6);
  });

  it("does not take a long stay for home and call the days at home a trip", () => {
    const stay = Array.from({ length: 16 }, (_, d) => camera(`stay${d}`, 3 + d, 12, BANDUNG));
    const before = [0, 1, 2].flatMap((d) => [camera(`a${d}`, d, 9, JAKARTA), camera(`b${d}`, d, 18, JAKARTA)]);
    const after = [20, 21, 22].flatMap((d) => [camera(`c${d}`, d, 9, JAKARTA), camera(`d${d}`, d, 18, JAKARTA)]);
    expect(findTrips([...before, ...stay])).toEqual([]);
    expect(findTrips([...before, ...stay, ...after])).toEqual([]);
  });

  it("knows home from two months in one area, even when the last photos are from a trip", () => {
    const now = [0, 1, 2, 3, 4, 5].map((i) => camera(`now${i}`, 70 + (i > 2 ? 1 : 0), 9 + (i % 3) * 3, BANDUNG));
    expect(ids(findTrips([...dailyLife(70, JAKARTA), ...now]))).toEqual([now.map((p) => p.id)]);
  });

  it("does not guess when photos have no place, or too few days show where home is", () => {
    expect(findTrips(dailyLife(24))).toEqual([]);
    expect(findTrips(weekend)).toEqual([]);
    expect(findTrips([])).toEqual([]);
  });
});

describe("photoSets", () => {
  const july = photo("july", 31 * 24, { hasCameraExif: true });
  const june = [photo("a", 0, { hasCameraExif: true }), photo("Screenshot_1", 5)];

  it("puts whatever is not a trip under its month, newest first, screenshots too", () => {
    const { trips, everyday } = photoSets([...june, july], [], 0);
    expect(trips).toEqual([]);
    expect(everyday.map((e) => [e.title, e.photoIds])).toEqual([["July 2026", ["july"]], ["June 2026", ["a", "Screenshot_1"]]]);
  });
  it("offers all chosen photos as one set too, named by date", () => {
    expect(photoSets([...june, july], [], 0).all).toMatchObject({ title: "1 Jun to 2 Jul 2026", photoIds: ["a", "Screenshot_1", "july"] });
  });
  it("does not show the same photos twice when there is only one month", () => {
    const out = photoSets(june, [], 0);
    expect(out.all?.photoIds).toHaveLength(2);
    expect(out.everyday).toEqual([]);
  });
  it("names a trip by its dates, and sends one the user rejected back to everyday", () => {
    const away = [0, 1, 2, 3, 4, 5].map((i) => camera(`away${i}`, 10, i * 2, BANDUNG));
    const photos = [...dailyLife(24, JAKARTA).filter((p) => p.id !== "home10"), ...away];
    const { trips } = photoSets(photos, [], 0);
    expect(trips.map((t) => t.title)).toEqual(["11 Jun 2026"]);
    const after = photoSets(photos, [{ start: trips[0].start, end: trips[0].end }], 0);
    expect(after.trips).toEqual([]);
    expect(after.all?.photoIds).toHaveLength(29);
  });
  it("says whether any photo has a place, so the screen can explain missing trips", () => {
    expect(photoSets(june, [], 0).hasPlaces).toBe(false);
    expect(photoSets(dailyLife(3, JAKARTA), [], 0).hasPlaces).toBe(true);
  });
  it("gives nothing for no photos", () => {
    expect(photoSets([], [], 0)).toEqual({ trips: [], everyday: [], hasPlaces: false });
  });
});

describe("groupByDay", () => {
  it("groups photos by local calendar day", () => {
    const days = groupByDay([photo("a", 0), photo("b", 2), photo("c", 30)], 0);
    expect(days.map((d) => [d.day, d.photoIds])).toEqual([
      ["2026-06-01", ["a", "b"]],
      ["2026-06-02", ["c"]],
    ]);
  });

  it("respects the timezone offset in minutes", () => {
    // 09:00 UTC is 16:00 in UTC+7, but 20:00 UTC is already the next day there
    const days = groupByDay([photo("a", 0), photo("b", 11)], 420);
    expect(days.map((d) => d.day)).toEqual(["2026-06-01", "2026-06-02"]);
  });
});
