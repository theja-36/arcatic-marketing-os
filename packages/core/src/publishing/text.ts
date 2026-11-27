import type { BlockKind, ContentDoc } from "../content/doc.js";
import { docText } from "../content/doc.js";
import { RICH_KINDS, RICH_TYPES, isRichType, parseInline, withoutMarks, type Run } from "../content/inline.js";

/** Blocks that make up the public text of a social post (in document order). */
const SOCIAL_KINDS: readonly BlockKind[] = [
  "hook", "headline", "body", "caption", "primary_text", "paragraph", "list_item", "quote", "description", "chapter", "cta", "hashtags", "link_description",
];

export interface PostText {
  text: string;
  /** X / Threads: one entry per post in the thread (first = main post) */
  thread?: string[];
  /** title-like block, used as a default for YouTube / WordPress / TikTok titles */
  title?: string;
}

const first = (doc: ContentDoc, ...kinds: BlockKind[]) => doc.blocks.find((b) => kinds.includes(b.kind))?.text.trim() || undefined;

export function postText(type: string, content: ContentDoc): PostText {
  const doc = withoutMarks(type, content);   // networks show `**` as it is
  const title = first(doc, "title", "headline", "subject");
  if (type === "x_thread") {
    const thread = doc.blocks.filter((b) => b.kind === "tweet").map((b) => unMarkdown(b.text.trim())).filter(Boolean);
    return { text: thread[0] ?? "", thread, title };
  }
  return { text: unMarkdown(docText(doc, SOCIAL_KINDS)), title };
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const MD_LINK = /\[([^\]]{1,200})\]\((https?:\/\/[^\s)]+)\)/g;
const bare = (s: string) => esc(s).replace(/\bhttps?:\/\/[^\s<>"')]+/g, (u) => `<a href="${u}">${u}</a>`);
/** Escapes text; renders markdown links `[anchor](https://…)` (e.g. accepted internal links) and bare URLs. */
const linkify = (s: string) => {
  let out = "", last = 0;
  for (const m of s.matchAll(MD_LINK)) {
    out += bare(s.slice(last, m.index)) + `<a href="${esc(m[2]!)}">${esc(m[1]!)}</a>`;
    last = m.index! + m[0].length;
  }
  return out + bare(s.slice(last));
};
const runHtml = (r: Run) => {
  let out = r.href ? `<a href="${esc(r.href)}">${esc(r.text)}</a>` : bare(r.text);
  if (r.italic) out = `<em>${out}</em>`;
  return r.bold ? `<strong>${out}</strong>` : out;
};
/** Running text with its bold, italic and links, everything escaped. */
const rich = (s: string) => parseInline(s).map(runHtml).join("");
/** Social networks don't render markdown: "[anchor](url)" becomes "anchor (url)". */
const unMarkdown = (s: string) => s.replace(MD_LINK, "$1 ($2)");
const para = (s: string, inline: (x: string) => string) => s.split(/\n{2,}/).map((p) => `<p>${inline(p).replace(/\n/g, "<br>")}</p>`).join("\n");

/** Article / email body as simple, safe HTML (all text escaped). Title and meta blocks are left out. */
export function docToHtml(doc: ContentDoc, type: string = RICH_TYPES[0]!): string {
  const out: string[] = [];
  let list: string[] = [];
  const flush = () => { if (list.length) { out.push(`<ul>\n${list.join("\n")}\n</ul>`); list = []; } };
  for (const b of doc.blocks) {
    const t = b.text.trim();
    if (!t) continue;
    const inline = isRichType(type) && RICH_KINDS.includes(b.kind) ? rich : linkify;
    if (b.kind === "list_item") { list.push(`<li>${inline(t)}</li>`); continue; }
    flush();
    switch (b.kind) {
      case "title": case "subject": case "preheader": case "meta_description": case "alt_text": case "image_prompt": case "hashtags": break;
      case "heading": out.push(`<h2>${esc(t)}</h2>`); break;
      case "subhead": out.push(`<h3>${esc(t)}</h3>`); break;
      case "quote": out.push(`<blockquote>${inline(t)}</blockquote>`); break;
      case "cta": out.push(`<p><strong>${linkify(t)}</strong></p>`); break;
      default: out.push(para(t, inline));
    }
  }
  flush();
  return out.join("\n");
}

export function blogParts(doc: ContentDoc, type?: string) {
  return { title: first(doc, "title", "headline") ?? "", html: docToHtml(doc, type), excerpt: first(doc, "meta_description") };
}

export function emailParts(doc: ContentDoc, type: string = "email") {
  const html = docToHtml(doc, type);
  return {
    subject: first(doc, "subject", "title") ?? "",
    preheader: first(doc, "preheader"),
    html: `<!doctype html><html><body style="font-family:Arial,Helvetica,sans-serif;line-height:1.5;max-width:640px;margin:0 auto;padding:16px">\n${html}\n<p style="font-size:12px;color:#666">{unsubscribe_text}</p>\n</body></html>`,
    plainText: unMarkdown(docText(withoutMarks(type, doc), ["heading", "subhead", "paragraph", "body", "list_item", "quote", "cta"])),
  };
}
