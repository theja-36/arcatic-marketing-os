import { describe, expect, it } from "vitest";
import { DEFAULT_UPLOAD_MAX_MB, uploadLimitMessage, uploadMaxBytes } from "../src/limits.js";

describe("upload limit", () => {
  it("defaults to 500 MB", () => {
    expect(uploadMaxBytes()).toBe(500 * 1048576);
    expect(uploadMaxBytes("")).toBe(500 * 1048576);
    expect(DEFAULT_UPLOAD_MAX_MB).toBe(500);
  });
  it("can be lowered (Free plan: 50)", () => {
    expect(uploadMaxBytes("50")).toBe(50 * 1048576);
    expect(uploadMaxBytes(50)).toBe(50 * 1048576);
  });
  it("can never be raised above the ceiling, and ignores junk", () => {
    expect(uploadMaxBytes("5000")).toBe(500 * 1048576);
    for (const bad of ["abc", "0", "-5", "NaN", "Infinity"]) expect(uploadMaxBytes(bad)).toBe(500 * 1048576);
  });
  it("explains the limit in plain words", () => {
    expect(uploadLimitMessage(50 * 1048576)).toBe("Files larger than 50 MB aren't supported in this environment. Choose a smaller file.");
  });
});
