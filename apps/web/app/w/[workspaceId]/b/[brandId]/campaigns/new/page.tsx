"use client";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Info, RotateCcw, TriangleAlert, X } from "lucide-react";
import { CHANNELS, CONTENT_TYPES, MAX_WIZARD_TOPICS, addDays, campaignSlots, defaultTopicTitle, nextMonday, type AnyFact, type CampaignDefaults, type StrategyPlan } from "@arcatic/core";
import { Button, Card, Input, PageHeader, Skeleton, Textarea, buttonClass, cn } from "@arcatic/ui";
import { api, ApiError } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import { channelDot, channelLabel } from "@/lib/channels";

const STEPS = ["Basics", "Message", "Channels", "Calendar"] as const;
const STEP_INTRO = [
  "Name the campaign and set when it runs.",
  "Who it speaks to and what it should say.",
  "Where it posts, how often, and in which formats.",
  "Every posting day, ready to name. Remove any you don't want.",
];
const SOCIAL = CHANNELS.filter((c) => c !== "website");
const chip = (on: boolean) => cn("inline-flex h-9 items-center gap-2 rounded-full px-3.5 text-sm font-medium transition-[background-color,color,box-shadow] duration-[var(--dur)]",
  on ? "bg-[var(--surface)] text-[var(--text)] shadow-[var(--panel-sm)]" : "bg-[var(--surface)] text-[var(--text-muted)] shadow-[inset_0_0_0_1px_var(--border-strong)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]");
const day = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });

type Kit = { kit: { audiences?: AnyFact[]; offers?: AnyFact[] } };
const names = (list: AnyFact[] | undefined) => (list ?? []).filter((f) => f.status === "approved").map((f) => (f.value as { name: string }).name);

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return <label className="flex min-w-0 flex-col gap-1.5"><span className="text-[13px] font-medium text-[var(--text)]">{label}</span>{children}{hint && <span className="text-[13px] text-[var(--text-subtle)]">{hint}</span>}</label>;
}

