"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import { BookmarkPlus, CheckCheck, EyeOff, Info, MessageSquareReply, Plus, RotateCcw, Sparkles, Trash2 } from "lucide-react";
import { CHANNEL_CAPABILITIES, CHANNEL_LIMITS, METRIC_KEYS, graphemeLength, type Channel, type ChannelCapability } from "@arcatic/core";
import { Badge, Button, Card, EmptyState, Input, PageHeader, Skeleton, cn } from "@arcatic/ui";
import { api } from "@/lib/api";
import { useApi } from "@/lib/use-api";

type Reply = { id: string; body: string; status: "draft" | "sent_manually"; validation_report: { passed: boolean; issues: Array<{ message: string }> } | null; created_at: string };
type Comment = { id: string; channel: string; post_label: string | null; content_item_id: string | null; author_name: string; author_handle: string | null; body: string; commented_at: string; status: "open" | "replied" | "ignored"; replies: Reply[] };
type Saved = { id: string; title: string; body: string };
type Caps = { channels: ChannelCapability[]; accounts: Array<{ channel: string | null; status: string; enabled: boolean; settings?: { demo?: boolean } | null }>; commentSync: { available: boolean; reason: string } };

const ago = (iso: string) => { const m = Math.max(1, Math.round((Date.now() - Date.parse(iso)) / 60_000)); return m < 60 ? `${m}m ago` : m < 1440 ? `${Math.round(m / 60)}h ago` : `${Math.round(m / 1440)}d ago`; };
const TABS = [["inbox", "Inbox"], ["channels", "Channel support"], ["saved", "Saved replies"]] as const;
type Tab = (typeof TABS)[number][0];
const field = "rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm";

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

  return (
    <div>
      <PageHeader eyebrow="Engage" title="Community" description="Comments on your posts and the replies you draft. Replies are checked against your Brand Kit before you record them as sent." />
      <div className="mb-5 flex gap-1 overflow-x-auto border-b border-[var(--border)]" role="tablist" aria-label="Community sections">
        {TABS.map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={cn("relative whitespace-nowrap px-3 py-2.5 text-sm", tab === k ? "font-semibold after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:rounded-full after:bg-[var(--accent)]" : "text-[var(--text-muted)] hover:text-[var(--text)]")}>
            {label}{k === "inbox" && <span className="tabular ml-1.5 text-xs text-[var(--text-subtle)]">{counts.open ?? 0} open</span>}
          </button>
        ))}
      </div>
      {msg && <p role="status" className={cn("mb-4 rounded-[var(--radius-sm)] px-3 py-2 text-sm", msg.err ? "bg-[color-mix(in_srgb,var(--danger)_12%,transparent)] text-[var(--danger)]" : "bg-[color-mix(in_srgb,var(--success)_12%,transparent)] text-[var(--success)]")}>{msg.text}</p>}

      {tab === "inbox" && (
        <>
          <div role="status" className="mb-4 flex items-start gap-3 rounded-[var(--radius)] border border-[var(--border-strong)] bg-[var(--surface)] p-3 text-sm">
            <Info size={18} aria-hidden className="mt-0.5 shrink-0 text-[var(--text-muted)]" />
            <p><strong>Comments are added by hand for now.</strong> {caps.data?.commentSync.reason ?? "No integration reads comments from a social network yet."} Replies are saved as drafts; Arcatic does not send them. Use <em>I sent this</em> after you reply on the platform. <button type="button" className="inline-flex min-h-6 items-center font-medium text-[var(--accent)] hover:underline" onClick={() => setTab("channels")}>What each channel supports</button></p>
          </div>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,380px)_1fr]">
            <Card className="flex min-w-0 flex-col gap-3 p-4">
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Status filter">
                {([["open", "Open"], ["replied", "Replied"], ["ignored", "Ignored"], ["", "All"]] as const).map(([k, label]) => (
                  <button key={k || "all"} type="button" aria-pressed={status === k} onClick={() => setStatus(k)} className={cn("rounded-full border px-3 py-1 text-xs font-medium", status === k ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]" : "border-[var(--border)] text-[var(--text-muted)] hover:bg-[var(--surface-2)]")}>
                    {label}{k && <span className="tabular ml-1">{counts[k] ?? 0}</span>}</button>
                ))}
              </div>
              <div className="flex gap-2">
                <Input placeholder="Search comments" aria-label="Search comments" value={q} onChange={(e) => setQ(e.target.value)} />
                <select aria-label="Channel" className={cn(field, "h-9")} value={channel} onChange={(e) => setChannel(e.target.value)}><option value="">All</option>{[...new Set([...channelsInUse, channel].filter(Boolean))].map((c) => <option key={c}>{c}</option>)}</select>
              </div>
              {canWrite && <Button variant="secondary" onClick={() => setAdding((x) => !x)}><Plus size={16} aria-hidden />{adding ? "Close" : "Add a comment"}</Button>}
              {adding && (
                <form className="flex flex-col gap-2 rounded-[var(--radius-sm)] border border-[var(--border)] p-3" onSubmit={(e) => { e.preventDefault(); void run(async () => { await api(`${B}/community/import`, { method: "POST", body: JSON.stringify({ comments: [{ channel: form.channel, authorName: form.authorName, body: form.body, postLabel: form.postLabel || undefined }] }) }); setForm({ ...form, authorName: "", body: "", postLabel: "" }); setAdding(false); }, "Comment added."); }}>
                  <select aria-label="Channel" className={cn(field, "h-9")} value={form.channel} onChange={(e) => setForm({ ...form, channel: e.target.value })}>{Object.keys(CHANNEL_CAPABILITIES).filter((c) => !["email", "wordpress"].includes(c)).map((c) => <option key={c}>{c}</option>)}</select>
                  <Input required placeholder="Author name" value={form.authorName} onChange={(e) => setForm({ ...form, authorName: e.target.value })} aria-label="Author name" />
                  <Input placeholder="Which post (optional)" value={form.postLabel} onChange={(e) => setForm({ ...form, postLabel: e.target.value })} aria-label="Post" />
                  <textarea required placeholder="Paste the comment text" className={cn(field, "min-h-20 py-2")} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} aria-label="Comment text" />
                  <Button type="submit">Add to inbox</Button>
                </form>
              )}
              {list.loading && !list.data ? <div className="flex flex-col gap-2"><Skeleton className="h-16" /><Skeleton className="h-16" /></div> : comments.length === 0 ? (
                <EmptyState title={status === "open" && !q && !channel ? "No open comments" : "Nothing matches"} body={counts.open || counts.replied || counts.ignored ? "Change the filters to see other comments." : "Add comments you receive on your posts to draft and track replies here."} />
              ) : (
                <ul className="flex max-h-[560px] flex-col gap-1 overflow-y-auto">
                  {comments.map((c) => (
                    <li key={c.id}><button type="button" onClick={() => { setSel(c.id); setDraft(""); }} aria-current={current?.id === c.id} className={cn("flex w-full flex-col gap-1 rounded-[var(--radius-sm)] border px-3 py-2.5 text-left transition", current?.id === c.id ? "border-[var(--accent)] bg-[var(--accent-soft)]" : "border-transparent hover:bg-[var(--surface-2)]")}>
                      <span className="flex items-center gap-2 text-sm"><span className="font-semibold">{c.author_name}</span><span className="text-xs capitalize text-[var(--text-muted)]">{c.channel}</span><span className="ml-auto text-xs text-[var(--text-subtle)]">{ago(c.commented_at)}</span></span>
                      <span className="line-clamp-2 text-[13px] text-[var(--text-muted)]">{c.body}</span>
                      <span className="flex gap-1.5">{c.status !== "open" && <Badge tone={c.status === "replied" ? "success" : "neutral"}>{c.status}</Badge>}{c.replies.some((r) => r.status === "draft") && <Badge tone="warning">draft reply</Badge>}</span>
                    </button></li>
                  ))}
                </ul>
              )}
            </Card>

            <Card className="min-w-0 p-5">
              {!current ? <EmptyState title="Select a comment" body="Pick a comment on the left to read it, draft a reply and track what you did." /> : (
                <div className="flex flex-col gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2"><h2 className="font-display text-lg font-semibold">{current.author_name}</h2>{current.author_handle && <span className="text-sm text-[var(--text-muted)]">{current.author_handle}</span>}<Badge>{current.channel}</Badge><span className="text-xs text-[var(--text-subtle)]">{new Date(current.commented_at).toLocaleString()}</span><Badge tone="neutral">added by hand</Badge></div>
                    {current.post_label && <p className="mt-1 text-sm text-[var(--text-muted)]">On: {current.content_item_id ? <Link href={`${bb}/content/${current.content_item_id}`} className="text-[var(--accent)] hover:underline">{current.post_label}</Link> : current.post_label}</p>}
                    <p className="mt-3 rounded-[var(--radius-sm)] bg-[var(--surface-2)] p-3 text-[15px]">{current.body}</p>
                  </div>
                  {current.replies.map((r) => (
                    <div key={r.id} className="rounded-[var(--radius-sm)] border border-[var(--border)] p-3 text-sm">
                      <div className="mb-1 flex items-center gap-2"><Badge tone={r.status === "sent_manually" ? "success" : "warning"}>{r.status === "sent_manually" ? "sent by you on the platform" : "draft reply"}</Badge><span className="text-xs text-[var(--text-subtle)]">{ago(r.created_at)}</span></div>
                      <p className="whitespace-pre-wrap">{r.body}</p>
                      {r.validation_report && !r.validation_report.passed && r.status === "draft" && <ul className="mt-2 text-[13px] text-[var(--danger)]">{r.validation_report.issues.map((i) => <li key={i.message}>✕ {i.message}</li>)}</ul>}
                      {r.status === "draft" && canWrite && (
                        <div className="mt-2 flex gap-2">
                          <Button className="h-8 px-3 text-xs" disabled={!r.validation_report?.passed} title={r.validation_report?.passed ? undefined : "Fix the issues first"} onClick={() => run(() => api(`${B}/community/replies/${r.id}/mark-sent`, { method: "POST" }), "Recorded as sent.")}><CheckCheck size={14} aria-hidden />I sent this</Button>
                          <Button variant="ghost" className="h-8 px-2 text-xs" onClick={() => setDraft(r.body)}>Edit as new</Button>
                          <Button variant="ghost" className="h-8 px-2 text-xs" onClick={() => run(() => api(`${B}/community/replies/${r.id}`, { method: "DELETE" }), "Draft deleted.")}><Trash2 size={14} aria-hidden />Delete</Button>
                        </div>
                      )}
                    </div>
                  ))}
                  {canWrite && current.status !== "replied" && (
                    <div className="flex flex-col gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="eyebrow">Reply</h3>
                        <select aria-label="Insert a saved reply" className={cn(field, "h-8 text-xs")} value="" onChange={(e) => { const s = saved.data?.data.find((x) => x.id === e.target.value); if (s) setDraft(s.body); }}><option value="">Insert a saved reply…</option>{(saved.data?.data ?? []).map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}</select>
                        <Button variant="ghost" className="ml-auto h-8 px-2 text-xs" disabled title={aiOff ? "Needs an AI model (Settings → Integrations)" : "Not available yet"}><Sparkles size={14} aria-hidden />Draft with AI</Button>
                      </div>
                      <textarea aria-label="Reply" className={cn(field, "min-h-24 py-2", len > limit && "border-[var(--danger)]")} placeholder={`Write your reply to ${current.author_name}…`} value={draft} onChange={(e) => setDraft(e.target.value)} />
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={cn("tabular text-xs", len > limit ? "text-[var(--danger)]" : "text-[var(--text-muted)]")}>{len} / {limit}</span>
                        <Button className="ml-auto" disabled={!draft.trim()} onClick={() => run(async () => { await api(`${B}/community/${current.id}/replies`, { method: "POST", body: JSON.stringify({ body: draft }) }); setDraft(""); }, "Draft saved. Checked against your Brand Kit.")}><MessageSquareReply size={16} aria-hidden />Save draft</Button>
                      </div>
                      <p className="text-xs text-[var(--text-subtle)]">Arcatic doesn&apos;t post replies. Copy the draft to the platform, then record it with “I sent this”.</p>
                    </div>
                  )}
                  {canWrite && (
                    <div className="flex flex-wrap gap-2 border-t border-[var(--border)] pt-3">
                      {current.status === "open" && <Button variant="ghost" onClick={() => run(() => api(`${B}/community/${current.id}`, { method: "PATCH", body: JSON.stringify({ status: "ignored" }) }), "Marked as ignored.")}><EyeOff size={16} aria-hidden />Ignore</Button>}
                      {current.status === "ignored" && <Button variant="ghost" onClick={() => run(() => api(`${B}/community/${current.id}`, { method: "PATCH", body: JSON.stringify({ status: "open" }) }), "Reopened.")}><RotateCcw size={16} aria-hidden />Reopen</Button>}
                      {draft.trim() && <Button variant="ghost" onClick={() => run(() => api(`${W}/saved-replies`, { method: "POST", body: JSON.stringify({ title: draft.slice(0, 40).trim(), body: draft.slice(0, 1000) }) }).then(() => saved.reload()), "Saved for reuse.")}><BookmarkPlus size={16} aria-hidden />Save as reusable reply</Button>}
                    </div>
                  )}
                </div>
              )}
            </Card>
          </div>
        </>
      )}

      {tab === "channels" && (
        <div className="flex flex-col gap-4">
          <Card className="text-sm"><p><strong>What this page is for.</strong> Before relying on a channel, see what it can really provide. Facts come from the Postiz provider code in this repository (<code>analytics()</code> and <code>comment()</code>). “Not provided” never means zero. Reading incoming comments is <strong>not integrated for any channel yet</strong>: Postiz cannot read comments, and a direct integration needs each platform&apos;s own review and permissions.</p></Card>
          <Card className="overflow-x-auto p-0">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead><tr className="border-b border-[var(--border)]"><th className="eyebrow px-4 py-3 font-semibold">Channel</th><th className="eyebrow px-2 py-3 font-semibold">Account</th><th className="eyebrow px-2 py-3 font-semibold">Metrics available</th><th className="eyebrow px-2 py-3 font-semibold">Reply</th><th className="eyebrow px-2 py-3 font-semibold">Read comments</th></tr></thead>
              <tbody className="divide-y divide-[var(--border)]">
                {(caps.data?.channels ?? Object.values(CHANNEL_CAPABILITIES)).map((c) => {
                  const acc = (caps.data?.accounts ?? []).filter((a) => a.channel === c.channel);
                  const real = acc.filter((a) => !a.settings?.demo && a.enabled);
                  const st = real.length ? (real.every((a) => a.status !== "active") ? "needs reconnect" : "connected") : acc.some((a) => a.settings?.demo) ? "demo history only" : "not connected";
                  return (
                    <tr key={c.channel} className="align-top">
                      <td className="px-4 py-3"><p className="font-semibold">{c.label}</p><p className="mt-1 max-w-xs text-xs text-[var(--text-muted)]">{c.metricNote}</p></td>
                      <td className="px-2 py-3"><Badge tone={st === "connected" ? "success" : st === "needs reconnect" ? "warning" : "neutral"}>{st}</Badge></td>
                      <td className="px-2 py-3"><div className="flex max-w-[260px] flex-wrap gap-1">{METRIC_KEYS.map((m) => <span key={m} className={cn("rounded px-1.5 py-0.5 text-[11px]", c.metrics.includes(m) ? "bg-[color-mix(in_srgb,var(--success)_14%,transparent)] text-[var(--success)]" : "bg-[var(--surface-2)] text-[var(--text-subtle)] line-through")} title={c.metrics.includes(m) ? "Provided" : "Not provided by this channel's adapter"}>{m.replace("_", " ")}</span>)}</div>{c.postMetrics && <p className="mt-1 text-[11px] text-[var(--text-subtle)]">+ per-post metrics</p>}</td>
                      <td className="px-2 py-3"><Badge tone={c.reply === "via_postiz" ? "accent" : "neutral"}>{c.reply === "via_postiz" ? "via Postiz" : "unsupported"}</Badge><p className="mt-1 max-w-[200px] text-[11px] text-[var(--text-muted)]">{c.commentsNote}</p></td>
                      <td className="px-2 py-3"><Badge tone="neutral">not integrated</Badge></td>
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
    <div className="flex flex-col gap-4">
      <p className="text-sm text-[var(--text-muted)]">Reusable replies for everyone in this workspace (up to 1,000 characters each).</p>
      {canWrite && (
        <Card><form className="flex flex-col gap-2" onSubmit={async (e) => { e.preventDefault(); setErr(""); try { await api(`${W}/saved-replies`, { method: "POST", body: JSON.stringify({ title: t, body: b }) }); setT(""); setB(""); await reload(); } catch (x) { setErr((x as Error).message); } }}>
          <Input required maxLength={80} placeholder="Title, e.g. Shipping times" value={t} onChange={(e) => setT(e.target.value)} aria-label="Title" />
          <textarea required maxLength={1000} className={cn(field, "min-h-20 py-2")} placeholder="Reply text" value={b} onChange={(e) => setB(e.target.value)} aria-label="Reply text" />
          <div className="flex items-center gap-2"><Button type="submit">Save reply</Button><span className="tabular text-xs text-[var(--text-muted)]">{b.length}/1000</span>{err && <span role="alert" className="text-sm text-[var(--danger)]">{err}</span>}</div>
        </form></Card>
      )}
      {loading && !data ? <Skeleton className="h-20" /> : (data ?? []).length === 0 ? <EmptyState title="No saved replies yet" body="Save the answers you give often, like delivery times or returns, and insert them from the inbox." /> : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {data!.map((s) => (
            <li key={s.id}><Card className="flex h-full flex-col gap-1"><div className="flex items-start justify-between gap-2"><h3 className="font-semibold">{s.title}</h3>{canWrite && <button type="button" aria-label={`Delete ${s.title}`} className="text-[var(--text-subtle)] hover:text-[var(--danger)]" onClick={async () => { await api(`${W}/saved-replies/${s.id}`, { method: "DELETE" }); await reload(); }}><Trash2 size={15} /></button>}</div><p className="text-sm text-[var(--text-muted)]">{s.body}</p></Card></li>
          ))}
        </ul>
      )}
    </div>
  );
}
