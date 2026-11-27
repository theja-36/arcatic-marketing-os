/**
 * What a website states about its own business, read without any AI: structured data
 * (schema.org JSON-LD), page descriptions, contact and social links, and page styles.
 * Nothing is inferred or written for the business; a person picks what to keep.
 *
 * The HTML is untrusted and is parsed on the API server, so every scan here moves forward
 * only: broken or hostile markup must not turn into minutes of backtracking.
 */
import { CHANNELS } from "./onboarding.js";
import { extractVisualSignals, visualSuggestions } from "./visual.js";
import { hostKey, type PageType } from "./pages.js";
import { valueSchemaFor, type SingletonPath } from "./kit.js";

export type FindingSource = "structured data" | "page description" | "links on the page" | "page styles";
export interface ProfileFinding {
  path: SingletonPath;
  value: unknown;
  /** the page it was read from */
  from: string;
  how: FindingSource;
}
export interface SitePage {
  url: string;
  type: PageType;
  html: string;
  /** same-site style sheets, for colours and fonts */
  css?: string;
}

const MAX_TAG = 4096;
const MAX_CSS = 60_000;
const MAX_JSON_LD = 200_000;

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", hellip: "…", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“" };
const decode = (s: string) => s.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,8});/gi, (m, e: string) => {
  if (e[0] !== "#") return ENTITIES[e.toLowerCase()] ?? m;
  const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : Number(e.slice(1));
  return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : m;
});

interface Tag { name: string; attrs: Record<string, string> }
export interface ScannedPage { tags: Tag[]; jsonLd: string[]; css: string; links: string[] }

const ATTR = /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

function absolute(href: string | undefined, base: string): string | undefined {
  if (!href || href.startsWith("data:")) return undefined;
  try {
    const u = new URL(href, base);
    return /^https?:$/.test(u.protocol) ? u.toString() : undefined;
  } catch {
    return undefined;
  }
}

export function scanHtml(html: string, pageUrl: string): ScannedPage {
  const lower = html.toLowerCase();
  const tags: Tag[] = [];
  const jsonLd: string[] = [];
  const links: string[] = [];
  let css = "";
  let gt = -1;
  for (let i = lower.indexOf("<"); i >= 0; i = lower.indexOf("<", i + 1)) {
    if (lower.startsWith("<!--", i)) {
      const end = lower.indexOf("-->", i + 4);
      if (end < 0) break;
      i = end + 2;
      continue;
    }
    if (gt < i) gt = html.indexOf(">", i);
    if (gt < 0) break;
    if (gt - i > MAX_TAG) continue;
    const raw = html.slice(i + 1, gt);
    const name = /^[a-zA-Z][a-zA-Z0-9-]*/.exec(raw)?.[0].toLowerCase();
    if (!name || raw.includes("<")) continue;
    const attrs: Record<string, string> = {};
    for (const m of raw.slice(name.length).matchAll(ATTR)) {
      const key = m[1]!.toLowerCase();
      if (!(key in attrs)) attrs[key] = decode(m[2] ?? m[3] ?? m[4] ?? "");
    }
    tags.push({ name, attrs });
    if (attrs.style && css.length < MAX_CSS) css += `\n${attrs.style};`;
    if (name === "a") {
      const href = absolute(attrs.href, pageUrl) ?? (/^(mailto|tel):/i.test(attrs.href ?? "") ? attrs.href : undefined);
      if (href && links.length < 500) links.push(href);
    }
    if (name === "script" || name === "style") {
      const close = lower.indexOf(`</${name}`, gt);
      if (close < 0) break;
      const body = html.slice(gt + 1, close);
      if (name === "style") css += `\n${body.slice(0, Math.max(0, MAX_CSS - css.length))}`;
      else if ((attrs.type ?? "").toLowerCase() === "application/ld+json" && body.length <= MAX_JSON_LD && jsonLd.length < 20) jsonLd.push(body);
      i = close;
    }
  }
  return { tags, jsonLd, css: css.slice(0, MAX_CSS), links };
}

type Node = Record<string, unknown>;
const str = (v: unknown): string | undefined => (typeof v === "string" && v.trim() ? decode(v.trim()) : undefined);
const typesOf = (n: Node) => (Array.isArray(n["@type"]) ? n["@type"] : [n["@type"]]).filter((t): t is string => typeof t === "string");

