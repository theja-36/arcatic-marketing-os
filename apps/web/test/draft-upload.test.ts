import { describe, expect, it, vi } from "vitest";
import { notAttachable, untilProcessed } from "../lib/draft-upload";
import type { MediaAsset } from "../lib/media";

const asset = (status: string, over: Partial<MediaAsset> = {}) => ({ id: "a", kind: "video", status, metadata: null, ...over }) as MediaAsset;
const answers = (...list: Array<MediaAsset | Error>) => vi.fn(async () => {
  const next = list.shift()!;
  if (next instanceof Error) throw next;
  return next;
});

describe("waiting for a video to be processed", () => {
  it("asks until it is ready, riding out a failed request", async () => {
    const load = answers(asset("processing"), new Error("offline"), asset("ready"));
    expect((await untilProcessed(asset("processing"), load, { waitMs: 0 })).status).toBe("ready");
    expect(load).toHaveBeenCalledTimes(3);
  });

  it("does not ask about a file that is already done", async () => {
    const load = answers();
    await untilProcessed(asset("ready"), load, { waitMs: 0 });
    expect(load).not.toHaveBeenCalled();
  });

  it("gives up after the last try, and stops when nobody is waiting", async () => {
    const load = vi.fn(async () => asset("processing"));
    expect((await untilProcessed(asset("processing"), load, { tries: 3, waitMs: 0 })).status).toBe("processing");
    expect(load).toHaveBeenCalledTimes(3);
    load.mockClear();
    await untilProcessed(asset("processing"), load, { waitMs: 0, wanted: () => false });
    expect(load).not.toHaveBeenCalled();
  });
});

describe("whether an upload can be attached", () => {
  it("says yes only to ready images and video, and why not otherwise", () => {
    expect(notAttachable(asset("ready"))).toBeNull();
    expect(notAttachable(asset("ready", { kind: "image" }))).toBeNull();
    expect(notAttachable(asset("ready", { kind: "audio" }))).toMatch(/Only images and video/);
    expect(notAttachable(asset("failed", { metadata: { error: "Unreadable." } as never }))).toBe("Unreadable.");
    expect(notAttachable(asset("failed"))).toMatch(/couldn't be processed/);
    expect(notAttachable(asset("processing"))).toMatch(/Still being processed/);
  });
});
