import { describe, expect, it } from "vitest";
import { assertSafeUrl, isPrivateAddress } from "../src/url-safety.js";

const resolveTo = (...ips: string[]) => async () => ips;

describe("assertSafeUrl", () => {
  it("accepts public https URLs", async () => {
    await expect(assertSafeUrl("https://example.com/logo.png", { resolve: resolveTo("93.184.216.34") })).resolves.toBeInstanceOf(URL);
  });
  it.each([
    ["file:///etc/passwd", "1.1.1.1"],
    ["http://169.254.169.254/latest/meta-data", "169.254.169.254"],
    ["http://internal.example.com", "10.0.0.5"],
    ["https://evil.example.com", "::ffff:127.0.0.1"],
    ["http://localhost/x", "127.0.0.1"],
    ["https://user:pw@example.com", "93.184.216.34"],
    ["https://example.com:8080/", "93.184.216.34"],
  ])("rejects %s", async (url, ip) => {
    await expect(assertSafeUrl(url, { resolve: resolveTo(ip) })).rejects.toMatchObject({ code: "validation_failed" });
  });
  it("rejects when any resolved address is private (DNS rebinding with mixed answers)", async () => {
    await expect(assertSafeUrl("https://x.example", { resolve: resolveTo("93.184.216.34", "192.168.1.1") })).rejects.toThrow();
  });
});

describe("assertSafeUrl: a name that can't be looked up", () => {
  it("says so, and stays retryable for jobs", async () => {
    const resolve = async () => { throw Object.assign(new Error("getaddrinfo ENOTFOUND no-such-host.invalid"), { code: "ENOTFOUND" }); };
    await expect(assertSafeUrl("http://no-such-host.invalid/a.png", { resolve }))
      .rejects.toMatchObject({ code: "validation_failed", retryable: true, message: "That address couldn't be found. Check the spelling, or try again." });
  });
});

describe("isPrivateAddress", () => {
  it.each(["10.1.2.3", "172.16.0.1", "192.168.0.1", "127.0.0.1", "100.64.0.1", "::1", "fd00::1", "fe80::1"])("%s is private", (a) =>
    expect(isPrivateAddress(a)).toBe(true));
  it.each(["8.8.8.8", "1.1.1.1", "2606:4700::1111"])("%s is public", (a) => expect(isPrivateAddress(a)).toBe(false));
});

// Regression: each of these reached loopback or cloud metadata before 2026-11-26 (audit D-01).
describe("assertSafeUrl: IPv6 and trailing-dot bypasses", () => {
  const publicDns = async () => ["93.184.216.34"];
  it.each([
    "http://[::ffff:127.0.0.1]/", "http://[::ffff:169.254.169.254]/latest/meta-data", "http://[::ffff:7f00:1]/",
    "http://[::127.0.0.1]/", "http://[2002:7f00:1::]/", "http://[64:ff9b::7f00:1]/", "http://[fec0::1]/", "http://[2001:0:4136:e378::1]/",
    "http://metadata.google.internal./", "http://localhost./", "http://printer.local./",
  ])("rejects %s", async (url) => {
    await expect(assertSafeUrl(url, { resolve: publicDns })).rejects.toMatchObject({ code: "validation_failed" });
  });
  it("rejects a hostname that resolves to a mapped or tunnelled address", async () => {
    for (const ip of ["::ffff:a9fe:a9fe", "2002:0a00:0001::", "0:0:0:0:0:ffff:10.0.0.1", "fe80::1%en0", "not-an-address:zz"]) {
      await expect(assertSafeUrl("https://x.example/", { resolve: async () => [ip] })).rejects.toThrow();
    }
  });
  it("still accepts public IPv6", async () => {
    await expect(assertSafeUrl("https://[2606:4700::1111]/", { resolve: publicDns })).resolves.toBeInstanceOf(URL);
  });
});
