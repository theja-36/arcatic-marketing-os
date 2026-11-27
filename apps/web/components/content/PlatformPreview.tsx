"use client";
import { useMemo, useState, type ReactNode } from "react";
import { CHANNEL_LIMITS, docText, isRichType, withoutMarks, type Channel, type ContentDoc } from "@arcatic/core";
import { Badge, Card, cn } from "@arcatic/ui";
import { Formatted } from "./Formatted";

/**
 * Original-design preview of how a draft reads in each place it will be used. It is a layout approximation
 * (not a pixel copy of any network's UI) driven by the real blocks and the same character limits the validator enforces.
 */
const seg = (g: string) => (typeof Intl !== "undefined" && "Segmenter" in Intl ? [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(g)].length : [...g].length);
const FOLD: Partial<Record<string, number>> = { instagram: 125, linkedin: 210, threads: 500, facebook: 477 };
const LABEL: Record<string, string> = { instagram: "Instagram", facebook: "Facebook", linkedin: "LinkedIn", x: "X", threads: "Threads", email: "Email", blog: "Blog / web", gbp: "Google Business" };

function kindsText(doc: ContentDoc, kinds: string[]) {
  return doc.blocks.filter((b) => kinds.includes(b.kind)).map((b) => b.text).join("\n\n");
}

export function PlatformPreview({ doc, channel, type, brandName, primary, accent, image, video, mediaNote = "Media goes here. Add an image from the Media library." }: { doc: ContentDoc; channel: string | null; type: string; brandName: string; primary?: string; accent?: string; image?: { src: string; alt: string }; video?: ReactNode; mediaNote?: string }) {
  // long-form drafts read as a page or an email, whatever site they are for
  const rich = isRichType(type);
  const key = type === "email" || type === "newsletter" ? "email" : rich ? "blog" : channel && LABEL[channel] ? channel : "instagram";
  const shownText = (text: string) => (rich ? <Formatted text={text} /> : text);
  const [expanded, setExpanded] = useState(false);
  const clean = brandName.replace(/\s*\[DEMO\]/, "");
  const hashtags = kindsText(doc, ["hashtags"]);
  const body = useMemo(() => docText({ ...doc, blocks: doc.blocks.filter((b) => !["hashtags", "alt_text", "image_prompt"].includes(b.kind)) } as ContentDoc), [doc]);
  const limit = CHANNEL_LIMITS[key as Channel];
  const total = seg(docText(withoutMarks(type, doc)));
  const fold = FOLD[key];
  const over = limit && total > limit.maxChars;
  const shown = !expanded && fold && body.length > fold ? `${body.slice(0, fold).trimEnd()}…` : body;
  const p = primary ?? "#3b2a20";

  return (
    <Card className="flex flex-col gap-3 p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-display text-base font-semibold">Preview</h3>
        <Badge tone="neutral">{LABEL[key] ?? key}</Badge>
      </div>
      <div className="overflow-hidden rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface-2)]">
        {key === "email" ? (
          <div className="bg-white text-[#1c1a17]">
            <div className="border-b border-[#e5e0d6] px-4 py-3"><p className="text-[11px] text-[#7d7567]">{clean} &lt;hello@brand.example&gt;</p><p className="mt-0.5 text-sm font-semibold">{kindsText(doc, ["subject"]) || "(no subject)"}</p><p className="text-xs text-[#7d7567]">{kindsText(doc, ["preheader"])}</p></div>
            <div className="whitespace-pre-wrap px-4 py-4 text-[13px] leading-relaxed">{shownText(docText({ ...doc, blocks: doc.blocks.filter((b) => !["subject", "preheader", "cta"].includes(b.kind)) } as ContentDoc))}
              {kindsText(doc, ["cta"]) && <p className="mt-4"><span className="inline-block rounded px-3 py-1.5 text-xs font-semibold text-white" style={{ background: p }}>{kindsText(doc, ["cta"])}</span></p>}</div>
          </div>
        ) : key === "blog" ? (
          <div className="bg-white px-4 py-4 text-[#1c1a17]"><p className="text-[11px] uppercase tracking-wide text-[#7d7567]">{clean} · Blog</p><div className="mt-1 whitespace-pre-wrap font-serif text-[13px] leading-relaxed">{shownText(body)}</div></div>
        ) : (
          <div className="bg-[var(--surface)]">
            <div className="flex items-center gap-2 px-3 py-2.5">
              <span aria-hidden className="grid h-8 w-8 place-items-center rounded-full text-sm font-semibold text-white" style={{ background: p }}>{clean[0]}</span>
              <div className="min-w-0"><p className="truncate text-[13px] font-semibold">{clean}</p><p className="text-[11px] text-[var(--text-subtle)]">{LABEL[key]} · Preview</p></div>
            </div>
            {video ?? (image ? <img className="max-h-96 w-full bg-[var(--surface-2)] object-contain" src={image.src} alt={image.alt} />
              : key !== "x" && key !== "threads" && <div className="grid aspect-[4/3] place-items-center text-center text-[11px]" style={{ background: `linear-gradient(135deg, ${p}, ${accent ?? p})`, color: "#fff" }}><span className="max-w-[70%] opacity-90">{mediaNote}</span></div>)}
            <div className="px-3 py-3 text-[13px] leading-relaxed">
              <p className="whitespace-pre-wrap">{shown}{fold && body.length > fold && !expanded && <> <button type="button" className="text-[var(--text-subtle)] underline" onClick={() => setExpanded(true)}>more</button></>}</p>
              {hashtags && <p className="mt-2" style={{ color: accent ?? "var(--accent)" }}>{hashtags}</p>}
            </div>
          </div>
        )}
      </div>
      <div className="flex items-center justify-between text-xs">
        <span className="text-[var(--text-muted)]">{fold && body.length > fold ? `${LABEL[key]} shows about ${fold} characters before “more”.` : "Layout preview, not a pixel copy."}</span>
        {limit && <span className={cn("tabular font-medium", over ? "text-[var(--danger)]" : "text-[var(--text-muted)]")}>{total.toLocaleString()} / {limit.maxChars.toLocaleString()}{over ? " · too long" : ""}</span>}
      </div>
    </Card>
  );
}
