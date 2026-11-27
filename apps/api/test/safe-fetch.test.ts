import { describe, expect, it } from "vitest";
import { safeFetchBytes } from "../src/safe-fetch.js";

const resolve = async () => ["93.184.216.34"];

describe("safeFetchBytes", () => {
  it.each([
    ["a refused or broken connection", new TypeError("fetch failed")],
    ["a timeout", new DOMException("The operation was aborted due to timeout", "TimeoutError")],
  ])("says the address couldn't be reached after %s", async (_, failure) => {
    const fetchImpl = (async () => { throw failure; }) as typeof fetch;
    await expect(safeFetchBytes("https://example.com/a.png", { resolve, fetchImpl, maxBytes: 1000 }))
      .rejects.toMatchObject({ code: "validation_failed", message: "Couldn't reach that address." });
  });
});
