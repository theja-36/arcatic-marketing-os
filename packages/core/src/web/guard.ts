import { AppError } from "../errors.js";
import type { Resolver } from "../url-safety.js";
import { botUserAgent } from "./bot.js";
import { robotsAllows, robotsCrawlDelay, robotsExcludePaths } from "./robots.js";
import { safeFetchBytes, type FetchedBytes, type SafeFetchOptions } from "./safe-fetch.js";

/** At least this long between two requests to the same host. */
export const MIN_GAP_MS = 1_000;
/** A longer Crawl-delay than this is more than we wait, so nothing is read. */
export const MAX_CRAWL_DELAY_S = 10;
const MAX_ROBOTS_BYTES = 200_000;

export interface HostPacer {
  /** Resolves when it is this caller's turn to send a request to `host`. */
  wait(host: string, gapMs?: number): Promise<void>;
}

/** One per process: callers for the same host queue up behind each other. */
export function createHostPacer(opts: { minGapMs?: number; now?: () => number; sleep?: (ms: number) => Promise<void> } = {}): HostPacer {
  const minGap = opts.minGapMs ?? MIN_GAP_MS;
  const now = opts.now ?? Date.now;
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((done) => setTimeout(done, ms)));
  const last = new Map<string, number>();
  return {
    async wait(host, gapMs = 0) {
      const t = now();
      const at = Math.max(t, (last.get(host) ?? -Infinity) + Math.max(minGap, gapMs));
      last.set(host, at);
      if (last.size > 2_000) for (const [h, used] of last) if (used < t - 60_000) last.delete(h);
      if (at > t) await sleep(at - t);
    },
  };
}

export interface ReadRules {
  /** how long the crawl should leave between pages, in seconds */
  delaySeconds: number;
  excludePaths: string[];
}

type GuardedOptions = Pick<SafeFetchOptions, "timeoutMs" | "checkUrl">;

export interface WebGuard {
  userAgent: string;
  allowed(url: URL, opts?: GuardedOptions): Promise<boolean>;
  /** robots check and this host's turn; throws when the site says no. For reads done by a crawler. */
  beforeRead(url: URL, opts?: GuardedOptions): Promise<ReadRules>;
  /** A page or file, checked against robots.txt and paced on every redirect hop. */
  fetchBytes(url: string, opts: Omit<SafeFetchOptions, "resolve" | "fetchImpl" | "userAgent">): Promise<FetchedBytes>;
}

/**
 * The only way Arcatic reads other people's sites: it names itself, asks robots.txt first and
 * leaves a gap between requests. robots.txt is remembered for the life of one guard, so make a
 * new one for each piece of work.
 */
export function createWebGuard(o: { resolve: Resolver; fetchImpl?: typeof fetch; userAgent?: string; pacer?: HostPacer }): WebGuard {
  const userAgent = o.userAgent ?? botUserAgent();
  const pacer = o.pacer ?? createHostPacer();
  const files = new Map<string, Promise<string>>();
  const base = { resolve: o.resolve, fetchImpl: o.fetchImpl, userAgent };

  /** A missing file allows everything; one we can't check allows nothing. */
  async function load(origin: string, opts: GuardedOptions): Promise<string> {
    try {
      const res = await safeFetchBytes(`${origin}/robots.txt`, {
        ...base, maxBytes: MAX_ROBOTS_BYTES, accept: "text/plain", timeoutMs: opts.timeoutMs,
        checkUrl: async (url) => { await opts.checkUrl?.(url); await pacer.wait(new URL(url).host); },
      });
      return new TextDecoder().decode(res.bytes);
    } catch (e) {
      const status = e instanceof AppError ? (e.details as { status?: number } | undefined)?.status : undefined;
      if (status !== undefined && status >= 400 && status < 500 && status !== 429) return "";
      throw new AppError("validation_failed", "The site's robots.txt couldn't be checked, so nothing was read. Try again later.", { retryable: true, cause: e });
    }
  }

  function robots(origin: string, opts: GuardedOptions): Promise<string> {
    let file = files.get(origin);
    if (!file) {
      file = load(origin, opts);
      files.set(origin, file);
      file.catch(() => files.delete(origin));
    }
    return file;
  }

  const allowed: WebGuard["allowed"] = async (url, opts = {}) => robotsAllows(await robots(url.origin, opts), url.pathname + url.search);

  const beforeRead: WebGuard["beforeRead"] = async (url, opts = {}) => {
    if (!(await allowed(url, opts))) throw new AppError("validation_failed", "The site's robots.txt asks automated readers not to open that page.");
    const txt = await robots(url.origin, opts);
    const asked = robotsCrawlDelay(txt);
    if (asked > MAX_CRAWL_DELAY_S) throw new AppError("validation_failed", `The site asks automated readers to wait ${Math.ceil(asked)} seconds between pages, which is longer than we wait. Nothing was read.`);
    await pacer.wait(url.host, asked * 1000);
    return { delaySeconds: Math.max(MIN_GAP_MS / 1000, asked), excludePaths: robotsExcludePaths(txt) };
  };

  return {
    userAgent,
    allowed,
    beforeRead,
    fetchBytes: (url, opts) => safeFetchBytes(url, {
      ...opts, ...base,
      checkUrl: async (hop) => {
        await opts.checkUrl?.(hop);
        await beforeRead(new URL(hop), { timeoutMs: opts.timeoutMs, checkUrl: opts.checkUrl });
      },
    }),
  };
}
