/** How Arcatic names itself to the sites it reads, and where it explains itself. */
export const BOT_NAME = "ArcaticBot";
export const BOT_VERSION = "1.0";
/** Temporary address until the product has its own domain. Set PUBLIC_SITE_URL to change it. */
export const DEFAULT_PUBLIC_SITE_URL = "https://arcatic.vercel.app";

export function publicSiteUrl(configured?: string | null): string {
  const url = configured?.trim().replace(/\/+$/, "");
  return url && /^https?:\/\/[^\s();]+$/i.test(url) ? url : DEFAULT_PUBLIC_SITE_URL;
}

export const botUserAgent = (siteUrl?: string | null) => `${BOT_NAME}/${BOT_VERSION} (+${publicSiteUrl(siteUrl)}/bot)`;
