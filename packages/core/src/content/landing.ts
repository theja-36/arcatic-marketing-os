/**
 * A landing page a visitor can open: what is stored when a landing-page draft is published, and the one
 * place that turns it into HTML. The page has no script, form or outside resource, and every word is escaped.
 */
import type { ContentDoc, BlockKind } from "./doc.js";
import { RICH_KINDS, parseInline, type Run } from "./inline.js";

/** Search-result text and image descriptions aren't words on the page. */
const NOT_SHOWN: readonly BlockKind[] = ["title", "meta_description", "alt_text", "image_prompt"];
export const MAX_PAGE_IMAGES = 10;

export const shownDoc = (doc: ContentDoc): ContentDoc => ({ ...doc, blocks: doc.blocks.filter((b) => !NOT_SHOWN.includes(b.kind) && b.text.trim()) });

export interface LandingSnapshot {
  title: string;
  description: string | null;
  language: string;
  brandName: string;
  /** the brand's main colour, as #rrggbb */
  accent: string | null;
  ctaUrl: string | null;
  indexable: boolean;
  blocks: Array<{ kind: BlockKind; text: string }>;
  images: Array<{ id: string; alt: string }>;
}

export function landingSnapshot(input: { doc: ContentDoc; fallbackTitle: string; language: string; brandName: string; accent?: string | null; ctaUrl: string | null; indexable: boolean; images: Array<{ id: string; alt: string | null }> }): LandingSnapshot {
  const first = (kind: BlockKind) => input.doc.blocks.find((b) => b.kind === kind && b.text.trim())?.text.trim();
  const blocks = shownDoc(input.doc).blocks.map((b) => ({ kind: b.kind, text: b.text }));
  return {
    title: first("title") ?? first("headline") ?? input.fallbackTitle,
    description: first("meta_description") ?? null,
    language: input.language,
    brandName: input.brandName,
    accent: input.accent && /^#[0-9a-f]{6}$/i.test(input.accent) ? input.accent : null,
    ctaUrl: input.ctaUrl,
    indexable: input.indexable,
    blocks,
    images: input.images.slice(0, MAX_PAGE_IMAGES).map((i) => ({ id: i.id, alt: i.alt ?? "" })),
  };
}

