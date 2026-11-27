import { describe, expect, it } from "vitest";
import { botUserAgent, createHostPacer, createWebGuard, robotsCrawlDelay, robotsExcludePaths } from "../src/index.js";

const resolve = async () => ["93.184.216.34"];

/** A clock that only moves when something sleeps. */
function fakeClock() {
  let t = 0;
  const slept: number[] = [];
  return { slept, now: () => t, sleep: async (ms: number) => void (slept.push(ms), (t += ms)) };
}

function site(files: Record<string, { status?: number; body?: string }>) {
  const asked: string[] = [];
  const clock = fakeClock();
  const fetchImpl = (async (url: string) => {
    asked.push(url);
    const f = files[url] ?? { status: 404 };
    return new Response(f.body ?? "", { status: f.status ?? 200 });
  }) as unknown as typeof fetch;
  const guard = createWebGuard({ resolve, fetchImpl, pacer: createHostPacer(clock) });
  return { guard, asked, clock };
}

describe("bot identity", () => {
  it("names itself with the temporary address until one is configured", () => {
    expect(botUserAgent()).toBe("ArcaticBot/1.0 (+https://arcatic.vercel.app/bot)");
    expect(botUserAgent("https://brand.example/")).toBe("ArcaticBot/1.0 (+https://brand.example/bot)");
    expect(botUserAgent("not an address")).toBe("ArcaticBot/1.0 (+https://arcatic.vercel.app/bot)");
  });
});

describe("pacing", () => {
  it("leaves a second between requests to one host, more when asked, and none across hosts", async () => {
    const clock = fakeClock();
    const pacer = createHostPacer(clock);
    await pacer.wait("a.example");
    await pacer.wait("b.example");
    expect(clock.slept).toEqual([]);
    await pacer.wait("a.example");
    await pacer.wait("a.example", 3_000);
    expect(clock.slept).toEqual([1_000, 3_000]);
  });
});

describe("web guard", () => {
  it("asks robots.txt once, then reads with the site's Crawl-delay between pages", async () => {
    const { guard, asked, clock } = site({
      "https://shop.example/robots.txt": { body: "User-agent: *\nCrawl-delay: 4\nDisallow: /private" },
      "https://shop.example/a": { body: "a" },
      "https://shop.example/b": { body: "b" },
    });
    await guard.fetchBytes("https://shop.example/a", { maxBytes: 100 });
    await guard.fetchBytes("https://shop.example/b", { maxBytes: 100 });
    expect(asked).toEqual(["https://shop.example/robots.txt", "https://shop.example/a", "https://shop.example/b"]);
    expect(clock.slept).toEqual([4_000, 4_000]);
    await expect(guard.fetchBytes("https://shop.example/private/x", { maxBytes: 100 })).rejects.toThrow(/robots\.txt/);
    expect(asked).not.toContain("https://shop.example/private/x");
  });

  it("reads nothing when the delay is longer than we wait or robots.txt can't be checked", async () => {
    const slow = site({ "https://shop.example/robots.txt": { body: "User-agent: *\nCrawl-delay: 600" } });
    await expect(slow.guard.fetchBytes("https://shop.example/a", { maxBytes: 100 })).rejects.toThrow(/wait 600 seconds/);
    expect(slow.asked).toEqual(["https://shop.example/robots.txt"]);
    for (const status of [429, 503]) {
      const busy = site({ "https://shop.example/robots.txt": { status } });
      await expect(busy.guard.fetchBytes("https://shop.example/a", { maxBytes: 100 })).rejects.toThrow(/couldn't be checked/);
      expect(busy.asked).toEqual(["https://shop.example/robots.txt"]);
    }
  });

  it("gives a crawler the delay and our closed paths", async () => {
    const txt = "User-agent: ArcaticBot\nCrawl-delay: 2\nDisallow: /private\nDisallow: /*.pdf$\n\nUser-agent: *\nDisallow: /";
    expect(robotsCrawlDelay(txt)).toBe(2);
    expect(robotsExcludePaths(txt)).toEqual(["^/private", "^/.*\\.pdf$"]);
    const { guard } = site({ "https://shop.example/robots.txt": { body: txt } });
    expect(await guard.beforeRead(new URL("https://shop.example/"))).toEqual({ delaySeconds: 2, excludePaths: ["^/private", "^/.*\\.pdf$"] });
  });
});
