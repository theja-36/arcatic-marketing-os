"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { CircleAlert, ExternalLink, FlaskConical, TriangleAlert } from "lucide-react";
import { CHANNEL_RULES, type PublishChannel } from "@arcatic/core";
import { Badge, Button, Card, CardHeader, Input, cn } from "@arcatic/ui";
import { api, ApiError } from "@/lib/api";
import { supabase } from "@/lib/supabase";
import { useApi } from "@/lib/use-api";
import { celebrate } from "@/components/art/Celebrate";
import { confirmAction } from "@/components/shell/Confirm";
import { channelDot } from "@/lib/channels";
import { ChannelSettings } from "./ChannelSettings";

type Account = { id: string; display_name: string | null; avatar_url: string | null; channel: PublishChannel; status: string; enabled: boolean; min_role: string; next_slot: string | null };
type Issue = { severity: "error" | "warning"; message: string; field?: string };
type Preview = { accountId: string; channel: PublishChannel; text: string; thread?: string[]; title: string | null; media: Array<{ kind: string; ext: string }>; settings: Record<string, unknown>; report: { passed: boolean; issues: Issue[]; length: number; limit: number | null } };
type Schedule = {
  id: string; group_id: string; publish_at: string; status: string; enabled: boolean; external_url: string | null; last_error: { message?: string } | null; attempts: number; revision: number;
  account: { display_name: string | null; channel: string } | null;
};
type Target = { on: boolean; custom: boolean; text: string; settings: Record<string, unknown> };

