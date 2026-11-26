"use client";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Button, Card, EmptyState } from "@arcatic/ui";
import { api } from "@/lib/api";
import { useApi } from "@/lib/use-api";

type Entry = { id: number; actor_id: string | null; actor_type: string; action: string; entity_type: string; entity_id: string | null; created_at: string };
type Page = { data: Entry[]; next_cursor: string | null };
type Member = { user_id: string; user: { email: string; full_name: string | null } };
const words = (s: string) => s.replace(/_/g, " ");

export default function AuditLog() {
  const { workspaceId } = useParams<{ workspaceId: string }>();
  const first = useApi<Page>(`/workspaces/${workspaceId}/audit-logs?limit=50`);
  const members = useApi<{ data: Member[] }>(`/workspaces/${workspaceId}/members`);
  const [older, setOlder] = useState<Entry[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [msg, setMsg] = useState("");

  useEffect(() => { setOlder([]); setCursor(first.data?.next_cursor ?? null); }, [first.data]);

  async function more() {
    setMsg("");
    try {
      const page = await api<Page>(`/workspaces/${workspaceId}/audit-logs?limit=50&cursor=${cursor}`);
      setOlder((o) => [...o, ...page.data]);
      setCursor(page.next_cursor);
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  const who = (e: Entry) => {
    const m = members.data?.data.find((x) => x.user_id === e.actor_id);
    return m ? m.user.full_name ?? m.user.email : e.actor_type === "user" ? "Someone no longer in the team" : words(e.actor_type);
  };
  const rows = [...(first.data?.data ?? []), ...older];

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold">Audit log</h1>
        <p className="text-sm text-[var(--text-muted)]">Changes to the workspace, newest first. For owners and admins.</p>
      </div>
      {first.error && <p role="alert" className="text-sm text-[var(--danger)]">{first.error}</p>}
      {first.loading && !first.data && <p role="status" className="text-sm text-[var(--text-muted)]">Loading…</p>}
      {first.data && rows.length === 0 && <EmptyState title="Nothing recorded yet" body="Changes to members, brands, content and settings appear here." />}
      <Card className="divide-y divide-[var(--border)] p-0 empty:hidden">
        {rows.map((e) => (
          <div key={e.id} className="flex flex-col gap-1 px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between sm:gap-4">
            <p className="min-w-0"><span className="font-medium">{who(e)}</span> · {words(e.action)} · {words(e.entity_type)}{e.entity_id && <span className="text-xs text-[var(--text-muted)]"> {e.entity_id.slice(0, 8)}</span>}</p>
            <time className="shrink-0 text-xs tabular-nums text-[var(--text-muted)]" dateTime={e.created_at}>{new Date(e.created_at).toLocaleString()}</time>
          </div>
        ))}
      </Card>
      {msg && <p role="alert" className="text-sm text-[var(--danger)]">{msg}</p>}
      {cursor && <div><Button variant="secondary" onClick={() => void more()}>Show older</Button></div>}
    </div>
  );
}
