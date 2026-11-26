import { describe, expect, it } from "vitest";
import { sendModeFromEnv } from "../src/publishing/mode.js";

describe("send mode", () => {
  it("is a dry run unless set to live exactly, and refuses typos", () => {
    expect(sendModeFromEnv(undefined, "PUBLISH_MODE")).toBe("dry_run");
    expect(sendModeFromEnv("", "PUBLISH_MODE")).toBe("dry_run");
    expect(sendModeFromEnv("dry_run", "PUBLISH_MODE")).toBe("dry_run");
    expect(sendModeFromEnv("live", "PUBLISH_MODE")).toBe("live");
    for (const bad of ["LIVE", "true", "yes", "live "]) expect(() => sendModeFromEnv(bad, "PUBLISH_MODE")).toThrow(/PUBLISH_MODE/);
  });
});
