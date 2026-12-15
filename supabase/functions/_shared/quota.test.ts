import { describe, expect, it } from "vitest";
import { FREE_PHOTOS_PER_MONTH, PACK_PHOTOS, consumePhotos, monthKey, remaining, type Usage } from "./quota.ts";

const fresh = (extra: Partial<Usage> = {}): Usage => ({ month: "2026-12", freeUsed: 0, packPhotosLeft: 0, packsBought: 0, ...extra });

describe("monthKey", () => {
  it("is the UTC year and month", () => {
    expect(monthKey(Date.UTC(2026, 11, 31, 23, 0))).toBe("2026-12");
    expect(monthKey(Date.UTC(2027, 0, 1, 0, 0))).toBe("2027-01");
  });
});

describe("consumePhotos", () => {
  it("gives free photos first", () => {
    const { granted, usage } = consumePhotos(fresh(), 30, "2026-12");
    expect(granted).toBe(30);
    expect(usage.freeUsed).toBe(30);
  });

  it("never goes past the free limit without a pack", () => {
    const { granted, usage } = consumePhotos(fresh({ freeUsed: 90 }), 30, "2026-12");
    expect(granted).toBe(10);
    expect(usage.freeUsed).toBe(FREE_PHOTOS_PER_MONTH);
  });

  it("uses pack photos after the free ones run out", () => {
    const { granted, usage } = consumePhotos(fresh({ freeUsed: 95, packPhotosLeft: 50 }), 30, "2026-12");
    expect(granted).toBe(30);
    expect(usage.freeUsed).toBe(100);
    expect(usage.packPhotosLeft).toBe(25);
  });

  it("resets the free count in a new month but keeps pack photos", () => {
    const { granted, usage } = consumePhotos(fresh({ month: "2026-11", freeUsed: 100, packPhotosLeft: 5 }), 10, "2026-12");
    expect(granted).toBe(10);
    expect(usage).toMatchObject({ month: "2026-12", freeUsed: 10, packPhotosLeft: 5 });
  });

  it("grants nothing for zero or negative asks", () => {
    expect(consumePhotos(fresh(), 0, "2026-12").granted).toBe(0);
    expect(consumePhotos(fresh(), -5, "2026-12").granted).toBe(0);
  });

  it("does not change the input", () => {
    const u = fresh();
    consumePhotos(u, 10, "2026-12");
    expect(u.freeUsed).toBe(0);
  });
});

describe("remaining", () => {
  it("adds free left this month and pack photos", () => {
    expect(remaining(fresh({ freeUsed: 40, packPhotosLeft: 2000 }), "2026-12")).toBe(60 + 2000);
  });
  it("counts a stale month as a full free allowance", () => {
    expect(remaining(fresh({ month: "2026-01", freeUsed: 100 }), "2026-12")).toBe(FREE_PHOTOS_PER_MONTH);
  });
  it("a trip pack is worth PACK_PHOTOS photos", () => {
    expect(PACK_PHOTOS).toBe(2000);
  });
});
