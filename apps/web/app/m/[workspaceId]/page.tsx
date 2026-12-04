"use client";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { CalendarDays, CircleCheckBig, ExternalLink, Images, Inbox as InboxIcon, Monitor, PenLine, RotateCcw, Search, type LucideIcon } from "lucide-react";
import { Badge, Button, Card, EmptyState, Skeleton, buttonClass, cn } from "@arcatic/ui";
import { api, ApiError } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import { useAiPrice } from "@/lib/ai";
import type { MediaAsset } from "@/lib/media";
import { channelDot, channelLabel } from "@/lib/channels";
import { ConfirmDialog } from "@/components/ads/ConfirmDialog";
import { MediaThumb } from "@/components/media/MediaThumb";
import { NotificationsBell } from "@/components/mobile/Notifications";
import { InstallButton } from "@/components/mobile/RegisterSW";
import { Composer } from "@/components/mobile/Composer";
import { DraftEditor, DraftList } from "@/components/mobile/Drafts";
import { ProviderNotice } from "@/components/ProviderNotice";
import { MugguMark } from "@/components/art/Muggu";
import { Spot } from "@/components/art/Spots";
import { celebrate } from "@/components/art/Celebrate";

type Tab = "inbox" | "create" | "calendar" | "media" | "status";
type InboxItem = { kind: "content_approval" | "service_delivery" | "ad_request"; id: string; brandId: string | null; brandName: string | null; title: string; subtitle: string; at: string; dueAt: string | null; canDecide: boolean; ref: { contentItemId?: string | null; campaignId?: string | null; confirm?: string | null } };
type Sched = { id: string; brand_id: string; content_item_id: string; publish_at: string; published_at?: string | null; status: string; external_url: string | null; last_error: { message?: string } | null; item: { title: string | null; type: string } | Array<{ title: string | null; type: string }> | null; account: { display_name: string | null; channel: string } | Array<{ display_name: string | null; channel: string }> | null };
const one = <T,>(x: T | T[] | null) => (Array.isArray(x) ? x[0] ?? null : x);
const TABS: Array<{ id: Tab; label: string; icon: LucideIcon; line: string }> = [
  { id: "inbox", label: "Inbox", icon: InboxIcon, line: "Approvals and deliveries waiting for you" },
  { id: "calendar", label: "Calendar", icon: CalendarDays, line: "What's going out over the next two weeks" },
  { id: "create", label: "Create", icon: PenLine, line: "Write a post, finish a draft, or have AI write one" },
  { id: "media", label: "Media", icon: Images, line: "Pictures, videos and audio in the library" },
  { id: "status", label: "Status", icon: CircleCheckBig, line: "What was published, what's waiting and what failed" },
];
const dayLabel = (iso: string) => new Date(iso).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
const time = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
const statusTone = (s: string) => (s === "published" ? "success" : s === "failed" || s === "missed" ? "danger" : s === "publishing" ? "warning" : s === "scheduled" ? "info" : "neutral");
const KIND = { content_approval: ["Approval", "accent"], service_delivery: ["Service delivery", "info"], ad_request: ["Ad request", "warning"] } as const;
const note = (err?: boolean) => cn("rise rounded-[12px] px-3.5 py-2.5 text-sm",
  err ? "bg-[color-mix(in_srgb,var(--danger)_8%,var(--surface))] text-[var(--danger)]" : "bg-[color-mix(in_srgb,var(--success)_9%,var(--surface))] text-[var(--success)]");
const big = "h-11 text-base";   // 16px text stops phones zooming into a focused field
const stack = (n = 3, h = "h-28") => <div className="flex flex-col gap-3" aria-busy="true">{Array.from({ length: n }, (_, i) => <Skeleton key={i} className={cn(h, "rounded-[16px]")} />)}</div>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Where a tapped push notification about a service request lands: a highlighted card above the Inbox. */
function ServiceUpdate({ ws }: { ws: string }) {
  const p = useSearchParams();
  const id = p.get("service"), brand = p.get("brand");
  const req = useApi<{ title: string; stage: string }>(id && brand && UUID.test(id) && UUID.test(brand) ? `/workspaces/${ws}/brands/${brand}/services/${id}` : null);
  if (!req.data) return null;
  return (
    <div role="status" className="pop mb-4 flex flex-col gap-1 rounded-[16px] bg-[var(--surface)] p-4 shadow-[inset_0_0_0_1.5px_var(--accent),var(--shadow-2)]" data-testid="service-update">
      <p className="text-[13px] text-[var(--accent-ink)]">Service request</p>
      <p className="font-display text-[17px] font-medium">{req.data.title}</p>
      <p className="text-sm text-[var(--text-muted)]">{req.data.stage}</p>
      <Link href={`/w/${ws}/b/${brand}/services/${id}`} className={cn(buttonClass("primary", "lg"), "mt-2 w-full")}>Open request</Link>
    </div>
  );
}