/** Strategy brief (or nothing) → one campaign with its posting dates. Nothing here uses AI. */
export default function NewCampaign() {
  const { workspaceId, brandId } = useParams<{ workspaceId: string; brandId: string }>();
  const search = useSearchParams();
  const router = useRouter();
  const base = `/workspaces/${workspaceId}/brands/${brandId}`;
  const here = `/w/${workspaceId}/b/${brandId}`;
  const strategyId = search.get("strategy");
  const planKey = search.get("key");
  const strategy = useApi<{ title: string; plan: StrategyPlan | null }>(strategyId && planKey ? `${base}/strategies/${strategyId}` : null);
  const kit = useApi<Kit>(`${base}/kit`);
  const saved = useApi<{ defaults: CampaignDefaults | null }>(`${base}/campaign-defaults`);
  const defaults = saved.data?.defaults ?? null;
  const brief = strategy.data?.plan?.campaigns.find((c) => c.key === planKey);

  const today = new Date().toISOString().slice(0, 10);
  const monday = nextMonday(addDays(today, 1));
  const [step, setStep] = useState(0);
  const [f, setF] = useState({ name: "", goal: "", startsOn: monday, endsOn: addDays(monday, 27), audience: "", keyMessage: "", offer: "", cta: "", theme: "" });
  const [rhythm, setRhythm] = useState<Record<string, string>>({});
  const [types, setTypes] = useState<string[]>(["social_post"]);
  const [titles, setTitles] = useState<Record<string, string>>({});
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF((x) => ({ ...x, [k]: e.target.value }));

  // prefill once from the strategy's brief; what the person types afterwards is never overwritten
  const filled = useRef(false);
  useEffect(() => {
    if (!brief || filled.current) return;
    filled.current = true;
    setF({ name: brief.name, goal: brief.goal, startsOn: brief.startsOn, endsOn: brief.endsOn, audience: brief.audience, keyMessage: brief.keyMessage, offer: brief.offer, cta: brief.cta, theme: brief.theme });
    const mix = new Map(strategy.data!.plan!.channelMix.map((m) => [m.channel as string, m.postsPerWeek]));
    setRhythm(Object.fromEntries(brief.channels.map((c) => [c, String(Math.max(1, mix.get(c) ?? 1))])));
    if (brief.contentTypes.length) setTypes(brief.contentTypes);
  }, [brief, strategy.data]);

  // the brand's own starting values; a strategy brief says its own channels and dates
  const started = useRef(false);
  useEffect(() => {
    if (!defaults || started.current || strategyId) return;
    started.current = true;
    setF((x) => ({ ...x, endsOn: addDays(x.startsOn, defaults.weeks * 7 - 1) }));
    setRhythm(Object.fromEntries(defaults.channels.map((c) => [c, String(defaults.frequency[c]?.perWeek ?? 1)])));
    setTypes(defaults.contentTypes);
  }, [defaults, strategyId]);
  async function forget() {
    try {
      await api(`${base}/campaign-defaults`, { method: "DELETE" });
      await saved.reload();
      setF((x) => ({ ...x, endsOn: addDays(x.startsOn, 27) }));
      setRhythm({});
      setTypes(["social_post"]);
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  const channels = Object.keys(rhythm);
  const perWeek = (c: string) => Math.min(14, Math.max(0, Math.floor(Number(rhythm[c]) || 0)));
  const datesOk = Boolean(f.startsOn && f.endsOn && f.endsOn >= f.startsOn);
  const slots = useMemo(
    () => (datesOk ? campaignSlots({ startsOn: f.startsOn, endsOn: f.endsOn, rhythm: Object.keys(rhythm).map((channel) => ({ channel, perWeek: perWeek(channel) })).filter((r) => r.perWeek > 0), contentTypes: types }) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [datesOk, f.startsOn, f.endsOn, rhythm, types],
  );
  const kept = slots.filter((s) => !removed.has(s.slotKey));

  const blocked = [
    !f.name.trim() ? "Give the campaign a name." : !datesOk ? "The end date must be on or after the start date." : "",
    "",
    !channels.length ? "Choose at least one channel." : channels.some((c) => perWeek(c) < 1) ? "Each channel needs 1 to 14 posts a week." : !types.length ? "Choose at least one format." : "",
    "",
  ];

  async function create() {
    setBusy(true);
    setErr("");
    try {
      const r = await api<{ id: string }>(`${base}/campaigns/from-wizard`, {
        method: "POST",
        body: JSON.stringify({
          campaign: {
            name: f.name.trim(), goal: f.goal.trim() || undefined, startsOn: f.startsOn, endsOn: f.endsOn, channels, contentTypes: types,
            frequency: Object.fromEntries(channels.map((c) => [c, { perWeek: perWeek(c) }])),
            brief: { theme: f.theme, keyMessage: f.keyMessage, offer: f.offer, cta: f.cta, audience: f.audience, kpis: brief?.kpis ?? [] },
            pillar: brief?.pillar || undefined,
            ...(defaults && { reviewWindowHours: defaults.reviewWindowHours, generationSchedule: defaults.generationSchedule }),
          },
          ...(brief && { strategyId, planKey }),
          topics: kept.map((s) => ({ title: titles[s.slotKey]?.trim() || defaultTopicTitle(s), channel: s.channel, contentType: s.contentType, plannedFor: s.date, slotKey: s.slotKey })),
        }),
      });
      router.push(`${here}/campaigns/${r.id}`);
    } catch (e) {
      setErr(e instanceof ApiError && Array.isArray(e.details) ? `${e.message} ${(e.details as Array<{ message: string }>).map((d) => d.message).join(" ")}` : (e as Error).message);
      setBusy(false);
    }
  }

  const waiting = (Boolean(strategyId && planKey) && !strategy.data && !strategy.error) || (!saved.data && !saved.error);
  if (waiting) {
    return (
      <div className="mx-auto w-full max-w-5xl">
        <PageHeader title="New campaign" description="Four short steps. No AI or credits needed." />
        <div className="grid gap-5 lg:grid-cols-12" aria-busy="true">
          <div className="flex flex-col gap-4 lg:col-span-8"><Skeleton className="h-12 rounded-[12px]" /><Skeleton className="h-80 rounded-[16px]" /></div>
          <Skeleton className="h-56 rounded-[16px] lg:col-span-4" />
        </div>
      </div>
    );
  }

  const weeks = datesOk ? Math.max(1, Math.round((Date.parse(f.endsOn) - Date.parse(f.startsOn)) / 86_400_000 / 7)) : null;

  return (
    <div className="mx-auto w-full max-w-5xl">
      <PageHeader title="New campaign" description={brief ? `Filled in from “${strategy.data!.title}”. Change anything.` : "Four short steps. No AI or credits needed."} />
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-8">
          {defaults && (
            <p className="flex items-start gap-2.5 rounded-[12px] bg-[var(--surface-2)] px-3.5 py-2.5 text-sm text-[var(--text-muted)]">
              <Info size={16} aria-hidden className="mt-0.5 shrink-0 text-[var(--text-subtle)]" />
              <span>
                {strategyId ? "Review window and drafting settings come" : "Channels, formats, length, review window and drafting settings start"} from this brand&apos;s defaults.{" "}
                <button type="button" className="-my-2.5 min-h-10 font-medium text-[var(--text)] underline decoration-[var(--border-strong)] underline-offset-2 hover:decoration-[var(--ink)]" onClick={forget}>Forget these defaults</button>
              </span>
            </p>
          )}
          {strategyId && !brief && <p className="flex items-start gap-2.5 rounded-[12px] bg-[color-mix(in_srgb,var(--warning)_12%,transparent)] px-3.5 py-2.5 text-sm text-[var(--warning)]"><TriangleAlert size={16} aria-hidden className="mt-0.5 shrink-0" />That strategy brief couldn&apos;t be found, so this starts blank.</p>}

          {/* the steps: done ones carry a tick and can be revisited, later ones wait */}
          <ol className="grid grid-cols-4 gap-2" aria-label="Steps">
            {STEPS.map((s, i) => {
              const done = i < step, cur = i === step;
              return (
                <li key={s} className="min-w-0">
                  <button type="button" disabled={i > step} onClick={() => setStep(i)} aria-current={cur ? "step" : undefined}
                    className="group flex w-full flex-col items-start gap-2 rounded-[10px] text-left disabled:cursor-default">
                    <span aria-hidden className={cn("h-1 w-full rounded-full transition-colors duration-300", cur ? "bg-[var(--accent)]" : done ? "bg-[var(--ink)]" : "bg-[var(--surface-3)]")} />
                    <span className="flex min-w-0 items-center gap-2">
                      <span aria-hidden className={cn("tabular grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-medium transition-colors duration-300",
                        done ? "bg-[var(--ink)] text-[var(--bg)]" : cur ? "bg-[var(--accent)] text-[var(--accent-fg)] shadow-[inset_0_0_0_1.5px_var(--ink)]" : "bg-[var(--surface-2)] text-[var(--text-subtle)]")}>
                        {done ? <Check size={13} strokeWidth={2.5} /> : i + 1}
                      </span>
                      <span className={cn("truncate text-[13px]", cur ? "font-medium text-[var(--text)]" : done ? "text-[var(--text-muted)] group-hover:text-[var(--text)]" : "text-[var(--text-subtle)]")}>
                        <span className="sr-only">{i + 1}. </span>{s}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>

          <Card panel className="flex flex-col gap-5">
            <div key={step} className="pop">
              <p className="text-[13px] text-[var(--text-subtle)]">Step {step + 1} of {STEPS.length}</p>
              <h2 className="font-display mt-0.5 text-[22px] font-semibold leading-tight">{STEPS[step]}</h2>
              <p className="mt-1 text-[15px] text-[var(--text-muted)]">{STEP_INTRO[step]}</p>
            </div>

            {step === 0 && (
              <div className="flex flex-col gap-4">
                <Field label="Campaign name"><Input value={f.name} onChange={set("name")} maxLength={160} placeholder="e.g. Sankranti gift boxes" /></Field>
                <Field label="Goal (optional)"><Input value={f.goal} onChange={set("goal")} maxLength={300} placeholder="What should change by the end?" /></Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Starts"><Input type="date" value={f.startsOn} onChange={set("startsOn")} /></Field>
                  <Field label="Ends"><Input type="date" value={f.endsOn} min={f.startsOn} onChange={set("endsOn")} /></Field>
                </div>
              </div>
            )}
            {step === 1 && (
              <div className="flex flex-col gap-4">
                <Field label="Who it is for" hint={names(kit.data?.kit.audiences).length ? "Suggestions come from your Brand Kit." : undefined}>
                  <Input list="audiences" value={f.audience} onChange={set("audience")} maxLength={300} />
                  <datalist id="audiences">{names(kit.data?.kit.audiences).map((n) => <option key={n} value={n} />)}</datalist>
                </Field>
                <Field label="Key message"><Textarea value={f.keyMessage} onChange={set("keyMessage")} maxLength={2000} /></Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Offer (optional)">
                    <Input list="offers" value={f.offer} onChange={set("offer")} maxLength={300} />
                    <datalist id="offers">{names(kit.data?.kit.offers).map((n) => <option key={n} value={n} />)}</datalist>
                  </Field>
                  <Field label="Call to action (optional)"><Input value={f.cta} onChange={set("cta")} maxLength={300} placeholder="e.g. Order by Friday" /></Field>
                </div>
              </div>
            )}
            {step === 2 && (
              <div className="flex flex-col gap-5">
                <div className="flex flex-col gap-2"><span className="text-[13px] font-medium">Channels</span>
                  <div className="flex flex-wrap gap-2">
                    {SOCIAL.map((c) => (
                      <button type="button" key={c} aria-pressed={c in rhythm} className={chip(c in rhythm)}
                        onClick={() => setRhythm((x) => { const n = { ...x }; if (c in n) delete n[c]; else n[c] = "2"; return n; })}>
                        <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: channelDot(c) }} />{channelLabel(c)}
                      </button>
                    ))}
                  </div>
                </div>
                {channels.length > 0 && (
                  <ul className="flex flex-col divide-y divide-[var(--border)] rounded-[12px] bg-[var(--bg)] px-3.5">
                    {channels.map((c) => (
                      <li key={c}>
                        <label className="flex items-center justify-between gap-3 py-2.5 text-sm">
                          <span className="inline-flex items-center gap-2"><span aria-hidden className="h-2 w-2 rounded-full" style={{ background: channelDot(c) }} />{channelLabel(c)}: posts a week</span>
                          <Input type="number" inputMode="numeric" min={1} max={14} className="tabular w-24" value={rhythm[c]} onChange={(e) => setRhythm((x) => ({ ...x, [c]: e.target.value }))} />
                        </label>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="flex flex-col gap-2"><span className="text-[13px] font-medium">Formats</span>
                  <div className="flex flex-wrap gap-2">
                    {CONTENT_TYPES.map((t) => (
                      <button type="button" key={t} aria-pressed={types.includes(t)} className={chip(types.includes(t))}
                        onClick={() => setTypes((x) => (x.includes(t) ? x.filter((y) => y !== t) : [...x, t]))}>{types.includes(t) && <Check size={14} aria-hidden />}{t.replace("_", " ")}</button>
                    ))}
                  </div>
                  <span className="text-[13px] text-[var(--text-subtle)]">Channels rotate through the formats they can carry; email and blog use their own.</span>
                </div>
              </div>
            )}
            {step === 3 && (
              <div className="flex flex-col gap-4">
                <p className="text-sm">
                  <span className="font-medium">{kept.length} post{kept.length === 1 ? "" : "s"}</span> from {day(f.startsOn)} to {day(f.endsOn)}.
                  <span className="text-[var(--text-muted)]"> Name the ones you know; the rest stay as ideas. Nothing is written or published.</span>
                </p>
                {slots.length >= MAX_WIZARD_TOPICS && <p className="rounded-[10px] bg-[color-mix(in_srgb,var(--warning)_12%,transparent)] px-3 py-2 text-sm text-[var(--warning)]">Only the first {MAX_WIZARD_TOPICS} posting slots are included.</p>}
                {slots.length === 0 && <p className="rounded-[10px] bg-[color-mix(in_srgb,var(--warning)_12%,transparent)] px-3 py-2 text-sm text-[var(--warning)]">No posting days fall between those dates. Make the campaign longer or post more often.</p>}
                <ul className="flex flex-col divide-y divide-[var(--border)] border-y border-[var(--border)]">
                  {kept.map((s) => (
                    <li key={s.slotKey} className="flex flex-col gap-2 py-3">
                      <div className="flex items-center justify-between gap-2 text-[13px] text-[var(--text-muted)]">
                        <span className="inline-flex min-w-0 items-center gap-2">
                          <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: channelDot(s.channel) }} />
                          <span className="truncate"><span className="tabular font-medium text-[var(--text)]">{day(s.date)}</span> · {channelLabel(s.channel)} · {s.contentType.replace("_", " ")}</span>
                        </span>
                        <Button type="button" variant="ghost" size="sm" onClick={() => setRemoved((x) => new Set(x).add(s.slotKey))} aria-label={`Remove ${s.channel} post on ${day(s.date)}`}><X size={14} aria-hidden />Remove</Button>
                      </div>
                      <Input value={titles[s.slotKey] ?? ""} maxLength={300} placeholder={defaultTopicTitle(s)} aria-label={`Topic for ${s.channel} on ${day(s.date)}`} onChange={(e) => setTitles((x) => ({ ...x, [s.slotKey]: e.target.value }))} />
                    </li>
                  ))}
                </ul>
                {removed.size > 0 && <button type="button" className="inline-flex min-h-10 items-center gap-1.5 self-start text-sm font-medium text-[var(--text)] hover:underline" onClick={() => setRemoved(new Set())}><RotateCcw size={14} aria-hidden />Bring back removed posts</button>}
              </div>
            )}
            {err && <p role="alert" className="rounded-[10px] bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] px-3 py-2 text-sm text-[var(--danger)]">{err}</p>}
            {blocked[step] && <p className="text-sm text-[var(--text-muted)]" role="status">{blocked[step]}</p>}
            <div className="flex items-center justify-between gap-2 border-t border-[var(--border)] pt-4">
              {step === 0 ? <Link href={`${here}/campaigns`} className={buttonClass("ghost")}>Cancel</Link> : <Button type="button" variant="ghost" onClick={() => setStep(step - 1)}><ArrowLeft size={16} aria-hidden />Back</Button>}
              {step < STEPS.length - 1
                ? <Button type="button" disabled={Boolean(blocked[step])} onClick={() => setStep(step + 1)}>Next<ArrowRight size={16} aria-hidden /></Button>
                : <Button type="button" disabled={busy} onClick={create}>{busy ? "Creating…" : "Create campaign"}</Button>}
            </div>
          </Card>
        </div>

        {/* a running summary, so each step shows where the campaign is heading */}
        <aside className="lg:col-span-4">
          <Card className="flex flex-col gap-4 lg:sticky lg:top-6">
            <h2 className="font-display text-[17px] font-semibold leading-tight">So far</h2>
            <dl className="flex flex-col gap-3 text-sm">
              <div><dt className="text-[13px] text-[var(--text-subtle)]">Name</dt><dd className={cn("break-words", !f.name.trim() && "text-[var(--text-subtle)]")}>{f.name.trim() || "Not named yet"}</dd></div>
              <div><dt className="text-[13px] text-[var(--text-subtle)]">Runs</dt><dd className="tabular">{datesOk ? <>{day(f.startsOn)} – {day(f.endsOn)} <span className="text-[var(--text-muted)]">· about {weeks} week{weeks === 1 ? "" : "s"}</span></> : <span className="text-[var(--text-subtle)]">Check the dates</span>}</dd></div>
              <div><dt className="text-[13px] text-[var(--text-subtle)]">Channels</dt>
                <dd>{channels.length ? (
                  <ul className="mt-1 flex flex-col gap-1">{channels.map((c) => <li key={c} className="flex items-center gap-2"><span aria-hidden className="h-2 w-2 rounded-full" style={{ background: channelDot(c) }} />{channelLabel(c)}<span className="tabular ml-auto text-[13px] text-[var(--text-muted)]">{perWeek(c)}/wk</span></li>)}</ul>
                ) : <span className="text-[var(--text-subtle)]">None chosen</span>}</dd>
              </div>
              <div><dt className="text-[13px] text-[var(--text-subtle)]">Formats</dt><dd className={cn(!types.length && "text-[var(--text-subtle)]")}>{types.length ? types.map((t) => t.replace("_", " ")).join(", ") : "None chosen"}</dd></div>
            </dl>
            <div className="flex items-baseline gap-2 border-t border-[var(--border)] pt-3">
              <span className="tabular font-display text-[30px] font-semibold leading-none text-[var(--accent-ink)]">{kept.length}</span>
              <span className="text-[13px] text-[var(--text-muted)]">posting day{kept.length === 1 ? "" : "s"} planned</span>
            </div>
          </Card>
        </aside>
      </div>
    </div>
  );
}
