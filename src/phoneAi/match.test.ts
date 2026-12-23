import { describe, expect, it } from "vitest";
import { averageUnit, matchPhotos as match, parseGroups, promptsFor, requestOf, type WordGroup } from "./match";

const matchPhotos = (...args: Parameters<typeof match>) => match(...args).groups;
const f = (...n: number[]) => Float32Array.from(n);

describe("requestOf", () => {
  const names = (chosen: string[], own: string) => parseGroups(requestOf(chosen, own)).map((g) => g.name);
  it("joins the tapped groups and the user's own words", () => {
    expect(requestOf(["Food", "Hotel room"], "")).toBe("Food, Hotel room");
    expect(names(["Food"], "sushi, my cat")).toEqual(["Food", "sushi", "my cat"]);
    expect(requestOf([], "  ")).toBe("");
  });
  it("understands a whole sentence next to tapped groups", () => {
    expect(names(["Food"], "sort into sushi and cats")).toEqual(["Food", "sushi", "cats"]);
  });
  it("makes one group of a word that was also tapped", () => {
    expect(names(["Food"], "food, cats")).toEqual(["Food", "cats"]);
  });
});

describe("parseGroups", () => {
  it("makes one group per comma item", () => {
    expect(parseGroups("food, beach, selfies")).toEqual([
      { name: "food", words: ["food"] },
      { name: "beach", words: ["beach"] },
      { name: "selfies", words: ["selfies"] },
    ]);
  });
  it("keeps 'food and drinks' as one group that matches either word", () => {
    expect(parseGroups("food and drinks, beach")[0]).toEqual({ name: "food and drinks", words: ["food", "drinks"] });
  });
  it("splits the last 'and' of a list into two groups", () => {
    expect(parseGroups("sort into food, views and selfies").map((g) => g.name)).toEqual(["food", "views", "selfies"]);
    expect(parseGroups("beach and food").map((g) => g.name)).toEqual(["beach", "food"]);
    expect(parseGroups("food, beach, and selfies").map((g) => g.name)).toEqual(["food", "beach", "selfies"]);
  });
  it("always joins words around &", () => {
    expect(parseGroups("beach, food & drinks")[1]).toEqual({ name: "food & drinks", words: ["food", "drinks"] });
  });
  it("drops repeats and empty items", () => {
    expect(parseGroups("Food,, food , ")).toEqual([{ name: "Food", words: ["Food"] }]);
    expect(parseGroups("  ")).toEqual([]);
  });
});

describe("parseGroups in Indonesian", () => {
  it("shows the typed name and matches the English word", () => {
    expect(parseGroups("makanan, pantai")).toEqual([
      { name: "makanan", words: ["food"] },
      { name: "pantai", words: ["beach"] },
    ]);
  });
  it("reads 'dan' like 'and'", () => {
    expect(parseGroups("makanan dan minuman, pantai")[0]).toEqual({ name: "makanan dan minuman", words: ["food", "drinks"] });
    expect(parseGroups("makanan, pantai dan gunung").map((g) => g.name)).toEqual(["makanan", "pantai", "gunung"]);
  });
  it("drops the asking part", () => {
    expect(parseGroups("tolong urutkan foto saya menjadi makanan, pantai").map((g) => g.name)).toEqual(["makanan", "pantai"]);
    expect(parseGroups("kelompokkan ke makanan dan pantai").map((g) => g.name)).toEqual(["makanan", "pantai"]);
  });
});

describe("parseGroups with people", () => {
  it("marks people groups instead of sending them to the picture model", () => {
    expect(parseGroups("orang, tanpa orang, food")).toEqual([
      { name: "orang", words: [], people: "with" },
      { name: "tanpa orang", words: [], people: "without" },
      { name: "food", words: ["food"] },
    ]);
  });
  it("can join people with another word", () => {
    expect(parseGroups("people and animals, beach")[0]).toEqual({ name: "people and animals", words: ["animals"], people: "with" });
  });
});

describe("promptsFor", () => {
  it("asks each word two ways, as tested", () => {
    expect(promptsFor("food")).toEqual(["food", "this is a photo of food."]);
  });
});

describe("averageUnit", () => {
  it("averages directions, ignoring length", () => {
    const v = averageUnit([f(10, 0), f(0, 1)]);
    expect(v[0]).toBeCloseTo(Math.SQRT1_2);
    expect(v[1]).toBeCloseTo(Math.SQRT1_2);
  });
});