function Inbox({ ws }: { ws: string }) {
  const { data, reload, error } = useApi<{ data: InboxItem[]; counts: Record<string, number> }>(`/workspaces/${ws}/inbox`);
  const [comment, setComment] = useState<Record<string, string>>({});
  const [ad, setAd] = useState<InboxItem>();
  const [msg, setMsg] = useState<{ err?: boolean; text: string }>();
  const decide = async (it: InboxItem, decision: "approved" | "changes_requested") => {
    setMsg(undefined);
    try {
      await api(`/workspaces/${ws}/brands/${it.brandId}/approvals/${it.id}/decide`, { method: "POST", body: JSON.stringify({ decision, comment: comment[it.id] || undefined }) });
      setMsg({ text: decision === "approved" ? "Approved." : "Changes requested." }); void reload();
      if (decision === "approved") celebrate();
    } catch (e) { setMsg({ err: true, text: (e as Error).message }); }
  };
  if (error && !data) return <p role="alert" className={note(true)}>The inbox couldn&apos;t be loaded: {error}</p>;
  if (!data) return stack();
  return (
    <div className="flex flex-col gap-3">
      {msg && <p className={note(msg.err)} role="status">{msg.text}</p>}
      {data.data.length === 0 && <EmptyState art={<Spot name="stamp" />} title="You're all caught up" body="Drafts sent for approval, service deliveries and ad requests land here when they need you." />}
      {data.data.map((it, i) => (
        <Card key={`${it.kind}:${it.id}`} className="rise flex flex-col gap-3 p-4" style={{ "--i": Math.min(i, 5) } as React.CSSProperties}>
          <div className="flex min-w-0 items-center gap-2 text-[13px] text-[var(--text-muted)]"><Badge tone={KIND[it.kind][1]}>{KIND[it.kind][0]}</Badge><span className="truncate">{it.brandName}</span></div>
          <div>
            <p className="font-display text-[17px] font-medium leading-snug">{it.title}</p>
            <p className="mt-0.5 text-sm text-[var(--text-muted)]">{it.subtitle}</p>
          </div>
          {it.kind === "content_approval" && (
            <>
              <Link className="inline-flex min-h-10 items-center self-start text-sm font-medium text-[var(--accent-ink)]" href={`/w/${ws}/b/${it.brandId}/content/${it.ref.contentItemId}`}>Open the draft</Link>
              {it.canDecide && <>
                <input className={cn("field", big)} aria-label={`Comment on ${it.title}`} placeholder="Comment (needed to request changes)" value={comment[it.id] ?? ""} onChange={(e) => setComment({ ...comment, [it.id]: e.target.value })} />
                <div className="grid grid-cols-2 gap-2"><Button size="lg" onClick={() => void decide(it, "approved")}>Approve</Button><Button size="lg" variant="secondary" disabled={!comment[it.id]?.trim()} onClick={() => void decide(it, "changes_requested")}>Request changes</Button></div>
              </>}
            </>
          )}
          {it.kind === "service_delivery" && <Link href={`/w/${ws}/b/${it.brandId}/services/${it.id}`} className={cn(buttonClass("primary", "lg"), "w-full")}>Review delivery</Link>}
          {it.kind === "ad_request" && it.canDecide && <div className="grid grid-cols-2 gap-2"><Button size="lg" onClick={() => setAd(it)}>Approve…</Button><Link href={`/w/${ws}/b/${it.brandId}/ads/${it.ref.campaignId}`} className={cn(buttonClass("secondary", "lg"), "w-full")}>Details</Link></div>}
        </Card>
      ))}
      {ad && <ConfirmDialog title="Approve ad request" summary={ad.subtitle} phrase={ad.ref.confirm ?? null} actionLabel="Approve" danger onClose={() => setAd(undefined)}
        onConfirm={async (t) => { await api(`/workspaces/${ws}/brands/${ad.brandId}/ads/requests/${ad.id}/decide`, { method: "POST", body: JSON.stringify({ decision: "approved", confirmation: t }) }); setMsg({ text: "Approved." }); void reload(); celebrate(); }} />}
    </div>
  );
}

