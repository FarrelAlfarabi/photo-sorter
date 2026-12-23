import { describe, expect, it } from "vitest";
import fixture from "./tokenizer.fixture.json";
import { tokenize } from "./tokenizer";

// The fixture was made with the official Hugging Face tokenizer for the same model.
describe("tokenize", () => {
  it.each(fixture as [string, number[]][])("turns %j into the same numbers as the official tokenizer", (text, ids) => {
    expect(tokenize(text)).toEqual(ids);
  });

  it("cuts very long text to the 64 the model reads and still ends properly", () => {
    const ids = tokenize("beach ".repeat(200));
    expect(ids).toHaveLength(64);
    expect(ids[62]).toBe(2178);
    expect(ids[63]).toBe(1);
  });
});
