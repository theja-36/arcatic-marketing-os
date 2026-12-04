"use client";
import Link from "next/link";
import { useState } from "react";
import { ExternalLink, FlaskConical } from "lucide-react";
import { channelName } from "@arcatic/core";
import { Badge, Button, Card, EmptyState, Input, Segmented, Skeleton, cn } from "@arcatic/ui";
import { api } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import { Spot, type SpotName } from "@/components/art/Spots";
import { confirmAction } from "@/components/shell/Confirm";
import { channelDot } from "@/lib/channels";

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
const TONE: Record<string, "neutral" | "accent" | "success" | "danger" | "info"> = { scheduled: "info", publishing: "accent", published: "success", failed: "danger", missed: "danger" };
const ART: Record<List, SpotName> = { upcoming: "calendar", attention: "bell", history: "stamp" };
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
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented label="Which posts to show" value={list} onChange={(key) => { setList(key); setEditing(undefined); setMsg(undefined); }}
          options={LISTS.map(([key, label]) => ({ value: key, label }))} className="max-w-full overflow-x-auto" />
        <select className="field h-10 w-auto sm:ml-auto" value={channel} onChange={(e) => setChannel(e.target.value)} aria-label="Channel filter">
          <option value="">All channels</option>{channels.map((c) => <option key={c} value={c}>{channelName(c)}</option>)}
        </select>
      </div>
      {data?.mode === "dry_run" && <p className="flex items-start gap-2 rounded-[10px] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text-muted)]" role="note"><FlaskConical size={15} aria-hidden className="mt-0.5 shrink-0 text-[var(--info)]" /><span><strong className="font-medium text-[var(--text)]">Dry run is on.</strong> Posts are checked and queued, but nothing is sent to any platform.</span></p>}
      <p role="status" className={cn("rounded-[10px] px-3 py-2 text-sm empty:hidden", msg?.err ? "bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] text-[var(--danger)]" : "bg-[color-mix(in_srgb,var(--success)_10%,transparent)] text-[var(--success)]")}>{msg?.text}</p>

      {error ? <p role="alert" className="rounded-[10px] bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] px-3 py-2 text-sm text-[var(--danger)]">The queue couldn’t be loaded: {error}</p>
        : !data || (loading && !rows.length) ? (
          <div className="flex flex-col gap-2" aria-busy="true"><Skeleton className="h-5 w-40" /><Skeleton className="h-16 rounded-[var(--radius-lg)]" /><Skeleton className="h-16 rounded-[var(--radius-lg)]" /><Skeleton className="h-16 rounded-[var(--radius-lg)]" /></div>
        )
        : !rows.length ? <EmptyState art={<Spot name={ART[list]} />} title={channel ? `Nothing for ${channelName(channel)} here` : empty[2]} body={channel ? "Choose All channels to see the rest." : empty[3]} />
        : days.map((day, di) => (
          <section key={day} aria-label={day} className={cn("flex flex-col gap-2", di < 6 && "rise")} style={di < 6 ? ({ "--i": di } as React.CSSProperties) : undefined}>
            <h3 className="font-display text-[15px] font-semibold text-[var(--text)]">{day}</h3>
            <Card className="p-0">
              <ul className="divide-y divide-[var(--border)]">
                {rows.filter((p) => dayLabel(p.publish_at) === day).map((p) => {
                  const title = p.title ?? "Untitled";
                  const open = ["scheduled", "missed", "failed", "dry_run"].includes(p.status);
                  return (
                    <li key={p.id} className="flex flex-col gap-2 px-4 py-3.5">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm">
                        <span className="tabular font-display w-14 shrink-0 text-[17px] font-semibold leading-none">{new Date(p.publish_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                        <div className="flex min-w-0 flex-1 basis-48 flex-col gap-0.5">
                          <Link className="truncate font-medium hover:underline" href={`/w/${workspaceId}/b/${brandId}/content/${p.content_item_id}`}>{title}</Link>
                          <span className="flex min-w-0 items-center gap-1.5 text-[13px] text-[var(--text-muted)]">
                            {p.channel && <><span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: channelDot(p.channel) }} /><span>{channelName(p.channel)}</span></>}
                            {p.channel && p.account && <span aria-hidden className="text-[var(--text-subtle)]">·</span>}
                            {p.account && <span className="truncate">{p.account}</span>}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge tone={TONE[p.status] ?? "neutral"}>{LABEL[p.status] ?? p.status}</Badge>
                          {!p.enabled && p.status === "scheduled" && <Badge tone="warning">turned off</Badge>}
                        </div>
                      </div>
                      {p.last_error?.message && <p className="rounded-[8px] bg-[color-mix(in_srgb,var(--danger)_8%,transparent)] px-2.5 py-1.5 text-[13px] text-[var(--danger)] sm:ml-[68px]">{p.last_error.message}</p>}
                      {p.external_url && <a className="inline-flex items-center gap-1 self-start text-[13px] font-medium text-[var(--accent-ink)] hover:underline sm:ml-[68px]" href={p.external_url} target="_blank" rel="noreferrer">View post<ExternalLink size={13} aria-hidden /></a>}
                      {canAct && open && (
                        <div className="flex flex-wrap items-center gap-1 sm:ml-[60px]">
                          {editing === p.id ? (
                            <form className="flex flex-wrap items-center gap-1.5" onSubmit={(e) => { e.preventDefault(); const v = (e.currentTarget.elements.namedItem("at") as HTMLInputElement).value; if (v) patch(p, { publishAt: new Date(v).toISOString() }, `Rescheduled “${title}”.`); }}>
                              <Input name="at" type="datetime-local" aria-label={`New time for ${title}`} className="w-56 max-w-full" defaultValue={localInput(new Date(Math.max(Date.now() + 600_000, Date.parse(p.publish_at))))} />
                              <Button type="submit" disabled={busy}>Save time</Button>
                              <Button variant="ghost" type="button" onClick={() => setEditing(undefined)}>Keep as is</Button>
                            </form>
                          ) : <>
                            <Button variant="ghost" size="sm" onClick={() => setEditing(p.id)}>Reschedule</Button>
                            {p.status === "scheduled" && <Button variant="ghost" size="sm" disabled={busy} onClick={() => patch(p, { enabled: !p.enabled }, p.enabled ? `Turned off “${title}”.` : `Turned on “${title}”.`)}>{p.enabled ? "Turn off" : "Turn on"}</Button>}
                            {p.status !== "scheduled" && <Button variant="ghost" size="sm" disabled={busy} onClick={() => void act(() => api(`${base}/schedules/${p.id}/retry`, { method: "POST" }), `Trying “${title}” again.`)}>Retry</Button>}
                            <Button variant="ghost" size="sm" className="hover:text-[var(--danger)]" disabled={busy} onClick={async () => { if (await confirmAction({ title: `Cancel “${title}”?`, body: "It won't go out at its scheduled time.", confirm: "Yes, cancel it", cancel: "Keep it", tone: "danger" })) void act(() => api(`${base}/schedules/${p.id}/cancel`, { method: "POST" }), `Cancelled “${title}”.`); }}>Cancel post</Button>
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
      {data?.more && <p className="text-[13px] text-[var(--text-subtle)]">Showing the first 100.</p>}
    </div>
  );
}