/** What a page's button may open: a secure web address, an email address or a phone number. Null if it isn't one. */
export function pageLink(value: string): string | null {
  const v = value.trim();
  if (!v || v.length > 500 || /[\s<>"'`\\]/.test(v)) return null;
  if (/^mailto:[^@?]+@[^@?]+\.[^@?]+(\?.*)?$/i.test(v) || /^tel:\+?[0-9().-]{5,20}$/i.test(v)) return v;
  try {
    const u = new URL(v);
    return u.protocol === "https:" && u.hostname.includes(".") && !u.username && !u.password ? u.toString() : null;
  } catch {
    return null;
  }
}

/** A readable address that can't be guessed from the title alone; `random` is a few random hex characters. */
export function landingSlug(title: string, random: string): string {
  const words = title.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60).replace(/-$/, "");
  return `${words || "page"}-${random}`;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

function inline(run: Run): string {
  let out = esc(run.text).replace(/\n/g, "<br>");
  if (run.bold) out = `<strong>${out}</strong>`;
  if (run.italic) out = `<em>${out}</em>`;
  return run.href ? `<a href="${esc(run.href)}" rel="noopener noreferrer nofollow">${out}</a>` : out;
}
const words = (kind: BlockKind, text: string) => (RICH_KINDS.includes(kind) ? parseInline(text).map(inline).join("") : esc(text).replace(/\n/g, "<br>"));

/** Black or white, whichever is readable on the colour. */
function onColour(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? "#000000" : "#ffffff";
}

const shell = (lang: string, head: string, body: string) => `<!doctype html>
<html lang="${esc(lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${head}
</head>
<body>
${body}
</body>
</html>
`;

export function renderLandingPage(s: LandingSnapshot, imageSrc: (index: number) => string): string {
  const accent = s.accent ?? "#1f2937";
  const parts: string[] = [];
  let list: string[] = [];
  const endList = () => { if (list.length) { parts.push(`<ul>${list.join("")}</ul>`); list = []; } };
  const img = (i: number) => `<img src="${esc(imageSrc(i))}" alt="${esc(s.images[i]!.alt)}">`;
  let heading = false, lead = false;
  for (const b of s.blocks) {
    if (b.kind === "list_item") { list.push(`<li>${words(b.kind, b.text)}</li>`); continue; }
    endList();
    const text = words(b.kind, b.text);
    if (b.kind === "headline" && !heading) { parts.push(`<h1>${text}</h1>`); heading = true; }
    else if (b.kind === "headline" || b.kind === "heading") parts.push(`<h2>${text}</h2>`);
    // the first sub-headline introduces the page; later ones are questions or small headings
    else if (b.kind === "subhead" && !lead && !parts.some((p) => p.startsWith("<h2"))) { parts.push(`<p class="lead">${text}</p>`); lead = true; }
    else if (b.kind === "subhead") parts.push(`<h3>${text}</h3>`);
    else if (b.kind === "quote") parts.push(`<blockquote>${text}</blockquote>`);
    else if (b.kind === "cta") parts.push(s.ctaUrl ? `<p><a class="button" href="${esc(s.ctaUrl)}" rel="noopener noreferrer">${text}</a></p>` : `<p><strong>${text}</strong></p>`);
    else parts.push(`<p>${text}</p>`);
  }
  endList();
  if (!heading) parts.unshift(`<h1>${esc(s.title)}</h1>`);
  if (s.images.length) parts.splice(lead ? parts.findIndex((p) => p.startsWith('<p class="lead"')) + 1 : 1, 0, img(0));
  for (let i = 1; i < s.images.length; i++) parts.push(img(i));

  return shell(s.language, [
    `<title>${esc(s.title)}</title>`,
    s.description ? `<meta name="description" content="${esc(s.description)}">` : "",
    s.indexable ? "" : `<meta name="robots" content="noindex">`,
    `<style>
body{margin:0;background:#fff;color:#1f2937;font:1.0625rem/1.65 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;overflow-wrap:break-word}
main{max-width:42rem;margin:0 auto;padding:2rem 1.25rem 4rem}
header,footer{color:#6b7280;font-size:.875rem}
footer{margin-top:3rem;border-top:1px solid #e5e7eb;padding-top:1rem}
h1{font-size:2rem;line-height:1.2;margin:1rem 0}
h2{font-size:1.4rem;line-height:1.3;margin:2.5rem 0 .5rem}
h3{font-size:1.1rem;margin:1.5rem 0 .25rem}
.lead{font-size:1.25rem;color:#4b5563}
img{display:block;width:auto;height:auto;max-width:100%;max-height:75vh;margin:1.5rem auto;border-radius:.5rem}
blockquote{margin:1.5rem 0;padding-left:1rem;border-left:4px solid ${accent}}
a{color:inherit}
.button{display:inline-block;background:${accent};color:${onColour(accent)};padding:.75rem 1.5rem;border-radius:.5rem;text-decoration:none;font-weight:600}
</style>`,
  ].filter(Boolean).join("\n"), `<main>
<header>${esc(s.brandName)}</header>
${parts.join("\n")}
<footer>${esc(s.brandName)}</footer>
</main>`);
}

export const renderMissingPage = () => shell("en", `<title>Page not available</title>\n<meta name="robots" content="noindex">`, `<main style="font-family:system-ui,sans-serif;max-width:32rem;margin:4rem auto;padding:0 1rem"><h1>This page isn't available</h1><p>It may have been taken down, or the address may be mistyped.</p></main>`);
