import { readFileSync } from "node:fs";
import { PNG } from "pngjs";
import { describe, expect, it } from "vitest";

const app = JSON.parse(readFileSync("app.json", "utf8")).expo;
const brand = /brand: "(#\w{6})"/.exec(readFileSync("src/ui/theme.ts", "utf8"))![1];

interface Pixel {
  hex: string;
  alpha: number;
  /** Distance from the middle, where 1 is the full width of the picture. */
  out: number;
}
function pixels(file: string): Pixel[] {
  const { width, height, data } = PNG.sync.read(readFileSync(file));
  return Array.from({ length: width * height }, (_, i) => ({
    hex: "#" + data.subarray(i * 4, i * 4 + 3).toString("hex"),
    alpha: data[i * 4 + 3],
    out: Math.hypot((i % width) + 0.5 - width / 2, Math.floor(i / width) + 0.5 - height / 2) / width,
  }));
}

/** Android cuts the icon into a circle, a square or a drop. Only a circle of 66 of the 108 units is never cut off. */
const SAFE = 33 / 108;

describe("the logo on Android", () => {
  const { foregroundImage, backgroundImage, monochromeImage, backgroundColor } = app.android.adaptiveIcon;

  it.each([["the logo", foregroundImage], ["the one colour logo", monochromeImage]])("keeps %s where no phone cuts it off", (_, file) => {
    const drawn = pixels(file).filter((p) => p.alpha > 0);
    expect(drawn.length).toBeGreaterThan(0);
    expect(drawn.reduce((most, p) => Math.max(most, p.out), 0)).toBeLessThanOrEqual(SAFE);
  });
  it("has the app's green behind it", () => {
    expect(backgroundColor).toBe(brand);
    expect(new Set(pixels(backgroundImage).map((p) => p.hex + p.alpha))).toEqual(new Set([brand + 255]));
  });
  it("still shows a picture when Android paints it in one colour", () => {
    const middle = pixels(monochromeImage).filter((p) => p.out < SAFE / 2);
    expect(middle.some((p) => p.alpha === 0)).toBe(true);
    expect(middle.some((p) => p.alpha === 255)).toBe(true);
  });
});

it("has a square logo without see-through parts, as Google Play asks", () => {
  const all = pixels(app.icon);
  expect(all.every((p) => p.alpha === 255)).toBe(true);
  expect(all[0].hex).toBe(brand);
});

it("opens with the logo on green, not with the sample picture of the app builder", () => {
  const splash = app.plugins.find((p: unknown) => Array.isArray(p) && p[0] === "expo-splash-screen")?.[1];
  expect(splash).toMatchObject({ image: app.android.adaptiveIcon.foregroundImage, backgroundColor: brand });
});
