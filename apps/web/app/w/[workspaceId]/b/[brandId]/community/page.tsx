"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import { BookmarkPlus, CheckCheck, CircleX, EyeOff, Hand, MessageSquareReply, Plus, RotateCcw, Search, Sparkles, Trash2, X } from "lucide-react";
import { CHANNEL_CAPABILITIES, CHANNEL_LIMITS, METRIC_KEYS, graphemeLength, type Channel, type ChannelCapability } from "@arcatic/core";
import { Avatar, Badge, Button, Card, CardHeader, EmptyState, Input, PageHeader, Skeleton, cn } from "@arcatic/ui";
import { api } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import { channelDot, channelLabel } from "@/lib/channels";
import { Spot } from "@/components/art/Spots";

type Reply = { id: string; body: string; status: "draft" | "sent_manually"; validation_report: { passed: boolean; issues: Array<{ message: string }> } | null; created_at: string };
type Comment = { id: string; channel: string; post_label: string | null; content_item_id: string | null; author_name: string; author_handle: string | null; body: string; commented_at: string; status: "open" | "replied" | "ignored"; replies: Reply[] };
type Saved = { id: string; title: string; body: string };
type Caps = { channels: ChannelCapability[]; accounts: Array<{ channel: string | null; status: string; enabled: boolean; settings?: { demo?: boolean } | null }>; commentSync: { available: boolean; reason: string } };

const ago = (iso: string) => { const m = Math.max(1, Math.round((Date.now() - Date.parse(iso)) / 60_000)); return m < 60 ? `${m}m ago` : m < 1440 ? `${Math.round(m / 60)}h ago` : `${Math.round(m / 1440)}d ago`; };
const TABS = [["inbox", "Inbox"], ["channels", "Channel support"], ["saved", "Saved replies"]] as const;
type Tab = (typeof TABS)[number][0];
const link = "font-medium text-[var(--accent-ink)] hover:underline";
const Dot = ({ channel }: { channel: string }) => <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: channelDot(channel) }} />;