function QuickCreate({ ws }: { ws: string }) {
  const router = useRouter();
  const { data, error } = useApi<{ canCreate: boolean; brands: Array<{ id: string; name: string; ready: boolean; languages: string[] }>; types: Array<{ type: string; label: string; channels: string[]; defaultChannel: string | null; cost: { estimate: number } }> }>(`/workspaces/${ws}/quick-create/options`);
  const [brand, setBrand] = useState("");
  const [type, setType] = useState("social_post");
  const [channel, setChannel] = useState("");
  const [topic, setTopic] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ err?: boolean; text: string }>();
  const t = data?.types.find((x) => x.type === type);
  const price = useAiPrice(ws);
  useEffect(() => { if (!brand && data?.brands.find((b) => b.ready)) setBrand(data.brands.find((b) => b.ready)!.id); }, [data, brand]);
  useEffect(() => { setChannel(t?.defaultChannel ?? ""); }, [type]);  // eslint-disable-line react-hooks/exhaustive-deps
  if (error && !data) return <p role="alert" className={note(true)}>{error}</p>;
  if (!data) return stack(3, "h-14");
  if (!data.canCreate) return <p className="rounded-[12px] bg-[var(--surface-2)] px-4 py-3 text-sm text-[var(--text-muted)]">Your role can't create content.</p>;
  async function go(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setMsg(undefined);
    try {
      const b = data!.brands.find((x) => x.id === brand)!;
      const r = await api<{ job: { id: string }; contentItemId?: string }>(`/workspaces/${ws}/brands/${brand}/content`, { method: "POST", idempotencyKey: crypto.randomUUID(), body: JSON.stringify({ type, input: { topic, ...(channel && { channel }), language: b.languages[0] ?? "en" } }) });
      setTopic("");
      setMsg({ text: "Writing it now — you'll find it in Content in a minute." });
      if (r.contentItemId) router.push(`/w/${ws}/b/${brand}/content/${r.contentItemId}`);
    } catch (err) { setMsg({ err: true, text: err instanceof ApiError && err.code === "insufficient_credits" ? "Not enough credits." : (err as Error).message }); } finally { setBusy(false); }
  }
  const sel = cn("field", big);
  const lab = "flex flex-col gap-1.5 text-[13px] font-medium";
  return (
    <form className="flex flex-col gap-4" onSubmit={go}>
      <label className={lab}>Brand<select className={sel} value={brand} onChange={(e) => setBrand(e.target.value)}>{data.brands.map((b) => <option key={b.id} value={b.id} disabled={!b.ready}>{b.name}{b.ready ? "" : " (approve its Brand Kit first)"}</option>)}</select></label>
      <label className={lab}>What<select className={sel} value={type} onChange={(e) => setType(e.target.value)}>{data.types.map((x) => <option key={x.type} value={x.type}>{x.label} · {price({ ...x.cost, max: x.cost.estimate }).estimate} credit{x.cost.estimate === 1 ? "" : "s"}</option>)}</select></label>
      {t && t.channels.length > 1 && <label className={lab}>Channel<select className={sel} value={channel} onChange={(e) => setChannel(e.target.value)}>{t.channels.map((c) => <option key={c} value={c}>{channelLabel(c)}</option>)}</select></label>}
      <label className={lab}>About<textarea className="field min-h-32 py-3 text-base font-normal" required minLength={3} maxLength={2000} value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="e.g. Our new weekend thali, available from Saturday" /></label>
      <Button type="submit" size="lg" className="w-full" disabled={busy || !brand || topic.trim().length < 3}>{busy ? "Starting…" : "Generate"}</Button>
      {msg && <p className={note(msg.err)} role="status">{msg.text}</p>}
    </form>
  );
}

