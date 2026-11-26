import { describe, expect, it } from "vitest";
import { canMakeJpeg, isAnimated } from "../lib/jpeg";

const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));
const chunk = (type: string, size = 0) => [0, 0, 0, size, ...ascii(type), ...Array<number>(size + 4).fill(0)];
const png = (...chunks: number[][]) => new Uint8Array([0x89, ...ascii("PNG\r\n"), 0x1a, 0x0a, ...chunks.flat()]);
const webp = (format: string, flags = 0) => new Uint8Array([...ascii("RIFF"), 0, 0, 0, 0, ...ascii("WEBP"), ...ascii(format), 10, 0, 0, 0, flags, 0, 0, 0]);

describe("JPEG copies", () => {
  it("are offered for PNG and WebP only", () => {
    expect([canMakeJpeg("image/png"), canMakeJpeg("image/webp")]).toEqual([true, true]);
    expect([canMakeJpeg("image/jpeg"), canMakeJpeg("image/gif"), canMakeJpeg("video/mp4"), canMakeJpeg(null)]).toEqual([false, false, false, false]);
  });
  it("tells animated PNG and WebP from still ones", () => {
    expect(isAnimated(png(chunk("IHDR", 13), chunk("pHYs", 9), chunk("IDAT", 4)))).toBe(false);
    expect(isAnimated(png(chunk("IHDR", 13), chunk("acTL", 8), chunk("IDAT", 4)))).toBe(true);
    expect(isAnimated(webp("VP8 "))).toBe(false);
    expect(isAnimated(webp("VP8X", 0x10))).toBe(false);   // transparency only
    expect(isAnimated(webp("VP8X", 0x12))).toBe(true);
    expect(isAnimated(new Uint8Array([0xff, 0xd8, 0xff]))).toBe(false);
  });
});