export default function CommunityPage() {
  const { workspaceId, brandId } = useParams<{ workspaceId: string; brandId: string }>();
  const W = `/workspaces/${workspaceId}`, B = `${W}/brands/${brandId}`, bb = `/w/${workspaceId}/b/${brandId}`;
  const [tab, setTab] = useState<Tab>("inbox");
  const [status, setStatus] = useState<"open" | "replied" | "ignored" | "">("open");
  const [channel, setChannel] = useState("");
  const [q, setQ] = useState("");
  const qs = new URLSearchParams({ ...(status && { status }), ...(channel && { channel }), ...(q && { q }) }).toString();
  const list = useApi<{ data: Comment[]; counts: Record<string, number> }>(`${B}/community?${qs}`);
  const saved = useApi<{ data: Saved[] }>(`${W}/saved-replies`);
  const caps = useApi<Caps>(`${W}/community/capabilities`);
  const providers = useApi<{ data: Array<{ key: string; status: string }> }>(`${W}/providers`);
  const me = useApi<{ role: string }>(W);
  const canWrite = ["owner", "admin", "editor", "contributor"].includes(me.data?.role ?? "");
  const aiOff = providers.data?.data.find((p) => p.key === "ai")?.status === "not_configured";
  const [sel, setSel] = useState<string>();
  const [draft, setDraft] = useState("");
  const [msg, setMsg] = useState<{ err?: boolean; text: string }>();
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ channel: "instagram", authorName: "", body: "", postLabel: "" });

  const comments = list.data?.data ?? [];
  const current = comments.find((c) => c.id === sel) ?? comments[0];
  const counts = list.data?.counts ?? {};
  const channelsInUse = useMemo(() => [...new Set(comments.map((c) => c.channel))], [comments]);
  const limit = current ? CHANNEL_LIMITS[current.channel as Channel]?.maxChars ?? 1000 : 1000;
  const len = graphemeLength(draft);
  const run = async (fn: () => Promise<unknown>, ok: string) => { try { await fn(); setMsg({ text: ok }); await list.reload(); } catch (e) { setMsg({ err: true, text: (e as Error).message }); } };
  const filtered = !(status === "open" && !q && !channel);

  return (
    <div>
      <PageHeader eyebrow="Engage" title="Community" description="Comments on your posts and the replies you draft. Replies are checked against your Brand Kit before you record them as sent." art={<Spot name="tincans" />} />
      <div className="mb-5 flex gap-1 overflow-x-auto border-b border-[var(--border)]" role="tablist" aria-label="Community sections">
        {TABS.map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            className={cn("relative inline-flex min-h-10 items-center whitespace-nowrap px-3 text-sm font-medium transition-colors duration-[var(--dur)]",
              tab === k ? "text-[var(--text)] after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:rounded-full after:bg-[var(--accent)]" : "text-[var(--text-muted)] hover:text-[var(--text)]")}>
            {label}{k === "inbox" && <span className={cn("tabular ml-2 rounded-[6px] px-1.5 text-xs leading-5", (counts.open ?? 0) > 0 ? "bg-[var(--accent-soft)] text-[var(--accent-ink)]" : "bg-[var(--surface-2)] text-[var(--text-subtle)]")}>{counts.open ?? 0} open</span>}
          </button>
        ))}
      </div>
      {msg && (
        <p role="status" className={cn("mb-4 flex items-center gap-2 rounded-[12px] px-3.5 py-2.5 text-sm", msg.err ? "bg-[color-mix(in_srgb,var(--danger)_10%,var(--surface))] text-[var(--danger)]" : "bg-[color-mix(in_srgb,var(--success)_10%,var(--surface))] text-[var(--success)]")}>
          {msg.err ? <CircleX size={16} aria-hidden /> : <CheckCheck size={16} aria-hidden />}{msg.text}
        </p>
      )}

      {tab === "inbox" && (
        <div className="flex flex-col gap-5">
          <div role="status" className="flex items-start gap-3 rounded-[14px] bg-[var(--surface)] p-4 text-sm leading-relaxed shadow-[inset_0_0_0_1px_var(--border)]">
            <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-[10px] bg-[var(--surface-2)] text-[var(--text-muted)]"><Hand size={17} /></span>
            <p className="min-w-0 text-[var(--text-muted)]"><strong className="font-medium text-[var(--text)]">Comments are added by hand for now.</strong> {caps.data?.commentSync.reason ?? "No integration reads comments from a social network yet."} Replies are saved as drafts; Arcatic does not send them. Use <em>I sent this</em> after you reply on the platform. <button type="button" className={cn(link, "inline-flex min-h-6 items-center")} onClick={() => setTab("channels")}>What each channel supports</button></p>
          </div>

          {/* a messaging app: conversations on the left, the open one on the right */}
          <Card className="grid min-h-[560px] grid-cols-1 overflow-hidden p-0 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
            <div className="flex min-w-0 flex-col border-b border-[var(--border)] lg:border-b-0 lg:border-r">
              <div className="flex flex-col gap-3 border-b border-[var(--border)] p-4">
                <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Status filter">
                  {([["open", "Open"], ["replied", "Replied"], ["ignored", "Ignored"], ["", "All"]] as const).map(([k, label]) => (
                    <button key={k || "all"} type="button" aria-pressed={status === k} onClick={() => setStatus(k)}
                      className={cn("inline-flex h-8 items-center gap-1.5 rounded-[8px] px-2.5 text-[13px] font-medium transition-colors duration-[var(--dur)]",
                        status === k ? "bg-[var(--accent-soft)] text-[var(--accent-ink)]" : "text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]")}>
                      {label}{k && <span className="tabular text-xs opacity-80">{counts[k] ?? 0}</span>}</button>
                  ))}
                </div>
                <div className="flex gap-2">
                  <div className="relative min-w-0 flex-1">
                    <Search size={15} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-subtle)]" />
                    <Input className="pl-9" placeholder="Search comments" aria-label="Search comments" value={q} onChange={(e) => setQ(e.target.value)} />
                  </div>
                  <select aria-label="Channel" className="field h-10 w-auto max-w-[9.5rem]" value={channel} onChange={(e) => setChannel(e.target.value)}><option value="">All</option>{[...new Set([...channelsInUse, channel].filter(Boolean))].map((c) => <option key={c} value={c}>{channelLabel(c)}</option>)}</select>
                </div>
                {canWrite && <Button variant={adding ? "ghost" : "secondary"} onClick={() => setAdding((x) => !x)}>{adding ? <X size={16} aria-hidden /> : <Plus size={16} aria-hidden />}{adding ? "Close" : "Add a comment"}</Button>}
                {adding && (
                  <form className="pop flex flex-col gap-2 rounded-[12px] bg-[var(--bg)] p-3" onSubmit={(e) => { e.preventDefault(); void run(async () => { await api(`${B}/community/import`, { method: "POST", body: JSON.stringify({ comments: [{ channel: form.channel, authorName: form.authorName, body: form.body, postLabel: form.postLabel || undefined }] }) }); setForm({ ...form, authorName: "", body: "", postLabel: "" }); setAdding(false); }, "Comment added."); }}>
                    <select aria-label="Channel" className="field h-10" value={form.channel} onChange={(e) => setForm({ ...form, channel: e.target.value })}>{Object.keys(CHANNEL_CAPABILITIES).filter((c) => !["email", "wordpress"].includes(c)).map((c) => <option key={c} value={c}>{channelLabel(c)}</option>)}</select>
                    <Input required placeholder="Author name" value={form.authorName} onChange={(e) => setForm({ ...form, authorName: e.target.value })} aria-label="Author name" />
                    <Input placeholder="Which post (optional)" value={form.postLabel} onChange={(e) => setForm({ ...form, postLabel: e.target.value })} aria-label="Post" />
                    <textarea required placeholder="Paste the comment text" className="field min-h-20 py-2.5" value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} aria-label="Comment text" />
                    <Button type="submit">Add to inbox</Button>
                  </form>
                )}
              </div>
              {list.loading && !list.data ? (
                <div className="flex flex-col gap-1 p-2" aria-busy="true">{[0, 1, 2].map((i) => <div key={i} className="flex gap-3 p-2"><Skeleton className="h-9 w-9 shrink-0 rounded-full" /><div className="flex-1 space-y-2"><Skeleton className="h-3.5 w-1/2" /><Skeleton className="h-3 w-full" /></div></div>)}</div>
              ) : comments.length === 0 ? (
                <p className="px-4 py-8 text-center text-[13px] text-[var(--text-subtle)]">No comments in this view</p>
              ) : (
                <ul className="flex max-h-[560px] flex-col overflow-y-auto p-2">
                  {comments.map((c, i) => {
                    const on = current?.id === c.id;
                    return (
                      <li key={c.id} className={i < 6 ? "rise" : undefined} style={{ "--i": i } as React.CSSProperties}>
                        <button type="button" onClick={() => { setSel(c.id); setDraft(""); }} aria-current={on}
                          className={cn("relative flex w-full gap-3 rounded-[12px] px-3 py-2.5 text-left transition-colors duration-[var(--dur)]", on ? "bg-[var(--accent-soft)]" : "hover:bg-[var(--surface-2)]")}>
                          {on && <span aria-hidden className="absolute bottom-3 left-0 top-3 w-[3px] rounded-r-full bg-[var(--accent)]" />}
                          <span className="relative shrink-0">
                            <Avatar name={c.author_name} size={36} />
                            <span aria-hidden className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full shadow-[0_0_0_2px_var(--surface)]" style={{ background: channelDot(c.channel) }} />
                          </span>
                          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                            <span className="flex items-baseline gap-2 text-sm">
                              <span className={cn("truncate", c.status === "open" ? "font-medium text-[var(--text)]" : "text-[var(--text-muted)]")}>{c.author_name}</span>
                              <span className="ml-auto shrink-0 text-xs text-[var(--text-subtle)]">{ago(c.commented_at)}</span>
                            </span>
                            <span className="line-clamp-2 text-[13px] leading-snug text-[var(--text-muted)]">{c.body}</span>
                            {(c.status !== "open" || c.replies.some((r) => r.status === "draft")) && (
                              <span className="mt-1 flex flex-wrap gap-1.5">{c.status !== "open" && <Badge tone={c.status === "replied" ? "success" : "neutral"}>{c.status}</Badge>}{c.replies.some((r) => r.status === "draft") && <Badge tone="warning">draft reply</Badge>}</span>
                            )}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div className="flex min-w-0 flex-col">
              {!current ? (
                list.loading && !list.data ? <div className="space-y-3 p-6" aria-busy="true"><Skeleton className="h-6 w-48" /><Skeleton className="h-20" /></div> : (
                  <div className="grid flex-1 place-items-center p-6">
                    <EmptyState compact art={<Spot name="chai" />} title={filtered ? "Nothing matches" : "No open comments"}
                      body={counts.open || counts.replied || counts.ignored ? "Change the filters to see other comments." : "Add comments you receive on your posts to draft and track replies here."}
                      action={canWrite && !adding && !(counts.open || counts.replied || counts.ignored) ? <Button variant="secondary" size="sm" onClick={() => setAdding(true)}><Plus size={14} aria-hidden />Add a comment</Button> : undefined} />
                  </div>
                )
              ) : (
                <>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-[var(--border)] px-5 py-4">
                    <Avatar name={current.author_name} size={40} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline gap-x-2"><h2 className="font-display text-lg font-medium leading-tight">{current.author_name}</h2>{current.author_handle && <span className="text-sm text-[var(--text-muted)]">{current.author_handle}</span>}</div>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-[var(--text-subtle)]">
                        <span className="inline-flex items-center gap-1.5"><Dot channel={current.channel} />{channelLabel(current.channel)}</span>
                        <span>· {new Date(current.commented_at).toLocaleString()}</span>
                      </p>
                    </div>
                    <Badge tone="neutral">added by hand</Badge>
                  </div>

                  <div className="flex flex-1 flex-col gap-4 bg-[var(--bg)] px-5 py-5">
                    {current.post_label && <p className="self-center rounded-full bg-[var(--surface)] px-3 py-1 text-xs text-[var(--text-muted)] shadow-[inset_0_0_0_1px_var(--border)]">On: {current.content_item_id ? <Link href={`${bb}/content/${current.content_item_id}`} className={link}>{current.post_label}</Link> : current.post_label}</p>}
                    {/* their comment, as an incoming message */}
                    <div className="flex max-w-[88%] items-end gap-2 self-start">
                      <div className="rounded-[16px] rounded-bl-[6px] bg-[var(--surface)] px-4 py-3 text-[15px] leading-relaxed shadow-[inset_0_0_0_1px_var(--border)]">{current.body}</div>
                    </div>
                    {/* the replies drafted here, as outgoing messages */}
                    {current.replies.map((r) => (
                      <div key={r.id} className="flex max-w-[88%] flex-col items-end gap-1.5 self-end">
                        <div className={cn("rounded-[16px] rounded-br-[6px] px-4 py-3 text-sm leading-relaxed", r.status === "sent_manually" ? "bg-[var(--accent-soft)]" : "border border-dashed border-[var(--border-strong)] bg-[var(--surface)]")}>
                          <p className="whitespace-pre-wrap">{r.body}</p>
                          {r.validation_report && !r.validation_report.passed && r.status === "draft" && (
                            <ul className="mt-2 flex flex-col gap-1 border-t border-[var(--border)] pt-2 text-[13px] text-[var(--danger)]">{r.validation_report.issues.map((i) => <li key={i.message} className="flex gap-1.5"><CircleX size={14} aria-hidden className="mt-0.5 shrink-0" />{i.message}</li>)}</ul>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center justify-end gap-2">
                          <Badge tone={r.status === "sent_manually" ? "success" : "warning"}>{r.status === "sent_manually" ? "sent by you on the platform" : "draft reply"}</Badge>
                          <span className="text-xs text-[var(--text-subtle)]">{ago(r.created_at)}</span>
                        </div>
                        {r.status === "draft" && canWrite && (
                          <div className="flex flex-wrap justify-end gap-1">
                            <Button size="sm" disabled={!r.validation_report?.passed} title={r.validation_report?.passed ? undefined : "Fix the issues first"} onClick={() => run(() => api(`${B}/community/replies/${r.id}/mark-sent`, { method: "POST" }), "Recorded as sent.")}><CheckCheck size={14} aria-hidden />I sent this</Button>
                            <Button variant="ghost" size="sm" onClick={() => setDraft(r.body)}>Edit as new</Button>
                            <Button variant="ghost" size="sm" onClick={() => run(() => api(`${B}/community/replies/${r.id}`, { method: "DELETE" }), "Draft deleted.")}><Trash2 size={14} aria-hidden />Delete</Button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  {canWrite && current.status !== "replied" && (
                    <div className="flex flex-col gap-2 border-t border-[var(--border)] px-5 py-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-[13px] font-medium text-[var(--text)]">Reply</h3>
                        <select aria-label="Insert a saved reply" className="field field-sm w-auto max-w-[14rem]" value="" onChange={(e) => { const s = saved.data?.data.find((x) => x.id === e.target.value); if (s) setDraft(s.body); }}><option value="">Insert a saved reply…</option>{(saved.data?.data ?? []).map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}</select>
                        <Button variant="ghost" size="sm" className="ml-auto" disabled title={aiOff ? "Needs an AI model (Settings → Integrations)" : "Not available yet"}><Sparkles size={14} aria-hidden />Draft with AI</Button>
                      </div>
                      <textarea aria-label="Reply" aria-invalid={len > limit ? true : undefined} className="field min-h-24 py-2.5 leading-relaxed" placeholder={`Write your reply to ${current.author_name}…`} value={draft} onChange={(e) => setDraft(e.target.value)} />
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={cn("tabular text-xs", len > limit ? "font-medium text-[var(--danger)]" : "text-[var(--text-subtle)]")}>{len} / {limit}</span>
                        <Button className="ml-auto" disabled={!draft.trim()} onClick={() => run(async () => { await api(`${B}/community/${current.id}/replies`, { method: "POST", body: JSON.stringify({ body: draft }) }); setDraft(""); }, "Draft saved. Checked against your Brand Kit.")}><MessageSquareReply size={16} aria-hidden />Save draft</Button>
                      </div>
                      <p className="text-xs text-[var(--text-subtle)]">Arcatic doesn&apos;t post replies. Copy the draft to the platform, then record it with “I sent this”.</p>
                    </div>
                  )}
                  {canWrite && (current.status !== "replied" || draft.trim()) && (
                    <div className="flex flex-wrap gap-1 border-t border-[var(--border)] px-4 py-2.5">
                      {current.status === "open" && <Button variant="ghost" size="sm" onClick={() => run(() => api(`${B}/community/${current.id}`, { method: "PATCH", body: JSON.stringify({ status: "ignored" }) }), "Marked as ignored.")}><EyeOff size={15} aria-hidden />Ignore</Button>}
                      {current.status === "ignored" && <Button variant="ghost" size="sm" onClick={() => run(() => api(`${B}/community/${current.id}`, { method: "PATCH", body: JSON.stringify({ status: "open" }) }), "Reopened.")}><RotateCcw size={15} aria-hidden />Reopen</Button>}
                      {draft.trim() && <Button variant="ghost" size="sm" onClick={() => run(() => api(`${W}/saved-replies`, { method: "POST", body: JSON.stringify({ title: draft.slice(0, 40).trim(), body: draft.slice(0, 1000) }) }).then(() => saved.reload()), "Saved for reuse.")}><BookmarkPlus size={15} aria-hidden />Save as reusable reply</Button>}
                    </div>
                  )}
                </>
              )}
            </div>
          </Card>
        </div>
      )}

      {tab === "channels" && (
        <div className="flex flex-col gap-5">
          <div className="rounded-[14px] bg-[var(--surface)] p-4 text-sm leading-relaxed text-[var(--text-muted)] shadow-[inset_0_0_0_1px_var(--border)]">
            <p><strong className="font-medium text-[var(--text)]">What this page is for.</strong> Before relying on a channel, see what it can really provide. Facts come from the Postiz provider code in this repository (<code className="rounded-[5px] bg-[var(--surface-2)] px-1 font-mono text-[13px]">analytics()</code> and <code className="rounded-[5px] bg-[var(--surface-2)] px-1 font-mono text-[13px]">comment()</code>). “Not provided” never means zero. Reading incoming comments is <strong className="font-medium text-[var(--text)]">not integrated for any channel yet</strong>: Postiz cannot read comments, and a direct integration needs each platform&apos;s own review and permissions.</p>
          </div>
          <Card className="overflow-x-auto p-0">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead><tr className="border-b border-[var(--border)] text-[13px] text-[var(--text-subtle)]"><th className="px-5 py-3 font-normal">Channel</th><th className="px-2 py-3 font-normal">Account</th><th className="px-2 py-3 font-normal">Metrics available</th><th className="px-2 py-3 font-normal">Reply</th><th className="px-2 py-3 pr-5 font-normal">Read comments</th></tr></thead>
              <tbody className="divide-y divide-[var(--border)]">
                {(caps.data?.channels ?? Object.values(CHANNEL_CAPABILITIES)).map((c) => {
                  const acc = (caps.data?.accounts ?? []).filter((a) => a.channel === c.channel);
                  const real = acc.filter((a) => !a.settings?.demo && a.enabled);
                  const st = real.length ? (real.every((a) => a.status !== "active") ? "needs reconnect" : "connected") : acc.some((a) => a.settings?.demo) ? "demo history only" : "not connected";
                  return (
                    <tr key={c.channel} className="align-top transition-colors duration-[var(--dur)] hover:bg-[var(--bg)]">
                      <td className="px-5 py-3.5"><p className="flex items-center gap-2 font-medium"><Dot channel={c.channel} />{c.label}</p><p className="mt-1 max-w-xs text-xs leading-relaxed text-[var(--text-muted)]">{c.metricNote}</p></td>
                      <td className="px-2 py-3.5"><Badge tone={st === "connected" ? "success" : st === "needs reconnect" ? "warning" : "neutral"}>{st}</Badge></td>
                      <td className="px-2 py-3.5"><div className="flex max-w-[280px] flex-wrap gap-1">{METRIC_KEYS.map((m) => <span key={m} className={cn("rounded-[6px] px-1.5 py-0.5 text-xs", c.metrics.includes(m) ? "bg-[color-mix(in_srgb,var(--success)_13%,transparent)] text-[var(--success)]" : "bg-[var(--surface-2)] text-[var(--text-subtle)] line-through")} title={c.metrics.includes(m) ? "Provided" : "Not provided by this channel's adapter"}>{m.replace("_", " ")}</span>)}</div>{c.postMetrics && <p className="mt-1.5 text-xs text-[var(--text-subtle)]">+ per-post metrics</p>}</td>
                      <td className="px-2 py-3.5"><Badge tone={c.reply === "via_postiz" ? "accent" : "neutral"}>{c.reply === "via_postiz" ? "via Postiz" : "unsupported"}</Badge><p className="mt-1.5 max-w-[200px] text-xs leading-relaxed text-[var(--text-muted)]">{c.commentsNote}</p></td>
                      <td className="px-2 py-3.5 pr-5"><Badge tone="neutral">not integrated</Badge></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>
        </div>
      )}

      {tab === "saved" && <SavedReplies W={W} canWrite={canWrite} data={saved.data?.data} reload={saved.reload} loading={saved.loading} />}
    </div>
  );
}

function SavedReplies({ W, canWrite, data, reload, loading }: { W: string; canWrite: boolean; data?: Saved[]; reload: () => Promise<void>; loading: boolean }) {
  const [t, setT] = useState(""); const [b, setB] = useState(""); const [err, setErr] = useState("");
  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      {canWrite && (
        <Card className="self-start lg:col-span-5">
          <CardHeader title="New saved reply" description="Reusable replies for everyone in this workspace (up to 1,000 characters each)." />
          <form className="flex flex-col gap-2.5" onSubmit={async (e) => { e.preventDefault(); setErr(""); try { await api(`${W}/saved-replies`, { method: "POST", body: JSON.stringify({ title: t, body: b }) }); setT(""); setB(""); await reload(); } catch (x) { setErr((x as Error).message); } }}>
            <Input required maxLength={80} placeholder="Title, e.g. Shipping times" value={t} onChange={(e) => setT(e.target.value)} aria-label="Title" />
            <textarea required maxLength={1000} className="field min-h-28 py-2.5 leading-relaxed" placeholder="Reply text" value={b} onChange={(e) => setB(e.target.value)} aria-label="Reply text" />
            <div className="flex items-center gap-3"><Button type="submit">Save reply</Button><span className="tabular text-xs text-[var(--text-subtle)]">{b.length}/1000</span>{err && <span role="alert" className="text-sm text-[var(--danger)]">{err}</span>}</div>
          </form>
        </Card>
      )}
      <div className={canWrite ? "lg:col-span-7" : "lg:col-span-12"}>
        {!canWrite && <p className="mb-4 text-sm text-[var(--text-muted)]">Reusable replies for everyone in this workspace (up to 1,000 characters each).</p>}
        {loading && !data ? <div className="grid gap-3 sm:grid-cols-2" aria-busy="true"><Skeleton className="h-28" /><Skeleton className="h-28" /></div> : (data ?? []).length === 0 ? (
          <EmptyState art={<Spot name="notebook" />} title="No saved replies yet" body="Save the answers you give often, like delivery times or returns, and insert them from the inbox." />
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {data!.map((s, i) => (
              <li key={s.id} className={i < 6 ? "rise" : undefined} style={{ "--i": i } as React.CSSProperties}>
                <Card className="flex h-full flex-col gap-1.5 p-4 sm:p-5">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-display text-[17px] font-medium leading-snug">{s.title}</h3>
                    {canWrite && <button type="button" aria-label={`Delete ${s.title}`} className="-m-1.5 grid h-8 w-8 shrink-0 place-items-center rounded-[8px] text-[var(--text-subtle)] transition-colors duration-[var(--dur)] hover:bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] hover:text-[var(--danger)]" onClick={async () => { await api(`${W}/saved-replies/${s.id}`, { method: "DELETE" }); await reload(); }}><Trash2 size={15} /></button>}
                  </div>
                  <p className="whitespace-pre-wrap text-sm leading-relaxed text-[var(--text-muted)]">{s.body}</p>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