function Create({ ws }: { ws: string }) {
  const params = useSearchParams();
  const router = useRouter();
  // the open draft is in the address, so a reload or the back button keeps its place
  const draft = params.get("draft"), draftBrand = params.get("brand");
  const opened = draft && draftBrand && UUID.test(draft) && UUID.test(draftBrand) ? { id: draft, brandId: draftBrand } : null;
  const [mode, setMode] = useState<"write" | "drafts" | "generate">(opened ? "drafts" : "write");
  const [listBrand, setListBrand] = useState(opened?.brandId ?? "");
  const openDraft = (brandId: string, id: string) => { setListBrand(brandId); router.push(`/m/${ws}?tab=create&brand=${brandId}&draft=${id}`); };
  return (
    <div className="flex flex-col gap-4">
      <div role="group" aria-label="How to create" className="grid grid-cols-3 gap-1 rounded-[14px] bg-[var(--surface-2)] p-1">
        {([["write", "Write it yourself"], ["drafts", "My drafts"], ["generate", "Generate with AI"]] as const).map(([k, l]) => (
          <button key={k} type="button" aria-pressed={mode === k} onClick={() => setMode(k)}
            className={cn("min-h-11 rounded-[10px] px-2 text-[13px] font-medium leading-tight transition-[background-color,color,box-shadow] duration-[var(--dur)]",
              mode === k ? "bg-[var(--surface)] text-[var(--text)] shadow-[inset_0_0_0_1px_var(--border),var(--shadow-1)]" : "text-[var(--text-muted)]")}>{l}</button>
        ))}
      </div>
      <div hidden={mode !== "write"}><Composer ws={ws} /></div>
      {mode === "drafts" && (opened
        ? <DraftEditor key={opened.id} ws={ws} brandId={opened.brandId} contentId={opened.id} onBack={() => router.replace(`/m/${ws}?tab=create`)} onOpen={openDraft} />
        : <DraftList ws={ws} brand={listBrand} onBrand={setListBrand} onOpen={openDraft} />)}
      {mode === "generate" && <><ProviderNotice workspaceId={ws} need="ai" what="Generating here" /><QuickCreate ws={ws} /></>}
    </div>
  );
}

function Agenda({ ws }: { ws: string }) {
  const [rows, setRows] = useState<Sched[]>([]);
  const [cursor, setCursor] = useState<string | null | undefined>(undefined);
  const [err, setErr] = useState("");
  const load = async (c?: string | null) => {
    const r = await api<{ data: Sched[]; next_cursor: string | null }>(`/workspaces/${ws}/agenda?limit=40${c ? `&cursor=${encodeURIComponent(c)}` : ""}`);
    setRows((x) => (c ? [...x, ...r.data] : r.data)); setCursor(r.next_cursor);
  };
  useEffect(() => { setErr(""); void load().catch((e: Error) => setErr(e.message)); }, [ws]);  // eslint-disable-line react-hooks/exhaustive-deps
  const days = useMemo(() => {
    const m = new Map<string, Sched[]>();
    for (const r of rows) { const k = r.publish_at.slice(0, 10); m.set(k, [...(m.get(k) ?? []), r]); }
    return [...m.entries()];
  }, [rows]);
  return (
    <div className="flex flex-col gap-5">
      {err && <p role="alert" className={note(true)}>The calendar couldn&apos;t be loaded: {err}</p>}
      {cursor === undefined && !err && stack(3, "h-16")}
      {cursor !== undefined && rows.length === 0 && <EmptyState art={<Spot name="calendar" />} title="Nothing scheduled in the next two weeks" body="Approved posts you schedule, here or in the full app, show up by day." />}
      {days.map(([d, list]) => (
        <section key={d}>
          <h2 className="mb-2 font-display text-[15px] font-medium text-[var(--text-muted)]">{dayLabel(list[0]!.publish_at)}</h2>
          <ul className="flex flex-col gap-2">
            {list.map((s) => { const it = one(s.item); const acc = one(s.account); return (
              <li key={s.id}>
                <Link href={`/w/${ws}/b/${s.brand_id}/content/${s.content_item_id}`} className="flex min-h-16 items-center gap-3 rounded-[14px] bg-[var(--surface)] px-3.5 py-3 text-sm shadow-[inset_0_0_0_1px_var(--border),var(--shadow-1)] transition-colors duration-[var(--dur)] active:bg-[var(--surface-2)]">
                  <span className="tabular w-12 shrink-0 font-display text-[15px] font-medium">{time(s.publish_at)}</span>
                  <span aria-hidden className="h-8 w-[3px] shrink-0 rounded-full" style={{ background: channelDot(acc?.channel) }} />
                  <span className="min-w-0 flex-1"><span className="block truncate font-medium">{it?.title ?? "Untitled"}</span><span className="block truncate text-[13px] text-[var(--text-muted)]">{channelLabel(acc?.channel)} · {acc?.display_name}</span></span>
                  <Badge tone={statusTone(s.status)}>{s.status === "dry_run" ? "dry run" : s.status}</Badge>
                </Link>
              </li>
            ); })}
          </ul>
        </section>
      ))}
      {cursor && <Button variant="secondary" size="lg" onClick={() => void load(cursor).catch((e: Error) => setErr(e.message))}>Load more</Button>}
    </div>
  );
}

