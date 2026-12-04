import { RICH_KINDS, type ContentDoc } from "@arcatic/core";
import { Formatted } from "@/components/content/Formatted";

/** Read-only rendering of a delivered document (no editor chrome, no "who wrote it" badges), set like a page. */
export function DocPreview({ doc }: { doc: ContentDoc }) {
  return (
    <article className="flex flex-col gap-3 rounded-[14px] bg-[var(--bg)] p-5 text-[15px] leading-relaxed shadow-[inset_0_0_0_1px_var(--border)] sm:p-6">
      {doc.blocks.map((b) => {
        if (b.kind === "title" || b.kind === "headline") return <h3 key={b.id} className="font-display text-[22px] font-semibold leading-snug">{b.text}</h3>;
        if (b.kind === "heading" || b.kind === "subhead") return <h4 key={b.id} className="mt-1 font-display text-[17px] font-semibold">{b.text}</h4>;
        if (b.kind === "list_item") return <p key={b.id} className="flex gap-2.5 pl-1"><span aria-hidden className="mt-[0.7em] h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--ink)]" /><span><Formatted text={b.text} /></span></p>;
        if (b.kind === "cta") return <p key={b.id} className="font-medium text-[var(--accent-ink)]">{b.text}</p>;
        if (b.kind === "meta_description") return <p key={b.id} className="rounded-[10px] bg-[var(--surface-2)] px-3 py-2 text-[13px] text-[var(--text-muted)]">Meta: {b.text}</p>;
        return <p key={b.id} className="whitespace-pre-wrap">{RICH_KINDS.includes(b.kind) ? <Formatted text={b.text} /> : b.text}</p>;
      })}
    </article>
  );
}
