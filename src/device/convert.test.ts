import { describe, expect, it } from "vitest";
import { newestFirst, rgbaToGray, toPhotoMeta } from "./convert";

describe("rgbaToGray", () => {
  it("turns pixels into one brightness number each", () => {
    // white, black, pure red (red counts for about 30%)
    const rgba = new Uint8Array([255, 255, 255, 255, 0, 0, 0, 255, 255, 0, 0, 255]);
    const gray = rgbaToGray(rgba);
    expect(gray).toHaveLength(3);
    expect(gray[0]).toBeCloseTo(255, 0);
    expect(gray[1]).toBe(0);
    expect(gray[2]).toBeCloseTo(76.2, 0);
  });
});

describe("toPhotoMeta", () => {
  const asset = { id: "1", filename: "IMG_1.jpg", width: 4000, height: 3000, creationTime: 1_700_000_000_000, modificationTime: 1_700_000_000_000 };

  it("copies the basics", () => {
    expect(toPhotoMeta(asset, {})).toEqual({
      id: "1", filename: "IMG_1.jpg", width: 4000, height: 3000, takenAt: 1_700_000_000_000,
      lat: undefined, lon: undefined, hasCameraExif: false, changedAt: 1_700_000_000_000,
    });
  });

  it("reads GPS from the asset info", () => {
    expect(toPhotoMeta(asset, {}).changedAt).toBe(asset.modificationTime);
    const m = toPhotoMeta(asset, { location: { latitude: -6.2, longitude: 106.8 } });
    expect([m.lat, m.lon]).toEqual([-6.2, 106.8]);
  });

  it("treats a camera Make in EXIF as camera data", () => {
    expect(toPhotoMeta(asset, { exif: { Make: "Google" } }).hasCameraExif).toBe(true);
  });
});

describe("photos without a saved date", () => {
  const saved = new Date(2026, 5, 20, 9, 0).getTime();
  const undated = (filename: string) =>
    toPhotoMeta({ id: "1", filename, width: 1600, height: 1200, creationTime: 0, modificationTime: saved }, {});

  it("uses the day in a WhatsApp name, and says it is only a guess", () => {
    const m = undated("IMG-20260601-WA0007.jpg");
    expect(new Date(m.takenAt).toDateString()).toBe(new Date(2026, 5, 1).toDateString());
    expect(m.roughTime).toBe(true);
  });
  it("uses the file date when the name has none or an impossible one", () => {
    expect(undated("holiday.jpg")).toMatchObject({ takenAt: saved, roughTime: true });
    expect(undated("scan-20269999.jpg").takenAt).toBe(saved);
    expect(undated("1234567890123.jpg").takenAt).toBe(saved);
  });
  it("trusts a saved date over the name", () => {
    const m = toPhotoMeta({ id: "1", filename: "IMG-20260601-WA0007.jpg", width: 1, height: 1, creationTime: 5, modificationTime: saved }, {});
    expect(m.takenAt).toBe(5);
    expect(m.roughTime).toBeUndefined();
  });
});

describe("newestFirst", () => {
  const asset = (id: string, creationTime: number, modificationTime = 0) => ({ id, filename: `${id}.jpg`, width: 1, height: 1, creationTime, modificationTime });
  it("mixes undated photos in by file date, so they are not pushed off the end of the list", () => {
    const dated = [asset("new", 900), asset("old", 100)];
    const byFileDate = [asset("undated", 0, 500), asset("new", 900, 950)];
    expect(newestFirst([...dated, ...byFileDate], 2).map((a) => a.id)).toEqual(["new", "undated"]);
  });
});

describe("base64ToBytes", () => {
  it("decodes base64 into bytes", () => {
    expect(Array.from(base64ToBytes("AQID"))).toEqual([1, 2, 3]);
  });
});
