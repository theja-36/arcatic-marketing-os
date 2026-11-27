import { describe, expect, it } from "vitest";
import { wrap } from "../lib/wrap-text";

// every character is 10 wide
const ctx = { measureText: (s: string) => ({ width: Array.from(s).length * 10 }) as TextMetrics };

describe("wrapping overlay text", () => {
  it("breaks between words and keeps typed line breaks", () => {
    expect(wrap(ctx, "one two three\nfour", 70)).toEqual(["one two", "three", "four"]);
  });
  it("cuts a word that is wider than the box instead of letting it run outside", () => {
    expect(wrap(ctx, "hi abcdefghij", 40)).toEqual(["hi", "abcd", "efgh", "ij"]);
  });
  it("wraps a script written without spaces", () => {
    expect(wrap(ctx, "新鲜烘焙的咖啡豆", 40)).toEqual(["新鲜烘焙", "的咖啡豆"]);
  });
  it("never splits a Telugu letter from its vowel sign", () => {
    const lines = wrap(ctx, "కాఫీకాఫీ", 30);
    expect(lines.join("")).toBe("కాఫీకాఫీ");
    for (const l of lines) expect(l).not.toMatch(/^[ా-ౖ]/);
  });
});
