"use client";
import { useEffect, useRef, useState } from "react";
import { Lock, MessageCircle, Send } from "lucide-react";
import { Avatar, Badge, Button, cn } from "@arcatic/ui";
import { MugguMark } from "@/components/art/Muggu";
import { when } from "./format";

export type Message = { id: string; author_kind: "customer" | "staff" | "system"; visibility?: "all" | "internal"; body: string; created_at: string };

const WHO = { customer: "Customer", staff: "Service team", system: "Arcatic" } as const;

/** Conversation between the customer and the service team, laid out like a chat. Staff can add internal notes. */
export function Thread({ messages, me, onSend, allowInternal, disabled }: { messages: Message[]; me: "customer" | "staff"; onSend: (body: string, internal: boolean) => Promise<void>; allowInternal?: boolean; disabled?: boolean }) {
  const [text, setText] = useState("");
  const [internal, setInternal] = useState(false);
  const [busy, setBusy] = useState(false);
  const list = useRef<HTMLUListElement>(null);
  // keep the newest message in view, like a chat
  useEffect(() => { const el = list.current; if (el) el.scrollTop = el.scrollHeight; }, [messages.length]);
  return (
    <div className="flex flex-col gap-3 text-sm">
      <ul ref={list} className="flex max-h-[28rem] flex-col gap-3 overflow-auto rounded-[14px] bg-[var(--bg)] p-3 sm:p-4">
        {messages.length === 0 && (
          <li className="flex flex-col items-center gap-2 py-8 text-center text-[var(--text-muted)]">
            <span aria-hidden className="grid h-10 w-10 place-items-center rounded-full bg-[var(--surface)] text-[var(--text-subtle)] shadow-[inset_0_0_0_1px_var(--border)]"><MessageCircle size={18} /></span>
            No messages yet.
          </li>
        )}
        {messages.map((m) => {
          const mine = m.author_kind === me;
          const note = m.visibility === "internal";
          if (m.author_kind === "system") return (
            <li key={m.id} className="flex items-center gap-2 self-center rounded-full bg-[var(--surface)] px-3 py-1 text-xs text-[var(--text-muted)] shadow-[inset_0_0_0_1px_var(--border)]">
              <MugguMark size={16} /><span className="whitespace-pre-wrap">{m.body}</span><span className="text-[var(--text-subtle)]">· {when(m.created_at)}</span>
            </li>
          );
          return (
            <li key={m.id} className={cn("flex max-w-[88%] items-end gap-2", mine ? "flex-row-reverse self-end" : "self-start")}>
              <Avatar name={WHO[m.author_kind]} size={28} className="mb-5" />
              <div className={cn("flex min-w-0 flex-col gap-1", mine && "items-end")}>
                <div className={cn("rounded-[16px] px-3.5 py-2.5 leading-relaxed",
                  note ? "border border-dashed border-[color-mix(in_srgb,var(--warning)_60%,transparent)] bg-[color-mix(in_srgb,var(--warning)_7%,var(--surface))]"
                    : mine ? "rounded-br-[6px] bg-[var(--accent-soft)] text-[var(--text)]" : "rounded-bl-[6px] bg-[var(--surface)] shadow-[inset_0_0_0_1px_var(--border)]")}>
                  <p className="whitespace-pre-wrap break-words">{m.body}</p>
                </div>
                <div className="flex items-center gap-1.5 px-1 text-xs text-[var(--text-subtle)]">
                  {WHO[m.author_kind]} · {when(m.created_at)}{note && <Badge tone="warning">internal</Badge>}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      {!disabled && (
        <form className="flex flex-col gap-2" onSubmit={async (e) => { e.preventDefault(); if (!text.trim()) return; setBusy(true); try { await onSend(text.trim(), internal); setText(""); } finally { setBusy(false); } }}>
          <textarea className={cn("field min-h-20 py-2.5 leading-relaxed", internal && "bg-[color-mix(in_srgb,var(--warning)_6%,var(--surface))]")} value={text} onChange={(e) => setText(e.target.value)} maxLength={5000} aria-label="Message" placeholder="Write a message…" />
          <div className="flex flex-wrap items-center justify-between gap-2">
            {allowInternal ? (
              <label className="inline-flex min-h-8 items-center gap-2 text-[13px] text-[var(--text-muted)]">
                <input type="checkbox" checked={internal} onChange={(e) => setInternal(e.target.checked)} />
                <Lock size={13} aria-hidden />Internal note (customer won&apos;t see it)
              </label>
            ) : <span />}
            <Button type="submit" variant={internal ? "secondary" : "primary"} disabled={busy || !text.trim()}><Send size={15} aria-hidden />Send</Button>
          </div>
        </form>
      )}
    </div>
  );
}

const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

/** What happened to a request, oldest first: a dot per event on one line, the latest one lit. */
export function Timeline({ events }: { events: Array<{ id: number; kind: string; to_status: string | null; note: string | null; actor_kind: string; created_at: string }> }) {
  if (!events.length) return <p className="text-[13px] text-[var(--text-subtle)]">Nothing has happened yet.</p>;
  return (
    <ol className="relative flex flex-col gap-4 text-[13px]">
      <span aria-hidden className="absolute bottom-2 left-[5px] top-2 w-px bg-[var(--border-strong)]" />
      {events.map((e, i) => {
        const last = i === events.length - 1;
        return (
          <li key={e.id} className="relative flex gap-3 pl-0">
            <span aria-hidden className={cn("relative z-[1] mt-1 h-[11px] w-[11px] shrink-0 rounded-full", last ? "bg-[var(--accent)] shadow-[0_0_0_3px_var(--accent-soft)]" : "bg-[var(--surface)] shadow-[inset_0_0_0_2px_var(--border-strong)]")} />
            <div className="min-w-0">
              <p className={cn("font-medium", last ? "text-[var(--text)]" : "text-[var(--text-muted)]")}>{cap(e.kind === "status" ? (e.to_status ?? "").replace(/_/g, " ") : e.kind.replace(/_/g, " "))}</p>
              {e.note && <p className="mt-0.5 whitespace-pre-wrap text-[var(--text-muted)]">{e.note}</p>}
              <p className="mt-0.5 text-xs text-[var(--text-subtle)]">{when(e.created_at)}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
