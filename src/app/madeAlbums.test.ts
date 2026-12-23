import { describe, expect, it } from "vitest";
import { parseMade } from "./madeAlbums";

const made = { names: ["Bali - food"], copies: ["7", "8"] };

describe("the albums made last", () => {
  it("are remembered, so Undo still works after leaving the screen", () => {
    expect(parseMade(JSON.stringify(made))).toEqual(made);
  });
  it("remember where each moved photo came from", () => {
    const moved = { names: ["Bali - food"], copies: [], moved: [{ id: "3", folder: "DCIM/Camera/", name: "a.jpg" }] };
    expect(parseMade(JSON.stringify(moved))).toEqual(moved);
    expect(parseMade('{"names":["a"],"copies":[],"moved":[{"id":3}]}')).toBeNull();
  });
  it("are nothing when there are none or the saved text is broken", () => {
    for (const text of [null, "", "{oops", "[]", "null", '{"names":[1],"copies":["7"]}', '{"names":["a"],"copies":[]}']) expect(parseMade(text)).toBeNull();
  });
});
