"use client";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { CHANNELS, CONTENT_TYPES, MAX_WIZARD_TOPICS, addDays, campaignSlots, defaultTopicTitle, nextMonday, type AnyFact, type CampaignDefaults, type StrategyPlan } from "@arcatic/core";
import { Button, Card, Input, PageHeader, cn } from "@arcatic/ui";
import { api, ApiError } from "@/lib/api";
import { useApi } from "@/lib/use-api";

const STEPS = ["Basics", "Message", "Channels", "Calendar"] as const;
const SOCIAL = CHANNELS.filter((c) => c !== "website");
const area = "min-h-20 rounded-md border border-[var(--border)] bg-[var(--surface)] p-2 text-sm";
const chip = (on: boolean) => cn("rounded-full border px-3 py-1.5 text-sm", on ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]" : "border-[var(--border)]");
const day = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });

type Kit = { kit: { audiences?: AnyFact[]; offers?: AnyFact[] } };
const names = (list: AnyFact[] | undefined) => (list ?? []).filter((f) => f.status === "approved").map((f) => (f.value as { name: string }).name);

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return <label className="flex flex-col gap-1 text-sm"><span className="font-medium">{label}</span>{children}{hint && <span className="text-xs text-[var(--text-muted)]">{hint}</span>}</label>;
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
  if (waiting) return <p className="text-sm text-[var(--text-muted)]">Loading…</p>;

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4">
      <PageHeader eyebrow="Campaigns" title="New campaign" description={brief ? `Filled in from “${strategy.data!.title}”. Change anything.` : "Four short steps. No AI or credits needed."} />
      {defaults && (
        <p className="text-sm text-[var(--text-muted)]">
          {strategyId ? "Review window and drafting settings come" : "Channels, formats, length, review window and drafting settings start"} from this brand&apos;s defaults.{" "}
          <button type="button" className="text-[var(--accent)] hover:underline" onClick={forget}>Forget these defaults</button>
        </p>
      )}
      {strategyId && !brief && <p className="text-sm text-[var(--warning)]">That strategy brief couldn&apos;t be found, so this starts blank.</p>}
      <ol className="flex gap-1 text-xs" aria-label="Steps">
        {STEPS.map((s, i) => (
          <li key={s} className="flex-1">
            <button type="button" disabled={i > step} onClick={() => setStep(i)} aria-current={i === step ? "step" : undefined}
              className={cn("w-full border-t-2 pt-1.5 text-left", i <= step ? "border-[var(--accent)]" : "border-[var(--border)] text-[var(--text-muted)]", i === step && "font-semibold")}>
              {i + 1}. {s}
            </button>
          </li>
        ))}
      </ol>

      <Card className="flex flex-col gap-4">
        {step === 0 && (
          <>
            <Field label="Campaign name"><Input value={f.name} onChange={set("name")} maxLength={160} placeholder="e.g. Sankranti gift boxes" /></Field>
            <Field label="Goal (optional)"><Input value={f.goal} onChange={set("goal")} maxLength={300} placeholder="What should change by the end?" /></Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Starts"><Input type="date" value={f.startsOn} onChange={set("startsOn")} /></Field>
              <Field label="Ends"><Input type="date" value={f.endsOn} min={f.startsOn} onChange={set("endsOn")} /></Field>
            </div>
          </>
        )}
        {step === 1 && (
          <>
            <Field label="Who it is for" hint={names(kit.data?.kit.audiences).length ? "Suggestions come from your Brand Kit." : undefined}>
              <Input list="audiences" value={f.audience} onChange={set("audience")} maxLength={300} />
              <datalist id="audiences">{names(kit.data?.kit.audiences).map((n) => <option key={n} value={n} />)}</datalist>
            </Field>
            <Field label="Key message"><textarea className={area} value={f.keyMessage} onChange={set("keyMessage")} maxLength={2000} /></Field>
            <Field label="Offer (optional)">
              <Input list="offers" value={f.offer} onChange={set("offer")} maxLength={300} />
              <datalist id="offers">{names(kit.data?.kit.offers).map((n) => <option key={n} value={n} />)}</datalist>
            </Field>
            <Field label="Call to action (optional)"><Input value={f.cta} onChange={set("cta")} maxLength={300} placeholder="e.g. Order by Friday" /></Field>
          </>
        )}
        {step === 2 && (
          <>
            <div className="flex flex-col gap-2 text-sm"><span className="font-medium">Channels</span>
              <div className="flex flex-wrap gap-2">
                {SOCIAL.map((c) => (
                  <button type="button" key={c} aria-pressed={c in rhythm} className={chip(c in rhythm)}
                    onClick={() => setRhythm((x) => { const n = { ...x }; if (c in n) delete n[c]; else n[c] = "2"; return n; })}>{c}</button>
                ))}
              </div>
            </div>
            {channels.map((c) => (
              <label key={c} className="flex items-center justify-between gap-3 text-sm">
                <span>{c}: posts a week</span>
                <Input type="number" inputMode="numeric" min={1} max={14} className="w-24" value={rhythm[c]} onChange={(e) => setRhythm((x) => ({ ...x, [c]: e.target.value }))} />
              </label>
            ))}
            <div className="flex flex-col gap-2 text-sm"><span className="font-medium">Formats</span>
              <div className="flex flex-wrap gap-2">
                {CONTENT_TYPES.map((t) => (
                  <button type="button" key={t} aria-pressed={types.includes(t)} className={chip(types.includes(t))}
                    onClick={() => setTypes((x) => (x.includes(t) ? x.filter((y) => y !== t) : [...x, t]))}>{t.replace("_", " ")}</button>
                ))}
              </div>
              <span className="text-xs text-[var(--text-muted)]">Each channel takes turns through the chosen formats it can carry. Email and blog use their own.</span>
            </div>
          </>
        )}
        {step === 3 && (
          <>
            <p className="text-sm">
              <span className="font-medium">{kept.length} post{kept.length === 1 ? "" : "s"}</span> from {day(f.startsOn)} to {day(f.endsOn)}.
              <span className="text-[var(--text-muted)]"> Name the ones you already know; the rest stay as ideas to decide. Nothing is written or published.</span>
            </p>
            {slots.length >= MAX_WIZARD_TOPICS && <p className="text-sm text-[var(--warning)]">Only the first {MAX_WIZARD_TOPICS} posting slots are included.</p>}
            {slots.length === 0 && <p className="text-sm text-[var(--warning)]">No posting days fall between those dates. Make the campaign longer or post more often.</p>}
            <ul className="flex flex-col gap-2">
              {kept.map((s) => (
                <li key={s.slotKey} className="flex flex-col gap-1 rounded-md border border-[var(--border)] p-2">
                  <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
                    <span>{day(s.date)} · {s.channel} · {s.contentType.replace("_", " ")}</span>
                    <button type="button" className="px-2 py-1 underline-offset-2 hover:underline" onClick={() => setRemoved((x) => new Set(x).add(s.slotKey))} aria-label={`Remove ${s.channel} post on ${day(s.date)}`}>Remove</button>
                  </div>
                  <Input value={titles[s.slotKey] ?? ""} maxLength={300} placeholder={defaultTopicTitle(s)} aria-label={`Topic for ${s.channel} on ${day(s.date)}`} onChange={(e) => setTitles((x) => ({ ...x, [s.slotKey]: e.target.value }))} />
                </li>
              ))}
            </ul>
            {removed.size > 0 && <button type="button" className="self-start text-sm text-[var(--accent)] hover:underline" onClick={() => setRemoved(new Set())}>Bring back removed posts</button>}
          </>
        )}
        {err && <p role="alert" className="text-sm text-[var(--danger)]">{err}</p>}
        {blocked[step] && <p className="text-sm text-[var(--text-muted)]" role="status">{blocked[step]}</p>}
        <div className="flex items-center justify-between gap-2 border-t border-[var(--border)] pt-3">
          {step === 0 ? <Link href={`${here}/campaigns`}><Button type="button" variant="ghost">Cancel</Button></Link> : <Button type="button" variant="ghost" onClick={() => setStep(step - 1)}>Back</Button>}
          {step < STEPS.length - 1
            ? <Button type="button" disabled={Boolean(blocked[step])} onClick={() => setStep(step + 1)}>Next</Button>
            : <Button type="button" disabled={busy} onClick={create}>{busy ? "Creating…" : "Create campaign"}</Button>}
        </div>
      </Card>
    </div>
  );
}
