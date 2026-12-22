import { describe, expect, it } from "vitest";
import { toEnglish } from "./translate";

describe("toEnglish", () => {
  it.each([
    ["makanan", "food"], ["Pantai", "beach"], ["gunung", "mountains"], ["hewan", "animals"], ["matahari terbenam", "sunset"],
    ["kamar hotel", "hotel room"], ["pernikahan", "wedding"], ["bunga", "flowers"], ["orang", "people"], ["swafoto", "selfies"],
  ])("knows common Indonesian groups: %s", (typed, english) => expect(toEnglish(typed)).toBe(english));

  it("drops 'photos of' in both languages", () => {
    expect(toEnglish("foto makanan")).toBe("food");
    expect(toEnglish("foto-foto pantai")).toBe("beach");
    expect(toEnglish("photos of food")).toBe("food");
  });
  it("leaves English and unknown words as typed", () => {
    expect(toEnglish("red cars")).toBe("red cars");
    expect(toEnglish("Beach")).toBe("Beach");
  });
  it("does not trip over words every object has", () => {
    expect(toEnglish("constructor")).toBe("constructor");
  });
});