describe("matchPhotos", () => {
  const everyday = [f(0.2, 0, 0.98), f(0, 0.2, 0.98), f(0, 0, 1), f(0.1, 0.1, 0.99)];
  const groups: WordGroup[] = [
    { name: "food and drinks", words: ["food", "drinks"] },
    { name: "beach", words: ["beach"] },
  ];
  const words = { food: [f(1, 0, 0)], drinks: [f(0.6, 0, 0.8)], beach: [f(0, 0, 1), f(0, 1, 0)] };

  it("puts each photo in its closest group, in the order typed", () => {
    const out = matchPhotos(groups, words, everyday, { a: f(0, 1, 0), b: f(1, 0, 0) });
    expect(out).toEqual([
      { name: "food and drinks", photoIds: ["b"] },
      { name: "beach", photoIds: ["a"] },
    ]);
  });
  it("sends a photo to Not sure when everyday words fit as well", () => {
    expect(matchPhotos(groups, words, everyday, { x: f(0, 0.05, 1) }, { sureEnough: 100 })).toEqual([{ name: "Not sure", photoIds: ["x"] }]);
  });
  it("puts unreadable photos in Not sure", () => {
    expect(matchPhotos(groups, words, everyday, { x: null })).toEqual([{ name: "Not sure", photoIds: ["x"] }]);
  });

  it("keeps screens and papers out of every group, unless the user put them there", () => {
    const photos = { a: f(0, 1, 0) };
    expect(matchPhotos(groups, words, everyday, photos, { notPhotos: new Set(["a"]) })).toEqual([{ name: "Not sure", photoIds: ["a"] }]);
    const corrections = [{ photoId: "a", vector: null, from: null, to: "beach" }];
    expect(matchPhotos(groups, words, everyday, photos, { notPhotos: new Set(["a"]), corrections })[0].name).toBe("beach");
  });
  it("drops a group for a photo that clearly fits a rival better, such as a portrait for selfies", () => {
    const rivals = { beach: [f(0, 0.8, 0.6)] };
    expect(matchPhotos(groups, words, everyday, { a: f(0, 1, 0) }, { rivals })[0].name).toBe("beach");
    expect(matchPhotos(groups, words, everyday, { a: f(0, 0.8, 0.6) }, { rivals: { beach: [f(0, 0.8, 0.6)] } })[0].name).toBe("Not sure");
  });

  describe("with people groups", () => {
    const beach: WordGroup = { name: "beach", words: ["beach"] };
    const people: WordGroup = { name: "people", words: [], people: "with" };
    const empty: WordGroup = { name: "no people", words: [], people: "without" };
    const selfies: WordGroup = { name: "selfies", words: ["selfies"] };
    const nothing = f(0, 0, 1);
    const w = { ...words, selfies: [f(0, 1, 0)] };
    const where = (gs: WordGroup[], photo: Float32Array | null, share?: number) =>
      matchPhotos(gs, w, everyday, { p: photo }, share === undefined ? {} : { personShare: { p: share } })[0].name;

    it("splits photos by whether a person was found", () => {
      expect(where([people, empty], nothing, 0.1)).toBe("people");
      expect(where([people, empty], nothing, 0)).toBe("no people");
    });
    it("ignores a tiny figure far away", () => {
      expect(where([people, empty], nothing, 0.01)).toBe("no people");
    });
    it("prefers people when a person fills a good part of the photo, else the place", () => {
      expect(where([beach, people], f(0, 1, 0), 0.4)).toBe("people");
      expect(where([beach, people], f(0, 1, 0), 0.05)).toBe("beach");
    });
    it("keeps a selfie in selfies", () => {
      expect(where([people, selfies], f(0, 1, 0), 0.6)).toBe("selfies");
    });
    it("is Not sure when the people check failed", () => {
      expect(where([people, empty], nothing)).toBe("Not sure");
    });
    it("keeps a screenshot with a face out of people", () => {
      expect(matchPhotos([people, empty], w, everyday, { p: nothing }, { personShare: { p: 0.4 }, notPhotos: new Set(["p"]) })[0].name).toBe("Not sure");
    });
    it("works when only people groups were typed", () => {
      expect(matchPhotos([people], {}, [], { p: nothing, q: nothing }, { personShare: { p: 0.3, q: 0 } })).toEqual([
        { name: "people", photoIds: ["p"] },
        { name: "Not sure", photoIds: ["q"] },
      ]);
    });
  });

  it("gives an unclear photo the group of the photos taken around it", () => {
    const near = f(0, 0.8, 0.6);
    const photos = { a: f(0, 1, 0), b: near };
    const at = (ms: number) => ({ a: { takenAt: 0 }, b: { takenAt: ms } });
    const strict = { sureEnough: 5 };
    expect(matchPhotos(groups, words, everyday, photos, { ...strict, moments: at(3600_000) })[1].name).toBe("Not sure");
    expect(matchPhotos(groups, words, everyday, photos, { ...strict, moments: at(60_000) })).toEqual([{ name: "beach", photoIds: ["a", "b"] }]);
  });
  it("lets the user's answer win over everything, and only for the groups it was about", () => {
    const corrections = [{ photoId: "a", vector: null, from: "beach", to: "food+drinks" }];
    expect(matchPhotos(groups, words, everyday, { a: f(0, 1, 0) }, { corrections })[0].name).toBe("food and drinks");
    expect(matchPhotos([groups[1]], words, everyday, { a: f(0, 1, 0) }, { corrections })[0].name).toBe("beach");
  });
});