function Media({ ws }: { ws: string }) {
  const [q, setQ] = useState("");
  const [kind, setKind] = useState("");
  const [rows, setRows] = useState<MediaAsset[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [err, setErr] = useState("");
  const load = async (c?: string | null) => {
    const p = new URLSearchParams({ limit: "30", ...(q && { q }), ...(kind && { kind }), ...(c && { cursor: c }) });
    const r = await api<{ data: MediaAsset[]; next_cursor: string | null }>(`/workspaces/${ws}/media?${p}`);
    setRows((x) => (c ? [...x, ...r.data] : r.data)); setCursor(r.next_cursor); setLoaded(true);
  };
  useEffect(() => { const t = setTimeout(() => { setErr(""); void load().catch((e: Error) => { setErr(e.message); setLoaded(true); }); }, 250); return () => clearTimeout(t); }, [ws, q, kind]);  // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="flex flex-col gap-4">
      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <Search size={18} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-subtle)]" />
          <input className={cn("field pl-10", big)} placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search media" />
        </div>
        <select className={cn("field w-auto", big)} value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Kind"><option value="">All</option><option value="image">Images</option><option value="video">Videos</option><option value="audio">Audio</option></select>
      </div>
      {err && <p role="alert" className={note(true)}>The library couldn&apos;t be loaded: {err}</p>}
      {!loaded && <div className="grid grid-cols-3 gap-1.5" aria-busy="true">{Array.from({ length: 9 }, (_, i) => <div key={i} aria-hidden className="skeleton aspect-square" />)}</div>}
      {loaded && !err && rows.length === 0 && <EmptyState art={<Spot name="photos" />} title={q || kind ? "Nothing matches" : "No media yet"} body={q || kind ? "Try another word, or show all kinds." : "Pictures and videos you add to drafts, or upload in the full app, collect here."} />}
      <div className="grid grid-cols-3 gap-1.5 empty:hidden">{rows.map((a) => <Link key={a.id} href={`/w/${ws}/media`} aria-label={a.title ?? a.kind} className="overflow-hidden rounded-[10px] shadow-[inset_0_0_0_1px_var(--border)]"><MediaThumb workspaceId={ws} asset={a} className="aspect-square w-full" /></Link>)}</div>
      {cursor && <Button variant="secondary" size="lg" onClick={() => void load(cursor).catch((e: Error) => setErr(e.message))}>Load more</Button>}
    </div>
  );
}

