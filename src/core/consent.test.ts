import { describe, expect, it } from "vitest";
import { CONSENT_VERSION, canUpload, consentText } from "./consent";

describe("canUpload", () => {
  it("is false until the user agrees to the current wording", () => {
    expect(canUpload(null)).toBe(false);
    expect(canUpload({ version: CONSENT_VERSION - 1, agreed: true })).toBe(false);
    expect(canUpload({ version: CONSENT_VERSION, agreed: false })).toBe(false);
    expect(canUpload({ version: CONSENT_VERSION, agreed: true })).toBe(true);
  });
});

describe("consentText", () => {
  it("names the AI provider, what is sent, and that it can be turned off", () => {
    const t = consentText("Google Gemini");
    expect(t).toContain("Google Gemini");
    expect(t).toMatch(/512/);
    expect(t).toMatch(/location/i);
    expect(t).toMatch(/settings/i);
  });
});