const SHORT_VIDEO: PublishChannel[] = ["instagram", "tiktok", "youtube", "facebook"];
const tone = (s: string) => (s === "published" ? "success" : s === "failed" || s === "missed" ? "danger" : s === "publishing" ? "accent" : s === "scheduled" ? "info" : "neutral");
const statusLabel = (s: string) => (s === "dry_run" ? "dry run · not sent" : s);
const localInput = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
const slotText = (iso: string) => new Date(iso).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export function PublishPanel({ workspaceId, brandId, contentId, contentType, title, canPublish }: { workspaceId: string; brandId: string; contentId: string; contentType: string; title: string | null; canPublish: boolean }) {
  const base = `/workspaces/${workspaceId}/brands/${brandId}`;
  const options = useApi<{ channels: PublishChannel[]; accounts: Account[]; approval: string | null; status: string; mode?: "dry_run" | "live" }>(`${base}/content/${contentId}/publish-options`);
  const schedules = useApi<{ data: Schedule[] }>(`${base}/schedules?contentItemId=${contentId}`);
  const [targets, setTargets] = useState<Record<string, Target>>({});
  const [previews, setPreviews] = useState<Record<string, Preview>>({});
  const [when, setWhen] = useState<"now" | "later" | "queue">("later");
  const [at, setAt] = useState(localInput(new Date(Date.now() + 86_400_000)));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ err?: boolean; text: string }>();
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [editing, setEditing] = useState<string>();

  useEffect(() => {
    const ch = supabase().channel(`schedules:${contentId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "schedules", filter: `content_item_id=eq.${contentId}` }, () => void schedules.reload())
      .subscribe();
    return () => void supabase().removeChannel(ch);
  }, [contentId]);  // eslint-disable-line react-hooks/exhaustive-deps

  const usable = (options.data?.accounts ?? []).filter((a) => a.enabled && a.status === "active");
  const chosen = useMemo(() => Object.entries(targets).filter(([, t]) => t.on).map(([id]) => id), [targets]);
  const toggle = (id: string, on: boolean) => setTargets((t) => ({ ...t, [id]: t[id] ? { ...t[id]!, on } : { on, custom: false, text: "", settings: {} } }));
  const update = (id: string, patch: Partial<Target>) => setTargets((t) => ({ ...t, [id]: { ...t[id]!, ...patch } }));
  const body = (ids: string[]) => ids.map((id) => {
    const t = targets[id]!;
    return { accountId: id, text: t.custom ? t.text : null, settings: t.settings };
  });

  async function check(ids = chosen) {
    if (!ids.length) return;
    const r = await api<{ data: Preview[] }>(`${base}/content/${contentId}/publish/preview`, { method: "POST", body: JSON.stringify({ targets: body(ids) }) });
    setPreviews((p) => ({ ...p, ...Object.fromEntries(r.data.map((x) => [x.accountId, x])) }));
    // fill defaults the server applied (titles etc.) so the person sees them
    setTargets((t) => ({ ...t, ...Object.fromEntries(r.data.map((x) => [x.accountId, { ...t[x.accountId]!, settings: { ...x.settings, ...t[x.accountId]!.settings }, text: t[x.accountId]!.custom ? t[x.accountId]!.text : x.text }])) }));
    return r.data;
  }
  async function run<T>(fn: () => Promise<T>, ok: string | ((r: T) => string)) {
    setBusy(true);
    setMsg(undefined);
    try {
      const r = await fn();
      setMsg({ text: typeof ok === "string" ? ok : ok(r) });
      await schedules.reload();
    } catch (e) {
      if (e instanceof ApiError && Array.isArray(e.details)) {
        const by: Record<string, string[]> = {};
        for (const d of e.details as Array<{ path: string; message: string }>) (by[d.path.split(".")[0]!] ??= []).push(d.message);
        setErrors(by);
      }
      setMsg({ err: true, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }
  const schedule = () => run(async () => {
    setErrors({});
    const publishAt = when === "later" ? new Date(at).toISOString() : when;
    const r = await api<{ approval: string | null; scheduleIds: string[]; times: Array<{ publishAt: string }> }>(`${base}/content/${contentId}/publish`, {
      method: "POST", body: JSON.stringify({ publishAt, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, targets: body(chosen) }),
    });
    setTargets({});
    setPreviews({});
    celebrate();
    await options.reload();
    return r;
  }, (r) => `${when === "queue" ? `Added to the queue: ${r.times.map((t) => slotText(t.publishAt)).join(", ")}.` : `Scheduled to ${r.scheduleIds.length} account(s).`}${options.data?.mode !== "live" ? " Dry run: nothing will be sent." : ""}${r.approval ? ` ${r.approval}` : ""}`);

  const shortVideoSet = () => {
    const next: Record<string, Target> = { ...targets };
    for (const a of usable) if (SHORT_VIDEO.includes(a.channel)) next[a.id] = { on: true, custom: false, text: "", settings: a.channel === "youtube" ? { title: (title ?? "").slice(0, 100) } : {} };
    setTargets(next);
  };

  const queueAccounts = usable.filter((a) => chosen.includes(a.id));
  const queueBlocked = when === "queue" && queueAccounts.some((a) => !a.next_slot);
  if (options.error) return null;
  const dryRun = !!options.data && options.data.mode !== "live";
  const live = (schedules.data?.data ?? []).filter((s) => s.status !== "cancelled");
  const pill = "inline-flex h-9 cursor-pointer items-center gap-2 rounded-[10px] px-3 text-sm transition-colors duration-[var(--dur)] shadow-[inset_0_0_0_1px_var(--border-strong)] has-[:checked]:bg-[var(--accent-soft)] has-[:checked]:text-[var(--accent-ink)] has-[:checked]:shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--accent)_45%,transparent)] has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50";
  return (
    <Card className="flex flex-col gap-4">
      <CardHeader className="mb-0" title="Publish" action={options.data?.status === "approved" ? <Badge tone="success">approved</Badge> : <Badge tone="warning">needs approval</Badge>} />

      {dryRun && <p className="flex items-start gap-2 rounded-[10px] bg-[color-mix(in_srgb,var(--info)_10%,transparent)] px-3 py-2 text-[13px] text-[var(--text-muted)]" role="note"><FlaskConical size={15} aria-hidden className="mt-0.5 shrink-0 text-[var(--info)]" /><span><strong className="font-medium text-[var(--text)]">Dry run is on.</strong> Posts are checked and queued as usual, but nothing is sent to any platform.</span></p>}

      {live.length > 0 && (
        <ul className="flex flex-col gap-2 text-sm">
          {live.map((s) => (
            <li key={s.id} className="flex flex-col gap-1 rounded-[12px] bg-[var(--bg)] p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="flex min-w-0 items-center gap-2"><span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: channelDot(s.account?.channel) }} /><span className="truncate font-medium">{s.account?.display_name ?? s.account?.channel}</span></span>
                <Badge tone={tone(s.status)}>{statusLabel(s.status)}</Badge>
              </div>
              <p className="tabular text-[13px] text-[var(--text-muted)]">{new Date(s.publish_at).toLocaleString()}{s.attempts > 1 ? ` · ${s.attempts} tries` : ""}{!s.enabled ? " · turned off" : ""}</p>
              {s.last_error?.message && <p className="text-[13px] text-[var(--danger)]">{s.last_error.message}</p>}
              {s.external_url && <a className="inline-flex items-center gap-1 self-start text-[13px] font-medium text-[var(--accent-ink)] hover:underline" href={s.external_url} target="_blank" rel="noreferrer">View post<ExternalLink size={13} aria-hidden /></a>}
              {canPublish && ["scheduled", "missed", "failed", "dry_run"].includes(s.status) && (
                <div className="mt-1 flex flex-wrap gap-1">
                  {editing === s.id ? (
                    <form className="flex flex-wrap gap-1.5" onSubmit={(e) => { e.preventDefault(); const v = (e.currentTarget.elements.namedItem("at") as HTMLInputElement).value; void run(() => api(`${base}/schedules/${s.id}`, { method: "PATCH", body: JSON.stringify({ publishAt: new Date(v).toISOString() }) }).then(() => setEditing(undefined)), "Rescheduled."); }}>
                      <Input name="at" type="datetime-local" aria-label="New time" defaultValue={localInput(new Date(Math.max(Date.now() + 600_000, Date.parse(s.publish_at))))} className="w-auto min-w-0" />
                      <Button type="submit" disabled={busy}>Save</Button>
                    </form>
                  ) : <Button variant="ghost" size="sm" onClick={() => setEditing(s.id)}>Reschedule</Button>}
                  {s.status === "scheduled" && <Button variant="ghost" size="sm" disabled={busy} onClick={() => void run(() => api(`${base}/schedules/${s.id}`, { method: "PATCH", body: JSON.stringify({ enabled: !s.enabled }) }), s.enabled ? "Turned off." : "Turned on.")}>{s.enabled ? "Turn off" : "Turn on"}</Button>}
                  {s.status !== "scheduled" && <Button variant="ghost" size="sm" disabled={busy} onClick={() => void run(() => api(`${base}/schedules/${s.id}/retry`, { method: "POST" }), "Trying again.")}>Retry</Button>}
                  <Button variant="ghost" size="sm" disabled={busy} onClick={async () => { if (await confirmAction({ title: "Cancel this post?", body: `It won't go out to ${s.account?.display_name ?? "this account"}.`, confirm: "Cancel post", cancel: "Keep it", tone: "danger" })) void run(() => api(`${base}/schedules/${s.id}/cancel`, { method: "POST" }), "Cancelled."); }}>Cancel</Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {!options.data?.channels.length ? (
        <p className="text-sm text-[var(--text-muted)]">{contentType === "short_video" || contentType === "yt_script" ? "This is a script. Make the video in the video editor and send it to content, then publish that." : "This kind of content isn't published to a channel directly."}</p>
      ) : !usable.length ? (
        <p className="text-sm text-[var(--text-muted)]">No connected {options.data.channels.map((c) => CHANNEL_RULES[c].label).join(" / ")} accounts for this brand. Connect them in <Link className="font-medium text-[var(--accent-ink)] hover:underline" href={`/w/${workspaceId}/settings/channels`}>Settings → Channels</Link>.</p>
      ) : canPublish && (
        <>
          {options.data.approval && <p className="flex items-start gap-2 text-[13px] text-[var(--warning)]"><TriangleAlert size={14} aria-hidden className="mt-0.5 shrink-0" />{options.data.approval}</p>}
          {contentType === "video" && <div><Button variant="soft" size="sm" onClick={shortVideoSet}>Short-video set (Reels, TikTok, Shorts, Facebook)</Button></div>}
          <ul className="flex flex-col gap-2">
            {usable.map((a) => {
              const t = targets[a.id];
              const p = previews[a.id];
              const errs = errors[a.id] ?? [];
              return (
                <li key={a.id} className={cn("rounded-[12px] p-3 transition-[background-color,box-shadow] duration-[var(--dur)]", t?.on ? "bg-[var(--surface)] shadow-[inset_0_0_0_1.5px_var(--accent)]" : "bg-[var(--bg)] shadow-[inset_0_0_0_1px_var(--border)]")}>
                  <label className="flex min-h-8 cursor-pointer items-center gap-2.5 text-sm">
                    <input type="checkbox" checked={!!t?.on} onChange={(e) => toggle(a.id, e.target.checked)} />
                    {a.avatar_url ? <img src={a.avatar_url} alt="" className="h-6 w-6 rounded-full" /> : <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: channelDot(a.channel) }} />}
                    <span className="min-w-0 flex-1 truncate font-medium">{a.display_name}</span>
                    <span className="text-xs text-[var(--text-subtle)]">{CHANNEL_RULES[a.channel].label}</span>
                  </label>
                  {t?.on && (
                    <div className="mt-3 flex flex-col gap-3 border-t border-[var(--border)] pt-3">
                      <ChannelSettings channel={a.channel} value={t.settings} onChange={(settings) => update(a.id, { settings })} />
                      {a.channel !== "wordpress" && a.channel !== "email" && (
                        <label className="flex flex-col gap-1.5 text-[13px]">
                          <span className="flex min-h-8 items-center gap-2 text-[var(--text-muted)]"><input type="checkbox" checked={t.custom} onChange={(e) => update(a.id, { custom: e.target.checked, text: t.text || p?.text || "" })} /> Different text for this account</span>
                          {t.custom && <textarea className="field min-h-24 text-sm" value={t.text} onChange={(e) => update(a.id, { text: e.target.value })} />}
                        </label>
                      )}
                      {p && (
                        <div className="flex flex-col gap-1 text-[13px]">
                          <span className={cn("tabular", p.report.limit && p.report.length > p.report.limit ? "text-[var(--danger)]" : "text-[var(--text-subtle)]")}>{p.report.length}{p.report.limit ? ` / ${p.report.limit}` : ""} characters · {p.media.length ? p.media.map((m) => m.kind).join(", ") : "no media"}{p.thread ? ` · thread of ${p.thread.length}` : ""}</span>
                          {p.report.issues.map((i, k) => (
                            <p key={k} className={cn("flex items-start gap-1.5", i.severity === "error" ? "text-[var(--danger)]" : "text-[var(--warning)]")}>
                              {i.severity === "error" ? <CircleAlert size={14} aria-hidden className="mt-0.5 shrink-0" /> : <TriangleAlert size={14} aria-hidden className="mt-0.5 shrink-0" />}
                              <span><span className="sr-only">{i.severity === "error" ? "Error: " : "Warning: "}</span>{i.message}</span>
                            </p>
                          ))}
                        </div>
                      )}
                      {errs.map((m, k) => <p key={k} className="flex items-start gap-1.5 text-[13px] text-[var(--danger)]"><CircleAlert size={14} aria-hidden className="mt-0.5 shrink-0" /><span><span className="sr-only">Error: </span>{m}</span></p>)}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          <div className="flex flex-col gap-3 text-sm">
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="When to publish">
              <label className={pill}><input type="radio" name="when" checked={when === "later"} onChange={() => setWhen("later")} /> Pick a time</label>
              <label className={pill}><input type="radio" name="when" checked={when === "queue"} onChange={() => setWhen("queue")} /> Add to queue</label>
              <label className={pill}><input type="radio" name="when" checked={when === "now"} onChange={() => setWhen("now")} disabled={options.data.status !== "approved" && options.data.status !== "published"} /> Now</label>
            </div>
            {when === "queue" && (
              <ul className="flex flex-col gap-1 rounded-[10px] bg-[var(--bg)] px-3 py-2 text-[13px] text-[var(--text-muted)]">
                {!queueAccounts.length && <li>Pick accounts to see their next free posting time.</li>}
                {queueAccounts.map((a) => (
                  <li key={a.id}>
                    <span className="font-medium text-[var(--text)]">{a.display_name}</span>:{" "}
                    {a.next_slot ? `next free ${slotText(a.next_slot)}` : <>no free posting time. <Link className="font-medium text-[var(--accent-ink)] hover:underline" href={`/w/${workspaceId}/settings/channels`}>Set posting times</Link></>}
                  </li>
                ))}
              </ul>
            )}
            {when === "later" && <Input type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} aria-label="Publish at" />}
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" disabled={busy || !chosen.length} onClick={() => void run(() => check(), "Checked.")}>Check</Button>
              <Button disabled={busy || !chosen.length || queueBlocked} onClick={() => void schedule()}>{when === "now" ? "Publish" : when === "queue" ? "Queue" : "Schedule"} to {chosen.length || "…"}</Button>
            </div>
            <p className="text-[13px] text-[var(--text-subtle)]">Posts go out only if this content is approved and unchanged at that time; otherwise they&apos;re marked missed.</p>
          </div>
        </>
      )}
      {msg && <p className={cn("text-[13px]", msg.err ? "text-[var(--danger)]" : "text-[var(--success)]")} role="status">{msg.text}</p>}
    </Card>
  );
}
