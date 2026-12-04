"use client";
import { useState } from "react";
import { Button, Card, cn } from "@arcatic/ui";
import { api } from "@/lib/api";

/** Quick rating / note on a draft; stored as a learning signal against its prompt and model. */
export function Feedback({ workspaceId, brandId, contentId }: { workspaceId: string; brandId: string; contentId: string }) {
  const [rating, setRating] = useState<number>();
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState<{ err?: boolean; text: string }>();
  async function send() {
    try {
      await api(`/workspaces/${workspaceId}/brands/${brandId}/content/${contentId}/feedback`, { method: "POST", body: JSON.stringify({ rating, note: note.trim() || undefined }) });
      setMsg({ text: "Thanks, noted." }); setRating(undefined); setNote("");
    } catch (e) { setMsg({ err: true, text: (e as Error).message }); }
  }
  return (
    <Card className="flex flex-col gap-3">
      <div>
        <h3 className="font-display text-[17px] font-medium leading-tight">How good was this draft?</h3>
        <p className="mt-1 text-[13px] text-[var(--text-muted)]">From 1 (unusable) to 5 (ready as written).</p>
      </div>
      <div className="flex gap-1.5" role="radiogroup" aria-label="Rating">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={rating === n} onClick={() => setRating(n)}
            className={cn("tabular h-10 w-10 rounded-[10px] text-sm font-medium transition-[background-color,color,box-shadow] duration-[var(--dur)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ring)]",
              rating === n ? "bg-[var(--accent-soft)] text-[var(--accent-ink)] shadow-[inset_0_0_0_1.5px_var(--accent)]" : "bg-[var(--surface)] text-[var(--text-muted)] shadow-[inset_0_0_0_1px_var(--border-strong)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]")}>{n}</button>
        ))}
      </div>
      <textarea className="field min-h-16 py-2 text-sm leading-relaxed" aria-label="What would make it better" placeholder="What would make it better? (optional)" value={note} maxLength={2000} onChange={(e) => setNote(e.target.value)} />
      <div><Button variant="secondary" size="sm" disabled={!rating && !note.trim()} onClick={() => void send()}>Send feedback</Button></div>
      {msg && <p className={cn("text-[13px]", msg.err ? "text-[var(--danger)]" : "text-[var(--success)]")}>{msg.text}</p>}
    </Card>
  );
}
