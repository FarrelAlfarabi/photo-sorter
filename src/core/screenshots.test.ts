import { describe, expect, it } from "vitest";
import { looksLikeScreenshot } from "./screenshots";

const base = { id: "x", takenAt: 0, width: 4000, height: 3000, filename: "IMG_0001.jpg", hasCameraExif: true };

describe("looksLikeScreenshot", () => {
  it("catches the word screenshot in the filename", () => {
    expect(looksLikeScreenshot({ ...base, filename: "Screenshot_20260601-101010.png" })).toBe(true);
    expect(looksLikeScreenshot({ ...base, filename: "Screen Shot 2026.png" })).toBe(true);
  });
  it("catches a phone-screen shape with no camera data", () => {
    expect(looksLikeScreenshot({ ...base, width: 1080, height: 2400, hasCameraExif: false })).toBe(true);
  });
  it("does not flag a normal camera photo", () => {
    expect(looksLikeScreenshot(base)).toBe(false);
  });
  it("does not flag a tall photo that has camera data", () => {
    expect(looksLikeScreenshot({ ...base, width: 3000, height: 6000 })).toBe(false);
  });
  it("does not flag a no-camera-data photo with a normal photo shape", () => {
    expect(looksLikeScreenshot({ ...base, hasCameraExif: false })).toBe(false);
  });
  // Chat apps and web saves strip the camera data, so a missing camera says little by itself.
  it.each([
    ["WhatsApp photo, wide", "IMG-20260101-WA0036.jpg", 4032, 2268],
    ["WhatsApp photo, tall", "IMG-20260101-WA0000.jpg", 2339, 4160],
    ["saved web picture", "128171.webp", 1206, 2144],
  ])("does not flag a 16:9 photo that lost its camera data: %s", (_, filename, width, height) => {
    expect(looksLikeScreenshot({ ...base, filename, width, height, hasCameraExif: false })).toBe(false);
  });
  it("does not flag a chat photo even when it is as tall as a phone screen", () => {
    expect(
      looksLikeScreenshot({ ...base, filename: "IMG-20260101-WA0001.jpg", width: 1080, height: 2400, hasCameraExif: false }),
    ).toBe(false);
  });
  it("does not flag a panorama with no camera data", () => {
    expect(looksLikeScreenshot({ ...base, width: 9000, height: 2400, hasCameraExif: false })).toBe(false);
  });
  it.each([[1080, 2160], [1170, 2532], [1220, 2712], [2400, 1080], [1080, 2520]])(
    "still catches the modern screen shape %i x %i with no camera data",
    (width, height) => {
      expect(looksLikeScreenshot({ ...base, filename: "128365.jpg", width, height, hasCameraExif: false })).toBe(true);
    },
  );
  it("still catches a 16:9 screenshot by its name", () => {
    expect(
      looksLikeScreenshot({ ...base, filename: "Screenshot_1.png", width: 1080, height: 1920, hasCameraExif: false }),
    ).toBe(true);
  });
});
