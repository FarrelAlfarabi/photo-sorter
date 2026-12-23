import { describe, expect, it } from "vitest";
import { copyAlbums } from "./copyAlbums";
import type { MadeAlbums } from "./madeAlbums";

const plan = [{ name: "HK - Food", photoIds: ["1", "2", "bad"] }, { name: "HK - Beach", photoIds: ["3"] }];
const phone = async (id: string, name: string) => {
  if (id === "bad") throw new Error("cannot read");
  return { id: `c${id}`, albumId: name };
};

describe("copyAlbums", () => {
  it("copies every photo, and one that fails does not stop the rest", async () => {
    const steps: string[] = [];
    const made = await copyAlbums(plan, phone, async () => {}, (d, t) => steps.push(`${d}/${t}`));
    expect(made).toEqual({ names: ["HK - Food", "HK - Beach"], copies: ["c1", "c2", "c3"] });
    expect(steps).toEqual(["1/4", "2/4", "3/4", "4/4"]);
  });
  it("adds to the albums made before, so one undo takes back all of them", async () => {
    const before = { names: ["HK - Food"], copies: ["c1"] };
    const made = await copyAlbums([plan[1]], phone, async () => {}, () => {}, before);
    expect(made).toEqual({ names: ["HK - Food", "HK - Beach"], copies: ["c1", "c3"] });
    expect(before.copies).toEqual(["c1"]);
  });
  it("writes down each copy at once, so undo still knows them when Android closes the app halfway", async () => {
    const saved: MadeAlbums[] = [];
    await copyAlbums(plan, phone, async (made) => void saved.push(structuredClone(made)), () => {});
    expect(saved.map((m) => m.copies)).toEqual([["c1"], ["c1", "c2"], ["c1", "c2", "c3"]]);
    expect(saved[0].names).toEqual(["HK - Food"]);
  });
});
