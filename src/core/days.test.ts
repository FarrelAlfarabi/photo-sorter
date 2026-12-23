import { describe, expect, it } from "vitest";
import { groupByDay, photoSets } from "./days";
import type { PhotoMeta } from "./types";

const H = 3600_000;
const T0 = Date.UTC(2026, 5, 1, 9, 0, 0);
const photo = (id: string, hoursAfter: number): PhotoMeta => ({
  id, takenAt: T0 + hoursAfter * H, width: 4000, height: 3000, filename: `${id}.jpg`,
});

describe("photoSets", () => {
  const july = photo("july", 31 * 24);
  const june = [photo("a", 0), photo("Screenshot_1", 5)];

  it("puts photos under their month, newest first", () => {
    expect(photoSets([...june, july], 0).months.map((e) => [e.title, e.photoIds])).toEqual([["July 2026", ["july"]], ["June 2026", ["a", "Screenshot_1"]]]);
  });
  it("offers all chosen photos as one set, named by date or by the user", () => {
    expect(photoSets([...june, july], 0).all).toMatchObject({ title: "1 Jun to 2 Jul 2026", photoIds: ["a", "Screenshot_1", "july"] });
    expect(photoSets(june, 0, "Hong Kong").all?.title).toBe("Hong Kong");
    expect(photoSets(june, 0, "  ").all?.title).toBe("1 Jun 2026");
  });
  it("does not show the same photos twice when there is only one month", () => {
    expect(photoSets(june, 0).months).toEqual([]);
  });
  it("gives nothing for no photos", () => {
    expect(photoSets([], 0)).toEqual({ months: [] });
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