function Status({ ws }: { ws: string }) {
  const [filter, setFilter] = useState<"" | "failed" | "active" | "published">("");
  const [rows, setRows] = useState<Sched[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [msg, setMsg] = useState<{ err?: boolean; text: string }>();
  const load = async (c?: string | null) => {
    const p = new URLSearchParams({ limit: "30", ...(filter && { status: filter }), ...(c && { cursor: c }) });
    const r = await api<{ data: Sched[]; next_cursor: string | null }>(`/workspaces/${ws}/publishing/status?${p}`);
    setRows((x) => (c ? [...x, ...r.data] : r.data)); setCursor(r.next_cursor); setLoaded(true);
  };
  useEffect(() => { void load().catch((e: Error) => { setMsg({ err: true, text: `The list couldn't be loaded: ${e.message}` }); setLoaded(true); }); }, [ws, filter]);  // eslint-disable-line react-hooks/exhaustive-deps
  const retry = async (s: Sched) => {
    setMsg(undefined);
    try { await api(`/workspaces/${ws}/brands/${s.brand_id}/schedules/${s.id}/retry`, { method: "POST", body: "{}" }); setMsg({ text: "Retrying." }); void load(); } catch (e) { setMsg({ err: true, text: (e as Error).message }); }
  };
  return (
    <div className="flex flex-col gap-4">
      <div role="tablist" aria-label="Show" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {([["", "All"], ["failed", "Failed"], ["active", "Upcoming"], ["published", "Published"]] as const).map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={filter === k} onClick={() => setFilter(k)}
            className={cn("h-10 shrink-0 rounded-full px-4 text-sm transition-colors duration-[var(--dur)]", filter === k ? "bg-[var(--text)] font-medium text-[var(--bg)]" : "bg-[var(--surface)] text-[var(--text-muted)] shadow-[inset_0_0_0_1px_var(--border)]")}>{l}</button>
        ))}
      </div>
      {msg && <p className={note(msg.err)} role="status">{msg.text}</p>}
      {!loaded && stack(3, "h-24")}
      {loaded && rows.length === 0 && !msg?.err && <EmptyState art={<Spot name="lamps" />} title={filter === "failed" ? "Nothing has failed" : "Nothing here yet"} body={filter === "failed" ? "Posts that couldn't go out would show here with a way to retry." : "Scheduled and published posts show here with how each one went."} />}
      {rows.map((s) => { const it = one(s.item); const acc = one(s.account); const canRetry = s.status === "failed" || s.status === "missed" || s.status === "dry_run"; return (
        <Card key={s.id} className="flex flex-col gap-2 p-4 text-sm">
          <div className="flex items-start gap-2"><span className="min-w-0 flex-1 font-medium leading-snug">{it?.title ?? "Untitled"}</span><Badge tone={statusTone(s.status)}>{s.status === "dry_run" ? "dry run" : s.status}</Badge></div>
          <p className="flex min-w-0 items-center gap-1.5 text-[13px] text-[var(--text-muted)]"><span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: channelDot(acc?.channel) }} /><span className="truncate">{channelLabel(acc?.channel)} · {acc?.display_name} · {new Date(s.published_at ?? s.publish_at).toLocaleString()}</span></p>
          {s.last_error?.message && s.status === "failed" && <p className="rounded-[10px] bg-[color-mix(in_srgb,var(--danger)_8%,var(--surface))] px-3 py-2 text-[13px] text-[var(--danger)]">{s.last_error.message}</p>}
          {(s.external_url || canRetry) && (
            <div className="flex flex-wrap gap-2 pt-1">
              {s.external_url && <a className={buttonClass("secondary")} href={s.external_url} target="_blank" rel="noreferrer"><ExternalLink size={16} aria-hidden />View post</a>}
              {canRetry && <Button variant="soft" onClick={() => void retry(s)}><RotateCcw size={16} aria-hidden />Retry</Button>}
            </div>
          )}
        </Card>
      ); })}
      {cursor && <Button variant="secondary" size="lg" onClick={() => void load(cursor)}>Load more</Button>}
    </div>
  );
}

