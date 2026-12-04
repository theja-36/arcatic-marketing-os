"use client";
import { useState } from "react";
import type { ContentDoc } from "@arcatic/core";
import { Badge, Button, Card, cn } from "@arcatic/ui";
import { api } from "@/lib/api";
import { channelDot } from "@/lib/channels";

type Idea = { title: string; angle: string; format: string; channel: string; why: string };
const FORMAT: Record<string, string> = { social_post: "Post", carousel: "Carousel", short_video: "Short video", blog: "Blog", email: "Email", x_thread: "X thread", newsletter: "Newsletter", case_study: "Case study" };

/** Pick ideas from a brainstorm list and start a draft for each. */
export function IdeasPanel({ workspaceId, brandId, contentId, doc }: { workspaceId: string; brandId: string; contentId: string; doc: ContentDoc }) {
  const ideas = doc.blocks.filter((b) => b.kind === "list_item" && b.meta && "idea" in b.meta).map((b) => ({ index: Number(b.meta!.index), idea: b.meta!.idea as Idea, text: b.text }));
  const [sel, setSel] = useState<number[]>([]);
  const [msg, setMsg] = useState<{ err?: boolean; text: string }>();
  const [busy, setBusy] = useState(false);
  if (!ideas.length) return null;
  async function draft() {
    setBusy(true); setMsg(undefined);
    try {
      const r = await api<{ data: Array<{ index: number; error?: { message: string } }> }>(`/workspaces/${workspaceId}/brands/${brandId}/content/${contentId}/ideas/drafts`, { method: "POST", idempotencyKey: crypto.randomUUID(), body: JSON.stringify({ indexes: sel }) });
      const failed = r.data.filter((x) => x.error);
      setMsg(failed.length ? { err: true, text: `${r.data.length - failed.length} draft(s) started; ${failed.length} couldn't start: ${failed[0]!.error!.message}` } : { text: `${r.data.length} draft(s) are being written; they'll appear under Content.` });
      setSel([]);
    } catch (e) { setMsg({ err: true, text: (e as Error).message }); } finally { setBusy(false); }
  }
  return (
    <Card className="flex flex-col gap-3">
      <div>
        <h3 className="font-display text-[17px] font-medium leading-tight">Turn ideas into drafts</h3>
        <p className="mt-1 text-[13px] text-[var(--text-muted)]">Tick up to 10 and each one gets its own draft.</p>
      </div>
      <ul className="flex flex-col gap-1.5">
        {ideas.map((x) => {
          const on = sel.includes(x.index);
          return (
            <li key={x.index}>
              <label className={cn("flex cursor-pointer items-start gap-2.5 rounded-[10px] p-2.5 text-sm transition-colors duration-[var(--dur)]", on ? "bg-[var(--accent-soft)]" : "bg-[var(--bg)] hover:bg-[var(--surface-2)]")}>
                <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--accent)]" checked={on} disabled={!on && sel.length >= 10} onChange={(e) => setSel(e.target.checked ? [...sel, x.index] : sel.filter((i) => i !== x.index))} />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium leading-snug">{x.idea.title}</span>
                  <span className="mt-0.5 block text-[13px] leading-snug text-[var(--text-muted)]">{x.idea.why}</span>
                  <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    <Badge>{FORMAT[x.idea.format] ?? x.idea.format}</Badge>
                    <span className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)]"><span aria-hidden className="h-2 w-2 rounded-full" style={{ background: channelDot(x.idea.channel) }} />{x.idea.channel}</span>
                  </span>
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      <div><Button size="sm" disabled={busy || !sel.length} onClick={() => void draft()}>Write {sel.length || ""} draft{sel.length === 1 ? "" : "s"}</Button></div>
      <p className="text-[13px] text-[var(--text-subtle)]">Each draft costs the same as creating it directly (up to 10 at a time).</p>
      {msg && <p className={cn("text-[13px]", msg.err ? "text-[var(--danger)]" : "text-[var(--success)]")}>{msg.text}</p>}
    </Card>
  );
}