const NOT_A_BUSINESS = /^(WebSite|WebPage|\w*Page|BreadcrumbList|ListItem|Article|BlogPosting|NewsArticle|Product|Offer|Person|ImageObject|PostalAddress|Review|Event)$/;
const BUSINESS = /(Organization|Business|Corporation|Store|Shop|Restaurant|Cafe|Bakery|Salon|Clinic|Hotel|Agency|Service|Dentist|Gym|School)/;
const GENERIC = new Set(["Organization", "LocalBusiness", "Corporation", "OnlineBusiness", "ProfessionalService", "Store"]);

function businessNode(blocks: string[]): Node | undefined {
  const found: Node[] = [];
  const walk = (v: unknown, depth: number) => {
    if (depth > 6 || found.length > 50 || !v || typeof v !== "object") return;
    if (Array.isArray(v)) return v.slice(0, 100).forEach((x) => walk(x, depth + 1));
    const n = v as Node;
    const types = typesOf(n);
    if (str(n.name) && types.some((t) => !NOT_A_BUSINESS.test(t)) && (types.some((t) => BUSINESS.test(t)) || n.address || n.telephone)) found.push(n);
    Object.values(n).forEach((x) => walk(x, depth + 1));
  };
  for (const block of blocks) {
    try {
      walk(JSON.parse(block), 0);
    } catch { /* broken structured data is common; skip that block */ }
  }
  const detail = (n: Node) => (n.address ? 4 : 0) + (n.telephone ? 2 : 0) + (n.logo ? 1 : 0);
  return found.sort((a, b) => detail(b) - detail(a))[0];
}

/** "CafeOrCoffeeShop" → "Cafe or coffee shop" */
const typeLabel = (t: string) => t.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase().replace(/^./, (c) => c.toUpperCase());

function addressParts(a: unknown): { full?: string; place?: string } {
  const node = (Array.isArray(a) ? a[0] : a) as unknown;
  if (typeof node === "string") return { full: str(node) };
  if (!node || typeof node !== "object") return {};
  const n = node as Node;
  const country = str(n.addressCountry) ?? str((n.addressCountry as Node | undefined)?.name);
  const join = (xs: Array<string | undefined>) => xs.filter(Boolean).join(", ") || undefined;
  return {
    full: join([str(n.streetAddress), str(n.addressLocality), str(n.addressRegion), str(n.postalCode), country]),
    place: join([str(n.addressLocality), str(n.addressRegion), country]),
  };
}

function oneLine(text: string): string {
  const t = text.replace(/\s+/g, " ").trim();
  if (t.length <= 200) return t;
  const cut = t.slice(0, 199);
  const space = cut.lastIndexOf(" ");
  return `${(space > 100 ? cut.slice(0, space) : cut).replace(/[\s,;:.–—-]+$/, "")}…`;
}

const SOCIAL: Array<[(typeof CHANNELS)[number], RegExp]> = [
  ["instagram", /(^|\.)instagram\.com$/],
  ["facebook", /(^|\.)(facebook\.com|fb\.com)$/],
  ["linkedin", /(^|\.)linkedin\.com$/],
  ["x", /^(www\.)?(x|twitter)\.com$/],
  ["youtube", /(^|\.)youtube\.com$/],
  ["tiktok", /(^|\.)tiktok\.com$/],
  ["threads", /(^|\.)threads\.(net|com)$/],
  ["pinterest", /(^|\.)pinterest\.[a-z.]{2,6}$/],
  ["whatsapp", /^(wa\.me|(api|chat)\.whatsapp\.com)$/],
];
/** share buttons, single posts and tracking links are not the business's own profile */
const NOT_A_PROFILE = /^\/(sharer|share|intent|shareArticle|dialog|plugins|watch|p\/|reel\/|pin\/create|hashtag|tr$)/i;

function socialChannel(link: string): string | undefined {
  let u: URL;
  try {
    u = new URL(link);
  } catch {
    return undefined;
  }
  const hit = SOCIAL.find(([, host]) => host.test(u.hostname.toLowerCase()));
  if (!hit || NOT_A_PROFILE.test(u.pathname)) return undefined;
  return u.pathname.replace(/\/+$/, "") || hit[0] === "whatsapp" ? hit[0] : undefined;
}

