"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ChevronRight, ExternalLink, Globe, PenLine, Quote, RefreshCw, Search } from "lucide-react";
import { Badge, Button, Card, CardHeader, Input, PageHeader, Skeleton, cn } from "@arcatic/ui";
import { api, ApiError } from "@/lib/api";
import { supabase } from "@/lib/supabase";
import { useApi } from "@/lib/use-api";
import { useAiPrice } from "@/lib/ai";
import { ProviderNotice } from "@/components/ProviderNotice";
import { JobProgress } from "@/components/plan/JobProgress";
import { Spot } from "@/components/art/Spots";

type Idea = { keyword: string; avgMonthlySearches: number | null; competition?: string | null; intent?: string };
type Cluster = { label: string; keywords: string[]; volume: number | null; intent?: string };
type KeywordSet = { id: string; name: string; seeds: string[]; source: string; status: string; ideas: Idea[]; clusters: Cluster[]; error: string | null; created_at: string };
type Competitor = {
  id: string; name: string; url: string; status: string; error: string | null; analyzed_at: string | null;
  analysis: { positioning: string; audiences: string[]; topics: Array<{ topic: string; pageUrls: string[] }>; offers: string[]; claims: Array<{ text: string; url: string }>; gaps: Array<{ topic: string; why: string }>; pages: Array<{ url: string; title: string }> } | null;
};
type Account = { id: string; provider: string; account_ref: string; display_name: string | null };
const statusTone = (s: string) => (s === "ready" ? "success" : s === "failed" ? "danger" : "neutral");
const fmt = (n: number | null) => (n == null ? "—" : n.toLocaleString("en-IN"));
const lbl = "flex flex-col gap-1.5 text-[13px] font-medium text-[var(--text)] [&_input]:font-normal [&_select]:font-normal [&_textarea]:font-normal";
const sub = "text-[13px] font-medium text-[var(--text-muted)]";
const link = "font-medium text-[var(--accent-ink)] hover:underline";

