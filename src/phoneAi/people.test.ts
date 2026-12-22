import { describe, expect, it } from "vitest";
import { aboutPeople, biggestPerson, peopleKind } from "./people";

describe("peopleKind", () => {
  it.each(["people", "People", "with people", "photos with people", "a person", "orang", "ada orang", "foto dengan orang", "manusia"])(
    "wants photos with people: %s", (w) => expect(peopleKind(w)).toBe("with"));
  it.each(["no people", "without people", "photos without people", "tanpa orang", "foto tanpa orang", "tidak ada orang"])(
    "wants photos without people: %s", (w) => expect(peopleKind(w)).toBe("without"));
  it.each(["food", "selfies", "people dancing", "friends"])("leaves other words to the picture model: %s", (w) =>
    expect(peopleKind(w)).toBeNull());
});

describe("biggestPerson", () => {
  it("gives the share of the photo that the biggest sure person covers", () => {
    expect(biggestPerson([[0.9, 0.1], [0.8, 0.3], [0.4, 0.9]])).toBe(0.3);
  });
  it("is zero when nobody is found", () => expect(biggestPerson([])).toBe(0));
});

describe("aboutPeople", () => {
  it("knows groups that are already about people", () => {
    for (const w of ["selfies", "family", "wedding", "kids", "friends"]) expect(aboutPeople(w)).toBe(true);
    for (const w of ["food", "beach", "city"]) expect(aboutPeople(w)).toBe(false);
  });
});
