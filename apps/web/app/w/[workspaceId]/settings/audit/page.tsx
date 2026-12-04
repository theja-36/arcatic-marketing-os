"use client";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Avatar, Button, Card, EmptyState, PageHeader, Skeleton } from "@arcatic/ui";
import { api } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import { Spot } from "@/components/art/Spots";
import { noteClass } from "../parts";

type Entry = { id: number; actor_id: string | null; actor_type: string; action: string; entity_type: string; entity_id: string | null; created_at: string };
type Page = { data: Entry[]; next_cursor: string | null };
type Member = { user_id: string; user: { email: string; full_name: string | null } };
const words = (s: string) => s.replace(/_/g, " ");
const dayKey = (iso: string) => new Date(iso).toLocaleDateString("en-CA");
const dayName = (iso: string) => {
  const key = dayKey(iso), today = new Date();
  if (key === today.toLocaleDateString("en-CA")) return "Today";
  if (key === new Date(today.getTime() - 86_400_000).toLocaleDateString("en-CA")) return "Yesterday";
  return new Date(iso).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
};

export default function AuditLog() {
  const { workspaceId } = useParams<{ workspaceId: string }>();
  const first = useApi<Page>(`/workspaces/${workspaceId}/audit-logs?limit=50`);
  const members = useApi<{ data: Member[] }>(`/workspaces/${workspaceId}/members`);
  const [older, setOlder] = useState<Entry[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => { setOlder([]); setCursor(first.data?.next_cursor ?? null); }, [first.data]);

  async function more() {
    setMsg("");
    setBusy(true);
    try {
      const page = await api<Page>(`/workspaces/${workspaceId}/audit-logs?limit=50&cursor=${cursor}`);
      setOlder((o) => [...o, ...page.data]);
      setCursor(page.next_cursor);
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const who = (e: Entry) => {
    const m = members.data?.data.find((x) => x.user_id === e.actor_id);
    return m ? m.user.full_name ?? m.user.email : e.actor_type === "user" ? "Someone no longer in the team" : words(e.actor_type);
  };
  const rows = [...(first.data?.data ?? []), ...older];
  // newest first, grouped by the viewer's day
  const days = useMemo(() => {
    const m = new Map<string, Entry[]>();
    for (const e of rows) { const k = dayKey(e.created_at); m.set(k, [...(m.get(k) ?? []), e]); }
    return [...m.values()];
  }, [rows]);  // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div>
      <PageHeader eyebrow="Settings" title="Audit log" art={<Spot name="ledger" />} description="Changes to the workspace, newest first. For owners and admins." />
      <div className="flex max-w-4xl flex-col gap-5">
        {first.error && <p role="alert" className={noteClass(true)}>{first.error}</p>}
        {first.loading && !first.data && (
          <Card className="flex flex-col gap-4">{[0, 1, 2, 3, 4].map((i) => <div key={i} className="flex items-center gap-3"><div aria-hidden className="skeleton h-8 w-8 shrink-0 rounded-full" /><Skeleton className="h-4 flex-1" /><div aria-hidden className="skeleton h-4 w-16" /></div>)}</Card>
        )}
        {first.data && rows.length === 0 && <EmptyState art={<Spot name="ledger" />} title="Nothing recorded yet" body="Changes to members, brands, content and settings appear here." />}
        {days.map((list) => (
          <Card key={dayKey(list[0]!.created_at)} className="p-0">
            <h2 className="px-5 pb-2 pt-4 font-display text-[15px] font-medium text-[var(--text-muted)] sm:px-6">{dayName(list[0]!.created_at)}</h2>
            <ul className="divide-y divide-[var(--border)]">
              {list.map((e) => (
                <li key={e.id} className="flex items-start gap-3 px-5 py-3 text-sm sm:items-center sm:px-6">
                  <Avatar name={who(e)} size={28} className="mt-0.5 sm:mt-0" />
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                    <p className="min-w-0"><span className="font-medium">{who(e)}</span> · {words(e.action)} · {words(e.entity_type)}{e.entity_id && <span className="font-mono text-[12px] text-[var(--text-subtle)]"> {e.entity_id.slice(0, 8)}</span>}</p>
                    <time className="tabular shrink-0 text-[13px] text-[var(--text-subtle)]" dateTime={e.created_at} title={new Date(e.created_at).toLocaleString()}>{new Date(e.created_at).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}</time>
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        ))}
        {msg && <p role="alert" className={noteClass(true)}>{msg}</p>}
        {cursor && <div><Button variant="secondary" disabled={busy} onClick={() => void more()}>{busy ? "Loading older…" : "Show older"}</Button></div>}
      </div>
    </div>
  );
}