export default function SeoPage() {
  const { workspaceId, brandId } = useParams<{ workspaceId: string; brandId: string }>();
  const router = useRouter();
  const base = `/workspaces/${workspaceId}/brands/${brandId}`;
  const price = useAiPrice(workspaceId);
  const credits = (n: number) => price({ estimate: n, max: n }).estimate;
  const sets = useApi<{ data: KeywordSet[] }>(`${base}/seo/keyword-sets`);
  const comps = useApi<{ data: Competitor[] }>(`${base}/seo/competitors`);
  const accounts = useApi<{ data: Account[] }>(`/workspaces/${workspaceId}/ads/accounts`);   // 403 for roles without ads.read → planner option hidden
  const googleAccounts = (accounts.data?.data ?? []).filter((a) => a.provider === "google_ads");
  const [job, setJob] = useState<{ id: string; label: string; after?: (output: unknown) => void }>();
  const [msg, setMsg] = useState<{ err?: boolean; text: string }>();
  const [openSet, setOpenSet] = useState<string>();
  const [openComp, setOpenComp] = useState<string>();

  // research form
  const [kName, setKName] = useState("");
  const [seeds, setSeeds] = useState("");
  const [seedUrl, setSeedUrl] = useState("");
  const [geo, setGeo] = useState("India");
  const [planner, setPlanner] = useState("");
  // competitor form
  const [cName, setCName] = useState("");
  const [cUrl, setCUrl] = useState("");
  // article form
  const [keyword, setKeyword] = useState("");
  const [secondary, setSecondary] = useState("");
  const [compIds, setCompIds] = useState<string[]>([]);
  const [words, setWords] = useState(1200);
  const [setId, setSetId] = useState<string | null>(null);

  useEffect(() => {
    const ch = supabase().channel(`seo:${brandId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "keyword_sets", filter: `brand_id=eq.${brandId}` }, () => void sets.reload())
      .on("postgres_changes", { event: "*", schema: "public", table: "competitors", filter: `brand_id=eq.${brandId}` }, () => void comps.reload())
      .subscribe();
    return () => void supabase().removeChannel(ch);
  }, [brandId]);  // eslint-disable-line react-hooks/exhaustive-deps

  const fail = (e: unknown) => setMsg({ err: true, text: e instanceof ApiError && e.code === "insufficient_credits" ? "Not enough credits." : (e as Error).message });

  async function research(e: React.FormEvent) {
    e.preventDefault(); setMsg(undefined);
    try {
      const r = await api<{ id: string; job: { id: string } }>(`${base}/seo/keyword-sets`, { method: "POST", idempotencyKey: crypto.randomUUID(), body: JSON.stringify({
        name: kName || seeds.split(",")[0]?.trim() || "Keyword research", seeds: seeds.split(",").map((s) => s.trim()).filter(Boolean), seedUrl: seedUrl || null, geo, connectionId: planner || null,
        ...(planner && geo.toLowerCase() === "india" && { locationIds: ["2356"] }),
      }) });
      setJob({ id: r.job.id, label: "Keyword research" }); setOpenSet(r.id); setKName(""); setSeeds(""); setSeedUrl("");
    } catch (err) { fail(err); }
  }
  async function addCompetitor(e: React.FormEvent) {
    e.preventDefault(); setMsg(undefined);
    try {
      const c = await api<{ id: string }>(`${base}/seo/competitors`, { method: "POST", body: JSON.stringify({ name: cName, url: cUrl }) });
      setCName(""); setCUrl(""); await comps.reload(); void analyze(c.id);
    } catch (err) { fail(err); }
  }
  async function analyze(id: string) {
    setMsg(undefined);
    try {
      const r = await api<{ job: { id: string } }>(`${base}/seo/competitors/${id}/analyze`, { method: "POST", idempotencyKey: crypto.randomUUID(), body: "{}" });
      setJob({ id: r.job.id, label: "Analysing competitor" }); setOpenComp(id);
    } catch (err) { fail(err); }
  }
  async function write(e: React.FormEvent) {
    e.preventDefault(); setMsg(undefined);
    try {
      const r = await api<{ job: { id: string } }>(`${base}/seo/articles`, { method: "POST", idempotencyKey: crypto.randomUUID(), body: JSON.stringify({
        keyword, secondary: secondary.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 10), competitorIds: compIds, words, keywordSetId: setId,
      }) });
      setJob({ id: r.job.id, label: "Researching and writing", after: (out) => { const id = (out as { contentItemId?: string } | null)?.contentItemId; if (id) router.push(`/w/${workspaceId}/b/${brandId}/content/${id}`); } });
    } catch (err) { fail(err); }
  }
  const pickKeyword = (k: string, rest: string[], fromSet: string) => { setKeyword(k); setSecondary(rest.filter((x) => x !== k).slice(0, 5).join(", ")); setSetId(fromSet); document.getElementById("write")?.scrollIntoView({ behavior: "smooth" }); };

  const set = sets.data?.data.find((s) => s.id === openSet);
  const comp = comps.data?.data.find((c) => c.id === openComp);
  const readyComps = (comps.data?.data ?? []).filter((c) => c.status === "ready");

  return (
    <div>
      <PageHeader eyebrow="Insights" title="SEO & answer engines" art={<Spot name="magnifier" />}
        description="Find what people search for, see what competitors cover, then write articles that answer the question directly, back their claims with your sources and link to your own pages." />

      <div className="flex flex-col gap-5">
        <ProviderNotice workspaceId={workspaceId} need="ai" what="Keyword research, competitor analysis and article drafting" />
        {msg && <p className={cn("rounded-[12px] px-3.5 py-2.5 text-sm", msg.err ? "bg-[color-mix(in_srgb,var(--danger)_10%,var(--surface))] text-[var(--danger)]" : "bg-[color-mix(in_srgb,var(--success)_10%,var(--surface))] text-[var(--success)]")} role="status">{msg.text}</p>}
        {job && <JobProgress workspaceId={workspaceId} jobId={job.id} label={job.label} onDone={(j) => { const after = job.after; setJob(undefined); void sets.reload(); void comps.reload(); if (j.status === "succeeded") after?.(j.output); else setMsg({ err: true, text: j.error?.message ?? "It didn't finish." }); }} />}

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <Card className="lg:col-span-7">
            <CardHeader title="Keyword research" description="Search volumes come only from Google Keyword Planner (when a Google Ads account is connected); AI suggestions have no numbers." />
            <form className="flex flex-col gap-3 text-sm" onSubmit={research}>
              <label className={lbl}>Seed keywords
                <Input placeholder="Comma separated, e.g. tiffin service, office lunch" value={seeds} onChange={(e) => setSeeds(e.target.value)} aria-label="Seed keywords" />
              </label>
              <label className={lbl}>Or a page to get ideas from
                <Input type="url" placeholder="https://… (optional)" value={seedUrl} onChange={(e) => setSeedUrl(e.target.value)} aria-label="Seed URL" />
              </label>
              <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,8rem)_minmax(0,1.3fr)]">
                <label className={lbl}>Name<Input placeholder="Optional" value={kName} onChange={(e) => setKName(e.target.value)} aria-label="Name" /></label>
                <label className={lbl}>Country<Input value={geo} onChange={(e) => setGeo(e.target.value)} aria-label="Country or region" /></label>
                <label className={lbl}>Source
                  <select className="field h-10" value={planner} onChange={(e) => setPlanner(e.target.value)} aria-label="Source">
                    <option value="">AI suggestions (no volumes)</option>
                    {googleAccounts.map((a) => <option key={a.id} value={a.id}>Keyword Planner · {a.display_name ?? a.account_ref}</option>)}
                  </select>
                </label>
              </div>
              <div className="flex items-center gap-3"><Button type="submit" disabled={!!job || (!seeds.trim() && !seedUrl)}><Search size={16} aria-hidden />Find keywords</Button><span className="tabular text-[13px] text-[var(--text-subtle)]">{credits(2)} credits</span></div>
            </form>
            {sets.loading && !sets.data ? <div className="mt-5 space-y-2"><Skeleton className="h-10" /><Skeleton className="h-10" /></div> : (sets.data?.data.length ?? 0) > 0 && (
              <div className="mt-5 border-t border-[var(--border)] pt-4">
                <p className={cn(sub, "mb-2")}>Earlier research</p>
                <ul className="flex flex-col gap-1 text-sm">
                  {sets.data!.data.map((s) => (
                    <li key={s.id}><button type="button" aria-expanded={openSet === s.id} className={cn("flex min-h-10 w-full items-center gap-2 rounded-[10px] px-3 py-1.5 text-left transition-colors duration-[var(--dur)]", openSet === s.id ? "bg-[var(--accent-soft)]" : "hover:bg-[var(--surface-2)]")} onClick={() => setOpenSet(openSet === s.id ? undefined : s.id)}>
                      <span className="min-w-0 flex-1 truncate font-medium">{s.name}</span><Badge>{s.source === "google_ads_keyword_planner" ? "Keyword Planner" : "AI"}</Badge><Badge tone={statusTone(s.status)}>{s.status}</Badge>
                      <ChevronRight size={15} aria-hidden className={cn("shrink-0 text-[var(--text-subtle)] transition-transform duration-[var(--dur)]", openSet === s.id && "rotate-90")} />
                    </button></li>
                  ))}
                </ul>
              </div>
            )}
          </Card>

          <Card className="lg:col-span-5">
            <CardHeader title="Competitors" description={`Reads up to 6 public pages (home, pricing, products, blog…). ${credits(3)} credits per analysis. Their claims are quoted word for word with the page they came from.`} />
            <form className="flex flex-col gap-3 text-sm" onSubmit={addCompetitor}>
              <div className="grid gap-3 sm:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:grid-cols-1 xl:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
                <label className={lbl}>Name<Input required placeholder="Name" value={cName} onChange={(e) => setCName(e.target.value)} aria-label="Competitor name" /></label>
                <label className={lbl}>Website<Input required type="url" placeholder="https://competitor.example" value={cUrl} onChange={(e) => setCUrl(e.target.value)} aria-label="Competitor website" /></label>
              </div>
              <div><Button type="submit" variant="secondary" disabled={!!job}>Add & analyse</Button></div>
            </form>
            {comps.loading && !comps.data ? <div className="mt-5 space-y-2"><Skeleton className="h-10" /><Skeleton className="h-10" /></div> : (comps.data?.data.length ?? 0) === 0 ? (
              <p className="mt-5 rounded-[12px] bg-[var(--bg)] px-4 py-4 text-[13px] leading-relaxed text-[var(--text-muted)]">No competitors yet. Add one to see what they cover and where you could stand out.</p>
            ) : (
              <ul className="mt-5 flex flex-col gap-1 border-t border-[var(--border)] pt-4 text-sm">
                {comps.data!.data.map((c) => (
                  <li key={c.id} className="flex items-center gap-1.5">
                    <button type="button" aria-expanded={openComp === c.id} className={cn("flex min-h-10 min-w-0 flex-1 items-center gap-2.5 rounded-[10px] px-3 py-1.5 text-left transition-colors duration-[var(--dur)]", openComp === c.id ? "bg-[var(--accent-soft)]" : "hover:bg-[var(--surface-2)]")} onClick={() => setOpenComp(openComp === c.id ? undefined : c.id)}>
                      <Globe size={15} aria-hidden className="shrink-0 text-[var(--text-subtle)]" />
                      <span className="min-w-0 flex-1"><span className="block truncate font-medium">{c.name}</span><span className="block truncate text-xs text-[var(--text-subtle)]">{c.url.replace(/^https?:\/\//, "")}</span></span>
                      <Badge tone={statusTone(c.status)}>{c.status}</Badge>
                    </button>
                    {c.status !== "analyzing" && <Button variant="ghost" size="sm" disabled={!!job} onClick={() => void analyze(c.id)}>{c.status === "ready" ? <><RefreshCw size={13} aria-hidden />Refresh</> : "Analyse"}</Button>}
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {set && (
            <Card className="pop lg:col-span-12">
              <CardHeader title={set.name} description={`${set.ideas.length} keywords in ${set.clusters.length} topics`} />
              {set.error && <p className="mb-3 rounded-[10px] bg-[color-mix(in_srgb,var(--danger)_10%,var(--surface))] px-3 py-2 text-sm text-[var(--danger)]">{set.error}</p>}
              {set.source !== "google_ads_keyword_planner" && <p className="mb-3 text-[13px] text-[var(--text-muted)]">AI suggestions: plausible queries, not measured demand. Connect Google Ads to see real monthly searches.</p>}
              <div className="-mx-5 overflow-x-auto px-5 sm:-mx-6 sm:px-6">
                <table className="w-full min-w-[640px] text-sm">
                  <thead><tr className="text-left text-[13px] text-[var(--text-subtle)]"><th className="pb-2 font-normal">Topic</th><th className="pb-2 font-normal">Intent</th><th className="pb-2 text-right font-normal">Monthly searches</th><th className="pb-2 pl-4 font-normal">Keywords</th><th className="pb-2"><span className="sr-only">Action</span></th></tr></thead>
                  <tbody className="border-t border-[var(--border)]">
                    {set.clusters.slice(0, 40).map((c) => (
                      <tr key={c.label} className="border-b border-[var(--border)] align-top transition-colors duration-[var(--dur)] last:border-b-0 hover:bg-[var(--bg)]">
                        <td className="py-2.5 pr-3 font-medium">{c.label}</td><td className="py-2.5"><Badge>{c.intent ?? "—"}</Badge></td><td className="tabular py-2.5 text-right">{fmt(c.volume)}</td>
                        <td className="py-2.5 pl-4 text-[13px] leading-relaxed text-[var(--text-muted)]">{c.keywords.slice(0, 6).join(" · ")}{c.keywords.length > 6 ? ` +${c.keywords.length - 6}` : ""}</td>
                        <td className="py-1.5 pl-2 text-right"><Button variant="soft" size="sm" onClick={() => pickKeyword(c.label, c.keywords, set.id)}><PenLine size={13} aria-hidden />Write</Button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {comp?.analysis && (
            <Card className="pop lg:col-span-12">
              <CardHeader title={comp.name} description={`Read ${comp.analysis.pages.length} page(s)${comp.analyzed_at ? ` · ${new Date(comp.analyzed_at).toLocaleString()}` : ""}.`} />
              <p className="max-w-3xl text-[15px] leading-relaxed">{comp.analysis.positioning}</p>
              <div className="mt-5 grid gap-5 text-sm md:grid-cols-2">
                <div className="rounded-[12px] bg-[var(--bg)] p-4"><h3 className={sub}>Topics they cover</h3><ul className="mt-2 flex flex-col gap-1.5">{comp.analysis.topics.map((t) => <li key={t.topic} className="flex gap-2"><span aria-hidden className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--text-subtle)]" />{t.topic}</li>)}</ul></div>
                <div className="rounded-[12px] bg-[var(--accent-soft)] p-4"><h3 className="text-[13px] font-medium text-[var(--accent-ink)]">Gaps you could own</h3><ul className="mt-2 flex flex-col gap-2">{comp.analysis.gaps.map((g) => <li key={g.topic}><button type="button" className={cn(link, "text-left")} onClick={() => { setKeyword(g.topic.toLowerCase()); setCompIds([comp.id]); document.getElementById("write")?.scrollIntoView({ behavior: "smooth" }); }}>{g.topic}</button> <span className="text-[var(--text-muted)]">— {g.why}</span></li>)}</ul></div>
                {comp.analysis.offers.length > 0 && <div className="rounded-[12px] bg-[var(--bg)] p-4"><h3 className={sub}>Offers</h3><ul className="mt-2 flex flex-col gap-1.5">{comp.analysis.offers.map((o) => <li key={o} className="flex gap-2"><span aria-hidden className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--text-subtle)]" />{o}</li>)}</ul></div>}
                {comp.analysis.claims.length > 0 && <div className="rounded-[12px] bg-[var(--bg)] p-4"><h3 className={sub}>Their claims (verbatim)</h3><ul className="mt-2 flex flex-col gap-2">{comp.analysis.claims.map((c) => <li key={c.text} className="flex gap-2"><Quote size={13} aria-hidden className="mt-1 shrink-0 text-[var(--text-subtle)]" /><span>“{c.text}” <a className={cn(link, "inline-flex items-center gap-0.5 text-xs")} href={c.url} target="_blank" rel="noreferrer">page<ExternalLink size={11} aria-hidden /></a></span></li>)}</ul></div>}
              </div>
            </Card>
          )}

          <Card id="write" className="scroll-mt-6 lg:col-span-12">
            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,18rem)]">
              <div>
                <CardHeader title="Write a research-backed article" description="Pick a topic above, or type the keyword you want to rank and be quoted for." />
                <form className="flex flex-col gap-3 text-sm" onSubmit={write}>
                  <label className={lbl}>Target keyword<Input required minLength={2} placeholder="e.g. tiffin service in pune" value={keyword} onChange={(e) => { setKeyword(e.target.value); setSetId(null); }} aria-label="Target keyword" /></label>
                  <label className={lbl}>Secondary keywords<Input placeholder="Comma separated" value={secondary} onChange={(e) => setSecondary(e.target.value)} aria-label="Secondary keywords" /></label>
                  {readyComps.length > 0 && (
                    <fieldset className="flex flex-wrap gap-2"><legend className="mb-1.5 text-[13px] font-medium">Beat these competitors (uses their analysis)</legend>
                      {readyComps.map((c) => (
                        <label key={c.id} className={cn("inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-[10px] px-3 text-[13px] transition-colors duration-[var(--dur)]", compIds.includes(c.id) ? "bg-[var(--accent-soft)] text-[var(--accent-ink)]" : "bg-[var(--surface-2)] text-[var(--text-muted)] hover:text-[var(--text)]")}>
                          <input type="checkbox" checked={compIds.includes(c.id)} onChange={(e) => setCompIds(e.target.checked ? [...compIds, c.id].slice(0, 5) : compIds.filter((x) => x !== c.id))} />{c.name}
                        </label>
                      ))}
                    </fieldset>
                  )}
                  <label className="flex items-center gap-2 text-[13px] font-medium [&_input]:font-normal">Length <Input className="w-24" type="number" min={300} max={3000} step={100} value={words} onChange={(e) => setWords(Number(e.target.value))} aria-label="Words" /> <span className="font-normal text-[var(--text-muted)]">words</span></label>
                  <div className="flex flex-wrap items-center gap-3"><Button type="submit" disabled={!!job || keyword.trim().length < 2}><PenLine size={16} aria-hidden />Research & write</Button></div>
                </form>
              </div>
              <aside className="flex flex-col gap-3 rounded-[14px] bg-[var(--bg)] p-4 text-[13px] leading-relaxed text-[var(--text-muted)]">
                <p className="font-medium text-[var(--text)]">What happens</p>
                <p>Builds a brief from your knowledge and competitor gaps, writes an answer-first article with question headings and an FAQ, then scores it. About {credits(11)} credits.</p>
                <p>Already have a draft? Open it in <Link className={link} href={`/w/${workspaceId}/b/${brandId}/content`}>Content</Link> and use the SEO panel.</p>
              </aside>
            </div>
          </Card>

        </div>
      </div>
    </div>
  );
}
