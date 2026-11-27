import { AppError, assertSafeUrl, hostKey, robotsAllows, selectPages, scanHtml, stylesheetLinks, type Resolver, type SitePage } from "@arcatic/core";
import { safeFetchBytes } from "./safe-fetch.js";

const MAX_PAGES = 5;
const MAX_HTML = 1_500_000;
const MAX_CSS_BYTES = 500_000;
const MAX_STYLESHEETS = 2;
const PER_REQUEST_MS = 8_000;
const TOTAL_MS = 25_000;

export interface SiteRead {
  url: string;
  pages: SitePage[];
  skipped: Array<{ url: string; reason: string }>;
}

/**
 * A short, polite read of a business's own website, one request at a time: robots.txt, the home
 * page, then up to four more of its pages and the home page's style sheets. Every address is
 * checked against private ranges on every redirect, and redirects may not leave the site.
 */
export async function readSite(rawUrl: string, opts: { resolve: Resolver; fetchImpl?: typeof fetch; now?: () => number }): Promise<SiteRead> {
  const now = opts.now ?? Date.now;
  const deadline = now() + TOTAL_MS;
  const start = await assertSafeUrl(rawUrl, { resolve: opts.resolve });
  const site = hostKey(start.hostname);
  const skipped: SiteRead["skipped"] = [];
  const robots = new Map<string, string>();

  const sameSite = (url: string) => {
    const host = new URL(url).hostname;
    if (hostKey(host) !== site) throw new AppError("validation_failed", `The site redirects to ${host}. Enter that address instead if it is yours.`);
  };
  const get = (url: string, maxBytes: number, accept: string) => {
    const left = deadline - now();
    if (left <= 0) throw new AppError("validation_failed", "The site took too long to answer.");
    return safeFetchBytes(url, { resolve: opts.resolve, fetchImpl: opts.fetchImpl, maxBytes, timeoutMs: Math.min(PER_REQUEST_MS, left), accept, checkUrl: sameSite });
  };

  /** robots.txt per origin. A missing file allows everything; one we can't check allows nothing. */
  async function allowed(url: URL): Promise<boolean> {
    let txt = robots.get(url.origin);
    if (txt === undefined) {
      try {
        txt = new TextDecoder().decode((await get(`${url.origin}/robots.txt`, 200_000, "text/plain")).bytes);
      } catch (e) {
        const status = e instanceof AppError ? (e.details as { status?: number } | undefined)?.status : undefined;
        if (status === undefined || status < 400 || status >= 500) {
          throw new AppError("validation_failed", "The site's robots.txt couldn't be checked, so nothing was read. Try again later.");
        }
        txt = "";
      }
      robots.set(url.origin, txt);
    }
    return robotsAllows(txt, url.pathname + url.search);
  }

  async function page(url: string): Promise<{ url: string; html: string }> {
    const res = await get(url, MAX_HTML, "text/html,application/xhtml+xml");
    const type = res.contentType?.toLowerCase() ?? "";
    if (type && !type.includes("html")) throw new AppError("validation_failed", "That address is not a web page.");
    const charset = /charset=([\w-]+)/.exec(type)?.[1] ?? /<meta[^>]{0,200}charset=["']?([\w-]+)/i.exec(new TextDecoder("latin1").decode(res.bytes.subarray(0, 2048)))?.[1];
    let decoder: TextDecoder;
    try {
      decoder = new TextDecoder(charset ?? "utf-8");
    } catch {
      decoder = new TextDecoder();
    }
    return { url: res.finalUrl, html: decoder.decode(res.bytes) };
  }

  if (!(await allowed(start))) throw new AppError("validation_failed", "The site's robots.txt asks automated readers not to open that page.");
  const home = await page(start.toString());
  const pages: SitePage[] = [{ url: home.url, type: "home", html: home.html }];

  const links = scanHtml(home.html, home.url).links.filter((l) => /^https?:/.test(l)).map((url) => ({ url }));
  const wanted = selectPages(home.url, links, { max: 12, perType: 1 })
    .filter((p) => p.type !== "home" && p.type !== "blog")
    // the pages most likely to state facts about the business
    .sort((a, b) => order(a.type) - order(b.type));
  for (const next of wanted) {
    if (pages.length >= MAX_PAGES || now() >= deadline) break;
    try {
      if (!(await allowed(new URL(next.url)))) {
        skipped.push({ url: next.url, reason: "robots.txt asks us not to read it" });
        continue;
      }
      const read = await page(next.url);
      pages.push({ url: read.url, type: next.type, html: read.html });
    } catch (e) {
      skipped.push({ url: next.url, reason: e instanceof AppError ? e.message : "it didn't answer" });
    }
  }

  let css = "";
  for (const sheet of stylesheetLinks(home.html, home.url).slice(0, MAX_STYLESHEETS)) {
    try {
      if (!(await allowed(new URL(sheet)))) continue;
      css += `\n${new TextDecoder().decode((await get(sheet, MAX_CSS_BYTES, "text/css")).bytes)}`;
    } catch {
      // colours and fonts are a bonus; the page itself has already been read
    }
  }
  pages[0]!.css = css;
  return { url: home.url, pages, skipped };
}

const ORDER = ["contact", "about", "services", "products", "pricing", "faq", "testimonials"];
const order = (type: string) => { const i = ORDER.indexOf(type); return i < 0 ? ORDER.length : i; };
