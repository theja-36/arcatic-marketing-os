import { botUserAgent, createHostPacer, createWebGuard, type Resolver, type WebGuard } from "@arcatic/core";

/** Shared by every job in this worker, so reads of one site take turns. */
const pacer = createHostPacer();
const ROBOTS_KEPT_MS = 5 * 60_000;

export type WebReading = () => Pick<WebGuard, "beforeRead">;

/** robots.txt check and pacing before the crawler is asked to read a site. robots.txt is kept for a few minutes. */
export function siteRules(resolve: Resolver): WebReading {
  let guard: WebGuard | null = null;
  let made = 0;
  return () => {
    if (!guard || Date.now() - made > ROBOTS_KEPT_MS) {
      guard = createWebGuard({ resolve, userAgent: botUserAgent(process.env.PUBLIC_SITE_URL), pacer });
      made = Date.now();
    }
    return guard;
  };
}