const attrValue = (s: string) => s.replace(/"/g, "%22").replace(/[<>]/g, "");

/**
 * Found contact details added to the ones already kept: `current` always wins. Undefined when the two
 * disagree, because that is a replacement and the owner has to choose it.
 */
export function addToContact(current: Record<string, string>, found: Record<string, string>): Record<string, string> | undefined {
  const norm = (v: string) => v.trim().replace(/\/+$/, "").toLowerCase();
  if (Object.entries(current).some(([k, v]) => found[k] !== undefined && norm(found[k]) !== norm(v))) return undefined;
  return { ...current, ...Object.fromEntries(Object.entries(found).filter(([k]) => current[k] === undefined)) };
}

export function extractSiteProfile(siteUrl: string, pages: SitePage[]): ProfileFinding[] {
  const scanned = pages.map((p) => ({ page: p, s: scanHtml(p.html, p.url) }));
  const home = scanned.find((x) => x.page.type === "home") ?? scanned[0];
  if (!home) return [];
  const out: ProfileFinding[] = [];
  const add = (path: SingletonPath, value: unknown, from: string, how: FindingSource) => {
    if (out.some((f) => f.path === path)) return;
    const parsed = valueSchemaFor(path)?.safeParse(value);
    if (parsed?.success) out.push({ path, value: parsed.data, from, how });
  };
  const meta = (key: string) => str(home.s.tags.find((t) => t.name === "meta" && (t.attrs.name ?? t.attrs.property)?.toLowerCase() === key)?.attrs.content);

  const org = scanned.map((x) => ({ node: businessNode(x.s.jsonLd), url: x.page.url })).find((x) => x.node);
  const node = org?.node;
  const type = node ? typesOf(node).find((t) => !GENERIC.has(t) && !NOT_A_BUSINESS.test(t)) : undefined;
  if (type) add("profile.businessType", typeLabel(type), org!.url, "structured data");
  const address = addressParts(node?.address);
  if (address.place) add("profile.location", address.place, org!.url, "structured data");

  // contacts: what the structured data declares, else the first mail and phone links (contact page first)
  const ordered = [...scanned].sort((a, b) => Number(b.page.type === "contact") - Number(a.page.type === "contact"));
  const linked = (scheme: "mailto" | "tel") => {
    for (const x of ordered) {
      const link = x.s.links.find((l) => l.toLowerCase().startsWith(`${scheme}:`));
      if (!link) continue;
      let v = link.slice(scheme.length + 1).split("?")[0]!;
      try { v = decodeURIComponent(v); } catch { /* keep as written */ }
      if (v.trim()) return { value: v.trim(), url: x.page.url };
    }
    return undefined;
  };
  const declared = (v: unknown, scheme: string) => str(v)?.replace(new RegExp(`^${scheme}:`, "i"), "");
  const mail = linked("mailto"), tel = linked("tel");
  const email = declared(node?.email, "mailto") ?? mail?.value;
  const phone = declared(node?.telephone, "tel") ?? tel?.value;
  if (email || phone || address.full) {
    const structured = Boolean(node && (node.email || node.telephone || address.full));
    add("profile.contact", {
      ...(email && { email: email.slice(0, 200) }), ...(phone && { phone: phone.slice(0, 40) }), ...(address.full && { address: address.full.slice(0, 400) }), website: siteUrl,
    }, structured ? org!.url : (mail ?? tel)!.url, structured ? "structured data" : "links on the page");
  }

  const description = str(node?.description) ?? meta("description") ?? meta("og:description");
  if (description) add("oneLiner", oneLine(description), str(node?.description) ? org!.url : home.page.url, str(node?.description) ? "structured data" : "page description");

  const channels = new Map<string, string>();
  const sameAs = Array.isArray(node?.sameAs) ? node.sameAs : [node?.sameAs];
  for (const x of scanned) {
    for (const link of [...x.s.links, ...sameAs.filter((l): l is string => typeof l === "string")]) {
      const ch = socialChannel(link);
      if (ch && !channels.has(ch)) channels.set(ch, x.page.url);
    }
  }
  if (channels.size) {
    const found = CHANNELS.filter((ch) => channels.has(ch));
    add("marketing.channels", found, channels.get(found[0]!)!, "links on the page");
  }

  // visual identity: the shared colour/font/logo reader, given markup rebuilt from the tags we parsed
  const safeTags = home.s.tags.filter((t) => ["img", "link", "meta"].includes(t.name)).slice(0, 300)
    .map((t) => `<${t.name} ${Object.entries(t.attrs).filter(([k]) => ["src", "data-src", "alt", "class", "id", "rel", "href", "property", "name", "content"].includes(k)).map(([k, v]) => `${k}="${attrValue(v.slice(0, 1000))}"`).join(" ")}>`).join("\n");
  const css = `${home.s.css}\n${home.page.css ?? ""}`.slice(0, MAX_CSS).replace(/<\/?style/gi, "");
  const visual = visualSuggestions(extractVisualSignals(`${safeTags}\n<style>${css}</style>`, home.page.url), home.page.url);
  const logo = node?.logo;
  const declaredLogo = absolute(str(logo) ?? str((logo as Node | undefined)?.url), org?.url ?? home.page.url);
  if (declaredLogo) add("visual.logoUrl", declaredLogo, org!.url, "structured data");
  for (const path of ["visual.logoUrl", "visual.colors", "visual.fonts"] as const) {
    if (visual[path]) add(path, visual[path].value, home.page.url, "page styles");
  }
  return out;
}

/** Same-site style sheets of a page, for colours and fonts. */
export function stylesheetLinks(html: string, pageUrl: string): string[] {
  const site = hostKey(new URL(pageUrl).hostname);
  return scanHtml(html, pageUrl).tags
    .filter((t) => t.name === "link" && (t.attrs.rel ?? "").toLowerCase().split(/\s+/).includes("stylesheet"))
    .map((t) => absolute(t.attrs.href, pageUrl))
    .filter((u): u is string => !!u && hostKey(new URL(u).hostname) === site);
}

/** `*` and a final `$`, matched with two pointers so a hostile pattern can't backtrack for long. */
function pathMatches(pattern: string, path: string): boolean {
  const anchored = pattern.endsWith("$");
  const p = anchored ? pattern.slice(0, -1) : `${pattern}*`;
  let i = 0, j = 0, star = -1, mark = 0;
  while (j < path.length) {
    if (p[i] === "*") { star = i++; mark = j; }
    else if (p[i] === path[j]) { i++; j++; }
    else if (star >= 0) { i = star + 1; j = ++mark; }
    else return false;
  }
  while (p[i] === "*") i++;
  return i === p.length;
}

/** RFC 9309: the group naming us, else "*"; the longest matching rule wins, Allow on a tie. */
export function robotsAllows(robotsTxt: string, path: string, agent = "arcaticbot"): boolean {
  const groups: Array<{ agents: string[]; rules: Array<{ allow: boolean; pattern: string }> }> = [];
  let open = false;
  for (const line of robotsTxt.slice(0, 100_000).split(/\r?\n/)) {
    const m = /^\s*([A-Za-z-]+)\s*:\s*([^#]*)/.exec(line);
    if (!m) continue;
    const key = m[1]!.toLowerCase(), value = m[2]!.trim();
    if (key === "user-agent") {
      if (!open) groups.push({ agents: [], rules: [] });
      groups.at(-1)!.agents.push(value.toLowerCase());
      open = true;
    } else if (key === "allow" || key === "disallow") {
      open = false;
      const group = groups.at(-1);
      if (group && value && group.rules.length < 500) group.rules.push({ allow: key === "allow", pattern: value.slice(0, 200) });
    }
  }
  const named = groups.filter((g) => g.agents.includes(agent.toLowerCase()));
  const rules = (named.length ? named : groups.filter((g) => g.agents.includes("*"))).flatMap((g) => g.rules);
  const hit = rules.filter((r) => pathMatches(r.pattern, path)).sort((a, b) => b.pattern.length - a.pattern.length || Number(b.allow) - Number(a.allow))[0];
  return hit?.allow ?? true;
}
