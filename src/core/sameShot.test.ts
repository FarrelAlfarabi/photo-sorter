import { describe, expect, it } from "vitest";
import { compareShots, isSameShot } from "./sameShot";

const W = 90;
const H = 80;
type Paint = (x: number, y: number) => number;
/** A made up street: sky, a row of houses, a road. Coordinates may be fractions, so the camera can move and zoom. */
const street: Paint = (x, y) => {
  if (y < 25 + 6 * Math.sin(x / 9)) return 210 - y;
  if (y < 55) return 70 + 55 * (Math.floor(x / 11) % 2) + 30 * (Math.floor(y / 8) % 2);
  return 120 + 25 * Math.sin((x + 2 * y) / 7);
};
const shoot = (scene: Paint, { dx = 0, dy = 0, zoom = 1, light = 1 } = {}) =>
  Uint8Array.from({ length: W * H }, (_, i) => {
    const [x, y] = [i % W, Math.floor(i / W)];
    return Math.max(0, Math.min(255, Math.round(light * scene((x - 45) / zoom + 45 + dx, (y - 40) / zoom + 40 + dy))));
  });
const withPerson = (scene: Paint): Paint => (x, y) => (x > 60 && x < 69 && y > 35 && y < 66 ? 20 : scene(x, y));

describe("isSameShot", () => {
  const first = shoot(street);
  it("matches the same picture", () => expect(isSameShot(first, first)).toBe(true));
  it("matches when the hand moved a little between two shots", () => {
    expect(isSameShot(first, shoot(street, { dx: 2, dy: -3 }))).toBe(true);
    expect(isSameShot(first, shoot(street, { dx: 1, zoom: 1.05 }))).toBe(true);
  });
  it("matches when the camera picked another brightness", () => expect(isSameShot(first, shoot(street, { light: 0.85 }))).toBe(true));
  it("does not match when a person walked in, even if everything else is the same", () => {
    expect(isSameShot(first, shoot(withPerson(street)))).toBe(false);
    expect(isSameShot(shoot(withPerson(street), { dx: 2 }), first)).toBe(false);
  });
  it("does not match another view of the same place", () => expect(isSameShot(first, shoot(street, { dx: 16 }))).toBe(false));
  it("does not match a different picture", () => expect(isSameShot(first, shoot((x, y) => 128 + 90 * Math.sin(x / 6) * Math.cos(y / 5)))).toBe(false));
  it("matches two equal blank pictures but not a blank one and a street", () => {
    const blank = new Uint8Array(W * H).fill(9);
    expect(isSameShot(blank, blank)).toBe(true);
    expect(isSameShot(blank, first)).toBe(false);
  });
  it("gives the same answer whichever photo comes first", () => {
    const other = shoot(street, { dx: 3, dy: 2 });
    expect(isSameShot(first, other)).toBe(isSameShot(other, first));
    expect(compareShots(first, other).match).toBeGreaterThan(0.95);
  });
  it("is quick enough to run on every pair of photos taken seconds apart", () => {
    const other = shoot(street, { dx: 2 });
    const start = performance.now();
    for (let i = 0; i < 100; i++) isSameShot(first, other);
    expect(performance.now() - start).toBeLessThan(1500);
  });
});
