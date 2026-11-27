import { describe, expect, it } from "vitest";
import { fontStack, missingFonts } from "../lib/fonts";

describe("brand fonts on a canvas", () => {
  it("always ends in a plain sans-serif, so a missing font never becomes Times", () => {
    expect(fontStack("Inter")).toMatch(/^"Inter", .*sans-serif$/);
    expect(fontStack()).toMatch(/sans-serif$/);
  });
  it("names the fonts this device can't draw", () => {
    // a font that exists changes the width of at least one of the two baselines
    const measure = (font: string) => (font.includes('"Fraunces"') ? 500 : font.endsWith("monospace") ? 300 : 200);
    expect(missingFonts(["Fraunces", "Inter", "Inter", ""], measure)).toEqual(["Inter"]);
  });
});