function Hub() {
  const { workspaceId: ws } = useParams<{ workspaceId: string }>();
  const params = useSearchParams();
  const router = useRouter();
  const tab = (params.get("tab") as Tab) || "inbox";
  const w = useApi<{ name: string }>(`/workspaces/${ws}`);
  // once opened, the Create tab stays mounted so a half-written post and its pictures survive a look elsewhere
  const [composing, setComposing] = useState(false);
  useEffect(() => { if (tab === "create") setComposing(true); }, [tab]);
  const inbox = useApi<{ counts: Record<string, number> }>(`/workspaces/${ws}/inbox`);
  const pending = inbox.data ? Object.values(inbox.data.counts).reduce((a, b) => a + b, 0) : 0;
  useEffect(() => { try { localStorage.setItem("arcatic:lastWorkspace", ws); } catch { /* private mode */ } }, [ws]);
  // the service worker asks an open window to move when it can't navigate it directly (see public/sw.js)
  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      const d = e.data as { type?: string; url?: string } | null;
      if (d?.type === "arcatic:navigate" && typeof d.url === "string" && d.url.startsWith("/") && !d.url.startsWith("//")) router.push(d.url);
    };
    navigator.serviceWorker?.addEventListener("message", onMsg);
    return () => navigator.serviceWorker?.removeEventListener("message", onMsg);
  }, [router]);
  const current = TABS.find((t) => t.id === tab);
  return (
    <div className="flex min-h-dvh flex-col bg-[var(--bg)]">
      <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[color-mix(in_srgb,var(--bg)_88%,transparent)] pt-[env(safe-area-inset-top)] backdrop-blur-md">
        <div className="mx-auto flex h-14 w-full max-w-xl items-center gap-2 px-3">
          <Link href="/m" aria-label={`${w.data?.name ?? "Workspace"}: switch workspace`} className="flex min-h-11 min-w-0 flex-1 items-center gap-2.5 rounded-[10px] px-1">
            <MugguMark size={30} />
            {w.data ? <span className="truncate font-display text-[17px] font-medium">{w.data.name}</span> : <div aria-hidden className="skeleton h-4 w-28" />}
          </Link>
          <InstallButton className={buttonClass("soft", "sm")} />
          <NotificationsBell />
          <Link href={`/w/${ws}`} className="inline-flex h-10 items-center gap-1.5 rounded-[10px] px-2.5 text-[13px] font-medium text-[var(--accent-ink)] transition-colors duration-[var(--dur)] hover:bg-[var(--surface-2)]"><Monitor size={16} aria-hidden />Full app</Link>
        </div>
      </header>
      <main id="main" className="mx-auto w-full max-w-xl flex-1 px-4 pb-[calc(env(safe-area-inset-bottom)+104px)] pt-5">
        <div key={tab} className="rise mb-5">
          <h1 className="font-display text-[28px] font-medium leading-tight tracking-[-0.02em]">{current?.label}</h1>
          {current && <p className="mt-1 text-[15px] text-[var(--text-muted)]">{current.line}</p>}
        </div>
        {tab === "inbox" && <><ServiceUpdate ws={ws} /><Inbox ws={ws} /></>}
        {composing && <div hidden={tab !== "create"}><Create ws={ws} /></div>}
        {tab === "calendar" && <Agenda ws={ws} />}
        {tab === "media" && <Media ws={ws} />}
        {tab === "status" && <Status ws={ws} />}
      </main>
      {/* bottom tabs, thumb-reachable; Create sits raised in the middle */}
      <nav aria-label="Sections" className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border)] bg-[color-mix(in_srgb,var(--surface)_94%,transparent)] pb-[env(safe-area-inset-bottom)] backdrop-blur-md">
        <div className="mx-auto grid max-w-xl grid-cols-5 items-end px-1">
          {TABS.map((t) => {
            const Icon = t.icon, on = tab === t.id;
            if (t.id === "create") return (
              <div key={t.id} className="flex justify-center pb-1.5">
                <button type="button" aria-current={on ? "page" : undefined} onClick={() => router.replace(`/m/${ws}?tab=${t.id}`)}
                  className="flex flex-col items-center gap-1 text-[12px] font-medium text-[var(--text)]">
                  <span className={cn("-mt-5 grid h-14 w-14 place-items-center rounded-full bg-[var(--accent)] text-[var(--accent-fg)] shadow-[0_6px_18px_color-mix(in_srgb,var(--accent)_40%,transparent)] transition-transform duration-[var(--dur)] active:scale-95", on && "shadow-[0_0_0_3px_var(--surface),0_0_0_5px_var(--accent)]")}>
                    <Icon size={24} aria-hidden />
                  </span>
                  {t.label}
                </button>
              </div>
            );
            return (
              <button key={t.id} type="button" aria-current={on ? "page" : undefined} onClick={() => router.replace(`/m/${ws}?tab=${t.id}`)}
                className={cn("relative flex h-16 flex-col items-center justify-center gap-1 text-[12px] transition-colors duration-[var(--dur)]", on ? "font-medium text-[var(--text)]" : "text-[var(--text-muted)]")}>
                <Icon size={22} strokeWidth={on ? 2 : 1.7} aria-hidden className={on ? "text-[var(--accent)]" : undefined} />
                {t.label}
                {t.id === "inbox" && pending > 0 && <span className="tabular absolute left-1/2 top-1.5 ml-1.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-[var(--accent)] px-1 text-[12px] font-medium leading-none text-[var(--accent-fg)] shadow-[0_0_0_2px_var(--surface)]" aria-label={`${pending} waiting`}>{pending}</span>}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

export default function MobileHub() {
  return <Suspense><Hub /></Suspense>;
}
