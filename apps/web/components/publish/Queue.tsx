"use client";
import Link from "next/link";
import { useState } from "react";
import { channelName } from "@arcatic/core";
import { Badge, Button, Card, EmptyState, Input, cn } from "@arcatic/ui";
import { api } from "@/lib/api";
import { useApi } from "@/lib/use-api";

type List = "upcoming" | "attention" | "history";
type Post = {
  id: string; content_item_id: string; publish_at: string; status: string; enabled: boolean; attempts: number;
  last_error: { message?: string } | null; external_url: string | null; title: string | null; account: string | null; channel: string | null;
};
const LISTS: Array<[List, string, string, string]> = [
  ["upcoming", "Upcoming", "Nothing is scheduled", "Schedule an approved draft from the content editor."],
  ["attention", "Needs attention", "Nothing needs attention", "Posts that failed or missed their time show up here."],
  ["history", "Done", "Nothing yet", "Published, dry-run and cancelled posts are listed here."],
];
const TONE: Record<string, "neutral" | "accent" | "success" | "danger"> = { scheduled: "accent", publishing: "accent", published: "success", failed: "danger", missed: "danger" };
const LABEL: Record<string, string> = { scheduled: "Scheduled", publishing: "Publishing", published: "Published", failed: "Failed", missed: "Missed", cancelled: "Cancelled", dry_run: "Dry run · not sent" };
/** `datetime-local` wants local time without a zone. */
const localInput = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
const dayLabel = (iso: string) => new Date(iso).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });

