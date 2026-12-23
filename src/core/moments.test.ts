import { describe, expect, it } from "vitest";
import { cluePhotos, findMoments, momentCards, momentTitle, photosIn, saveMoment, spread, type Shot } from "./moments";

const day = (n: number) => new Date(Date.UTC(2026, 0, 1 + n)).toISOString().slice(0, 10);
let id = 0;
const shots = (n: number, count: number, more: Partial<Shot> = {}): Shot[] =>
  Array.from({ length: count }, (_, i) => ({ id: `s${id++}`, day: day(n), takenAt: Date.UTC(2026, 0, 1 + n) + i * 60_000, filename: "IMG_1.jpg", uri: "", ...more }));
/** `perDay` photos on every day from `from` up to, not including, `to`. */
const daily = (from: number, to: number, perDay: number) => Array.from({ length: to - from }, (_, i) => shots(from + i, perDay)).flat();
const spans = (photos: Shot[], away?: Map<string, boolean>) => findMoments(photos, away).map((m) => [m.from, m.to]);

describe("findMoments", () => {
  it("finds days with far more photos than usual, with nothing but dates", () => {
    const out = findMoments([...daily(0, 100, 3), ...daily(100, 104, 60), ...daily(104, 150, 3)]);
    expect(out).toMatchObject([{ from: day(100), to: day(103), count: 240, away: false }]);
  });
  it("finds nothing in steady everyday photos, few or many a day", () => {
    expect(findMoments(daily(0, 200, 3))).toEqual([]);
    expect(findMoments(daily(0, 200, 40))).toEqual([]);
    expect(findMoments([])).toEqual([]);
  });
  it("asks for more from someone who takes many photos every day", () => {
    const life = [...daily(0, 100, 40), ...daily(103, 200, 40)];
    expect(spans([...life, ...daily(100, 103, 60)])).toEqual([]);
    expect(spans([...life, ...daily(100, 103, 200)])).toEqual([[day(100), day(102)]]);
  });
  it("finds the first moment on a new phone with nothing else on it", () => {
    expect(spans(daily(0, 5, 50))).toEqual([[day(0), day(4)]]);
  });
  it("finds a moment that is still going on", () => {
    expect(spans([...daily(0, 200, 10), ...daily(200, 203, 80)])).toEqual([[day(200), day(202)]]);
  });
  it("includes calmer days at the edges and one quiet day in the middle", () => {
    const photos = [...shots(10, 8), ...shots(11, 60), ...shots(13, 50), ...shots(14, 6)];
    expect(spans(photos)).toEqual([[day(10), day(14)]]);
  });
  it("keeps two moments apart when there are quiet days between them, newest first", () => {
    expect(spans([...shots(10, 40), ...shots(13, 40)])).toEqual([[day(13), day(13)], [day(10), day(10)]]);
  });
  it("finds a long trip of a month", () => {
    expect(spans([...daily(0, 100, 2), ...daily(100, 130, 40), ...daily(130, 200, 2)])).toEqual([[day(100), day(129)]]);
  });
  it("is not set off by screenshots or a pile of chat pictures, but counts them inside a moment", () => {
    const chat = shots(10, 80, { roughTime: true, filename: "IMG-20260111-WA0001.jpg" });
    const screens = shots(20, 80, { filename: "Screenshot_1.jpg" });
    expect(findMoments([...chat, ...screens])).toEqual([]);
    expect(findMoments([...chat, ...shots(10, 30)])[0].count).toBe(110);
  });
  it("shows a few previews from the whole period, never a screenshot or chat picture", () => {
    const chat = shots(10, 30, { roughTime: true });
    const first = shots(10, 30);
    const last = shots(11, 30);
    const [m] = findMoments([...chat, ...first, ...last]);
    expect(m.previews).toHaveLength(4);
    expect(m.previews.filter((p) => chat.includes(p))).toEqual([]);
    expect(first).toContain(m.previews[0]);
    expect(last).toContain(m.previews[3]);
  });
});

