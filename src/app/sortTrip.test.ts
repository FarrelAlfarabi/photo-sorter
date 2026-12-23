import { describe, expect, it, vi } from "vitest";
import type { CleanupPlan } from "../core/cleanup";
import type { PhotoMeta } from "../core/types";
import { leftOutText, sortTrip, type SortTripInput } from "./sortTrip";

const T0 = Date.UTC(2026, 5, 1, 9);
const meta = (id: string, h = 0): PhotoMeta => ({ id, takenAt: T0 + h * 3600_000, width: 1, height: 1, filename: id });
const noCuts: CleanupPlan = { mode: "suggest-only", cuts: [], bursts: [] };
const speed = { perPhotoMs: [], failed: 1, loadMs: 0, wordsMs: 0, totalMs: 0, before: {} as never, after: {} as never };

function input(extra: Partial<SortTripInput> = {}): SortTripInput {
  return {
    request: "food",
    photos: [meta("a"), meta("b", 30)],
    cleanup: noCuts,
    uris: { a: "file://a", b: "file://b" },
    sorter: { sort: vi.fn(async (_r: string, photos: { id: string }[]) => ({ groups: [{ name: "food", photoIds: photos.map((p: { id: string }) => p.id) }], copies: [] as string[], speed })) },
    tzOffsetMinutes: 0,
    ...extra,
  };
}

describe("sortTrip", () => {
  it("answers 'by day' from time alone", async () => {
    const inp = input({ request: "by day" });
    const out = await sortTrip(inp);
    expect(out.source).toBe("time");
    expect(out.groups).toHaveLength(2);
    expect(inp.sorter!.sort).not.toHaveBeenCalled();
  });

  it("gives the model no time for a photo whose time is only a guess", async () => {
    const inp = input({ photos: [{ ...meta("a"), hasCameraExif: true, roughTime: true }] });
    await sortTrip(inp);
    expect(inp.sorter!.sort).toHaveBeenCalledWith("food", [{ id: "a", uri: "file://a" }], undefined);
  });

  it("sorts anything else with the model on the phone", async () => {
    const onProgress = vi.fn();
    const inp = input({ onProgress });
    const out = await sortTrip(inp);
    expect(inp.sorter!.sort).toHaveBeenCalledWith("food", [{ id: "a", uri: "file://a", moment: { takenAt: T0 } }, { id: "b", uri: "file://b", moment: { takenAt: T0 + 30 * 3600_000 } }], onProgress);
    expect(out).toEqual({
      groups: [{ name: "food", photoIds: ["a", "b"] }],
      source: "phone-ai",
      speed,
      unread: 1,
      leftOut: { duplicate: 0, blurry: 0, screenshot: 0, copy: 0 },
    });
  });

  it("gives each photo a key that changes when the photo was edited", async () => {
    const keyOf = async (changedAt?: number) => {
      const inp = input({ photos: [{ ...meta("a"), hasCameraExif: false, changedAt }] });
      await sortTrip(inp);
      return vi.mocked(inp.sorter!.sort).mock.calls[0][1][0].key;
    };
    expect(await keyOf(5)).toBe(await keyOf(5));
    expect(await keyOf(5)).not.toBe(await keyOf(6));
    // A scan saved by an older version does not say when the photo was changed.
    expect(await keyOf()).toBeUndefined();
  });

  it("does not trust the date of a photo that lost its camera data", async () => {
    const inp = input({ photos: [{ ...meta("a"), hasCameraExif: false }] });
    await sortTrip(inp);
    expect(inp.sorter!.sort).toHaveBeenCalledWith("food", [{ id: "a", uri: "file://a" }], undefined);
  });

  it("says so when the model is missing from the build, but 'by day' still works", async () => {
    await expect(sortTrip(input({ sorter: null }))).rejects.toThrow(/missing/i);
    expect((await sortTrip(input({ sorter: null, request: "per hari" }))).groups).toHaveLength(2);
  });

  it("counts near copies the sorter left out", async () => {
    const sorter = { sort: async () => ({ groups: [{ name: "food", photoIds: ["a"] }], copies: ["b"], speed }) };
    const { leftOut } = await sortTrip(input({ sorter }));
    expect(leftOut.copy).toBe(1);
    expect(leftOutText(leftOut)).toBe("Left out: 1 near copy. It is still on your phone.");
    expect(leftOutText({ ...leftOut, copy: 5 })).toBe("Left out: 5 near copies. They are still on your phone.");
  });

  describe("photos the clean up suggests removing", () => {
    const cleanup: CleanupPlan = {
      mode: "suggest-only",
      cuts: [
        { id: "copy", reason: "duplicate", keptId: "a" },
        { id: "smear", reason: "blurry" },
        { id: "shot", reason: "screenshot" },
      ],
      bursts: [{ bestId: "a", ids: ["a", "copy"] }],
    };
    const photos = [meta("a"), meta("copy"), meta("smear"), meta("shot"), meta("b", 30)];

    it.each(["by day", "food"])("stay out of every group: %s", async (request) => {
      const out = await sortTrip(input({ request, photos, cleanup }));
      expect(out.groups.flatMap((g) => g.photoIds)).toEqual(["a", "b"]);
      expect(out.leftOut).toEqual({ duplicate: 1, blurry: 1, screenshot: 1, copy: 0 });
    });

    it("counts only this trip's photos as left out", async () => {
      const out = await sortTrip(input({ request: "by day", photos: [meta("a"), meta("copy")], cleanup }));
      expect(out.leftOut).toEqual({ duplicate: 1, blurry: 0, screenshot: 0, copy: 0 });
    });
  });
});

describe("leftOutText", () => {
  it("says what was left out and that nothing was deleted", () => {
    expect(leftOutText({ duplicate: 3, blurry: 1, screenshot: 2, copy: 0 })).toBe(
      "Left out: 3 duplicates, 1 blurry photo, 2 screenshots. They are still on your phone.",
    );
  });
  it("skips empty kinds and uses the right word for one", () => {
    expect(leftOutText({ duplicate: 1, blurry: 0, screenshot: 0, copy: 0 })).toBe("Left out: 1 duplicate. It is still on your phone.");
  });
  it("is empty when nothing was left out", () => {
    expect(leftOutText({ duplicate: 0, blurry: 0, screenshot: 0, copy: 0 })).toBe("");
  });
});