/** Every post for the brand in time order, with the same actions as the content editor's publish panel. */
export function Queue({ workspaceId, brandId }: { workspaceId: string; brandId: string }) {
  const base = `/workspaces/${workspaceId}/brands/${brandId}`;
  const [list, setList] = useState<List>("upcoming");
  const [channel, setChannel] = useState("");
  const { data, error, loading, reload } = useApi<{ data: Post[]; more: boolean; mode: "dry_run" | "live" }>(`${base}/queue?list=${list}`);
  const role = useApi<{ role: string }>(`/workspaces/${workspaceId}`).data?.role ?? "";
  const canAct = ["owner", "admin", "editor"].includes(role);
  const [editing, setEditing] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ err?: boolean; text: string }>();

  // right after switching lists the previous rows are still held until the new ones arrive
  const inList = (p: Post) => (list === "upcoming" ? ["scheduled", "publishing"] : list === "attention" ? ["failed", "missed"] : ["published", "dry_run", "cancelled"]).includes(p.status);
  const mine = (data?.data ?? []).filter(inList);
  const channels = [...new Set([...mine.map((p) => p.channel), channel].filter(Boolean))] as string[];
  const rows = mine.filter((p) => !channel || p.channel === channel);
  const days = [...new Set(rows.map((p) => dayLabel(p.publish_at)))];
  const empty = LISTS.find((l) => l[0] === list)!;

  async function act(what: () => Promise<unknown>, done: string) {
    setBusy(true);
    setMsg(undefined);
    try {
      await what();
      setEditing(undefined);
      setMsg({ text: done });
    } catch (e) {
      setMsg({ err: true, text: e instanceof Error ? e.message : "That didn’t work." });
    } finally {
      setBusy(false);
      void reload();
    }
  }
  const patch = (p: Post, body: object, done: string) => void act(() => api(`${base}/schedules/${p.id}`, { method: "PATCH", body: JSON.stringify(body) }), done);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Which posts to show">
        {LISTS.map(([key, label]) => <Button key={key} variant={list === key ? "primary" : "secondary"} aria-pressed={list === key} onClick={() => { setList(key); setEditing(undefined); setMsg(undefined); }}>{label}</Button>)}
        <select className="ml-auto h-9 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--surface)] px-2 text-sm" value={channel} onChange={(e) => setChannel(e.target.value)} aria-label="Channel filter">
          <option value="">All channels</option>{channels.map((c) => <option key={c} value={c}>{channelName(c)}</option>)}
        </select>
      </div>
      {data?.mode === "dry_run" && <p className="text-sm text-[var(--text-muted)]" role="note"><strong className="text-[var(--text)]">Dry run is on.</strong> Posts are checked and queued, but nothing is sent to any platform.</p>}
      <p role="status" className={cn("text-sm empty:hidden", msg?.err ? "text-[var(--danger)]" : "text-[var(--success)]")}>{msg?.text}</p>

      {error ? <p role="alert" className="text-sm text-[var(--danger)]">The queue couldn’t be loaded: {error}</p>
        : !data || (loading && !rows.length) ? <p className="text-sm text-[var(--text-muted)]">Loading…</p>
        : !rows.length ? <EmptyState title={channel ? `Nothing for ${channelName(channel)} here` : empty[2]} body={channel ? "Choose All channels to see the rest." : empty[3]} />
        : days.map((day) => (
          <section key={day} aria-label={day} className="flex flex-col gap-1">
            <h3 className="text-sm font-semibold">{day}</h3>
            <Card className="p-0">
              <ul className="divide-y divide-[var(--border)]">
                {rows.filter((p) => dayLabel(p.publish_at) === day).map((p) => {
                  const title = p.title ?? "Untitled";
                  const open = ["scheduled", "missed", "failed", "dry_run"].includes(p.status);
                  return (
                    <li key={p.id} className="flex flex-col gap-2 p-3">
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                        <span className="tabular w-14 font-semibold">{new Date(p.publish_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                        <Link className="min-w-0 flex-1 basis-40 truncate font-medium hover:underline" href={`/w/${workspaceId}/b/${brandId}/content/${p.content_item_id}`}>{title}</Link>
                        {p.channel && <Badge>{channelName(p.channel)}</Badge>}
                        {p.account && <span className="text-xs text-[var(--text-muted)]">{p.account}</span>}
                        <Badge tone={TONE[p.status] ?? "neutral"}>{LABEL[p.status] ?? p.status}</Badge>
                        {!p.enabled && p.status === "scheduled" && <Badge tone="warning">turned off</Badge>}
                      </div>
                      {p.last_error?.message && <p className="text-xs text-[var(--danger)]">{p.last_error.message}</p>}
                      {p.external_url && <a className="self-start text-xs text-[var(--accent)] hover:underline" href={p.external_url} target="_blank" rel="noreferrer">View post</a>}
                      {canAct && open && (
                        <div className="flex flex-wrap items-center gap-1">
                          {editing === p.id ? (
                            <form className="flex flex-wrap items-center gap-1" onSubmit={(e) => { e.preventDefault(); const v = (e.currentTarget.elements.namedItem("at") as HTMLInputElement).value; if (v) patch(p, { publishAt: new Date(v).toISOString() }, `Rescheduled “${title}”.`); }}>
                              <Input name="at" type="datetime-local" aria-label={`New time for ${title}`} className="h-8 w-56 text-xs" defaultValue={localInput(new Date(Math.max(Date.now() + 600_000, Date.parse(p.publish_at))))} />
                              <Button className="h-8 px-2 text-xs" type="submit" disabled={busy}>Save time</Button>
                              <Button variant="ghost" className="h-8 px-2 text-xs" type="button" onClick={() => setEditing(undefined)}>Keep as is</Button>
                            </form>
                          ) : <>
                            <Button variant="ghost" className="h-8 px-2 text-xs" onClick={() => setEditing(p.id)}>Reschedule</Button>
                            {p.status === "scheduled" && <Button variant="ghost" className="h-8 px-2 text-xs" disabled={busy} onClick={() => patch(p, { enabled: !p.enabled }, p.enabled ? `Turned off “${title}”.` : `Turned on “${title}”.`)}>{p.enabled ? "Turn off" : "Turn on"}</Button>}
                            {p.status !== "scheduled" && <Button variant="ghost" className="h-8 px-2 text-xs" disabled={busy} onClick={() => void act(() => api(`${base}/schedules/${p.id}/retry`, { method: "POST" }), `Trying “${title}” again.`)}>Retry</Button>}
                            <Button variant="ghost" className="h-8 px-2 text-xs" disabled={busy} onClick={() => { if (confirm(`Cancel “${title}”?`)) void act(() => api(`${base}/schedules/${p.id}/cancel`, { method: "POST" }), `Cancelled “${title}”.`); }}>Cancel post</Button>
                          </>}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </Card>
          </section>
        ))}
      {data?.more && <p className="text-xs text-[var(--text-muted)]">Showing the first 100.</p>}
    </div>
  );
}