describe("place and time zone as an extra clue", () => {
  const calm = [...daily(0, 100, 2), ...daily(100, 104, 6), ...daily(104, 150, 2)];
  const away = new Map([100, 101, 102, 103].map((n) => [day(n), true] as const));
  it("finds a calm time away that dates alone would miss", () => {
    expect(spans(calm)).toEqual([]);
    expect(findMoments(calm, away)).toMatchObject([{ from: day(100), to: day(103), away: true }]);
  });
  it("needs more than one day away, so an errand is not a moment", () => {
    expect(spans(calm, new Map([[day(100), true]]))).toEqual([]);
  });
  it("never takes a busy period away because it was at home", () => {
    const party = [...daily(0, 100, 2), ...shots(100, 60)];
    expect(findMoments(party, new Map([[day(100), false]]))).toMatchObject([{ from: day(100), away: false }]);
  });
});

describe("cluePhotos", () => {
  it("takes one real camera photo per day, newest days first", () => {
    const a = shots(1, 3);
    const b = shots(2, 1);
    const out = cluePhotos([...shots(3, 2, { roughTime: true }), ...a, ...b], 9);
    expect([...out.keys()]).toEqual([day(2), day(1)]);
    expect(a.map((p) => p.id)).toContain(out.get(day(1)));
    expect(cluePhotos([...a, ...b], 1).size).toBe(1);
  });
});

describe("what the user said about a moment", () => {
  const photos = [...daily(0, 100, 2), ...daily(100, 104, 60), ...daily(104, 150, 2)];
  it("shows the user's name and dates instead of the suggestion", () => {
    const saved = [{ from: day(99), to: day(104), name: "Hong Kong" }];
    expect(momentCards(photos, new Map(), saved)).toMatchObject([{ from: day(99), to: day(104), name: "Hong Kong", count: 244 }]);
  });
  it("keeps a hidden moment away", () => {
    expect(momentCards(photos, new Map(), [{ from: day(100), to: day(103), hidden: true }])).toEqual([]);
  });
  it("still suggests a period when only a small part of it was named", () => {
    const cards = momentCards(photos, new Map(), [{ from: day(100), to: day(100), name: "Flight" }]);
    expect(cards.map((c) => c.name)).toEqual([undefined, "Flight"]);
  });
  it("does not show a named moment whose photos are all gone", () => {
    expect(momentCards([], new Map(), [{ from: day(1), to: day(2), name: "Gone" }])).toEqual([]);
  });
  it("replaces what was said before about the same days", () => {
    const a = { from: day(1), to: day(4), name: "HK" };
    const other = { from: day(20), to: day(21), name: "Party" };
    const b = { from: day(1), to: day(5), name: "Hong Kong" };
    expect(saveMoment([a, other], b)).toEqual([other, b]);
  });
});

describe("spread", () => {
  it("picks photos from the whole period", () => {
    const photos = shots(1, 10);
    expect(spread(photos, 4)).toEqual([photos[0], photos[3], photos[6], photos[9]]);
    expect(spread(photos.slice(0, 2), 4)).toEqual(photos.slice(0, 2));
    expect(spread(photos, 1)).toEqual([photos[0]]);
    expect(spread([], 4)).toEqual([]);
  });
});

describe("photosIn and momentTitle", () => {
  it("has both days in full", () => {
    expect(photosIn(daily(0, 10, 1), { from: day(2), to: day(4) })).toHaveLength(3);
  });
  it("writes the dates in plain words", () => {
    expect(momentTitle({ from: "2026-10-24", to: "2026-10-30" })).toBe("24 to 30 Oct 2026");
    expect(momentTitle({ from: "2026-10-24", to: "2026-10-24" })).toBe("24 Oct 2026");
    expect(momentTitle({ from: "2026-10-24", to: "2026-10-30", name: " Hong Kong " })).toBe("Hong Kong");
  });
});
