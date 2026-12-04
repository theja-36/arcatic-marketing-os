"use client";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Sparkles } from "lucide-react";
import { CHANNELS, GOALS, MATURITY, TONES, type OnboardingAnswers } from "@arcatic/core";
import { Button, Card, Input, PageHeader, Textarea, cn } from "@arcatic/ui";
import { api } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import { channelDot, channelLabel } from "@/lib/channels";
import { MugguTrack } from "@/components/art/Muggu";
import { Spot } from "@/components/art/Spots";
import { LanguagePicker } from "@/components/kit/LanguagePicker";
import { SITE_READ_HASH } from "@/components/kit/SiteRead";

const STEPS = [
  { id: "business", title: "Your business", short: "Business", about: "The basics: what it is, where it is and where people find it online." },
  { id: "goals", title: "Goals & audience", short: "Goals", about: "What marketing should do for you, and who it should speak to." },
  { id: "offers", title: "Offers & competitors", short: "Offers", about: "What you sell and who else people might buy it from." },
  { id: "voice", title: "Voice & language", short: "Voice", about: "How your posts should sound, and the languages they're written in." },
  { id: "channels", title: "Channels", short: "Channels", about: "Where you want to show up, and how much marketing you do today." },
] as const;

const GOAL_LABEL: Record<string, string> = { awareness: "Get known", leads: "More enquiries", sales: "More sales", footfall: "More walk-ins", bookings: "More bookings", retention: "Repeat customers", launch: "Launch something new", community: "Build a community", hiring: "Hire people" };
const MATURITY_LABEL: Record<string, string> = { starting: "Just starting", occasional: "Post now and then", consistent: "Post regularly", advanced: "Run planned campaigns" };

function Chips<T extends string>({ options, value, onChange, labels, max, dot }: { options: readonly T[]; value: T[] | undefined; onChange: (v: T[]) => void; labels?: Record<string, string>; max?: number; dot?: (o: T) => string }) {
  const v = value ?? [];
  const full = !!max && v.length >= max;
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => {
        const on = v.includes(o);
        return (
          <button type="button" key={o} aria-pressed={on}
            onClick={() => onChange(on ? v.filter((x) => x !== o) : max && v.length >= max ? v : [...v, o])}
            className={cn("inline-flex h-10 items-center gap-2 rounded-full px-4 text-sm transition-[background-color,color,box-shadow] duration-[var(--dur)] ease-[var(--ease)]",
              on ? "bg-[var(--accent-soft)] font-medium text-[var(--accent-ink)] shadow-[inset_0_0_0_1.5px_var(--accent)]"
                : cn("bg-[var(--surface)] text-[var(--text)] shadow-[inset_0_0_0_1px_var(--border-strong)] hover:bg-[var(--surface-2)]", full && "text-[var(--text-muted)]"))}>
            {on ? <Check size={15} aria-hidden className="-ml-1" /> : dot ? <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: dot(o) }} /> : null}
            {labels?.[o] ?? o}
          </button>
        );
      })}
    </div>
  );
}

/** A single control gets a <label>; `group` is for several controls under one heading. */
const Field = ({ label, hint, group, children }: { label: string; hint?: string; group?: boolean; children: React.ReactNode }) => {
  const Tag = group ? "div" : "label";
  return (
    <Tag className="flex flex-col gap-2" {...(group && { role: "group", "aria-label": label })}>
      <span>
        <span className="block text-sm font-medium text-[var(--text)]">{label}</span>
        {hint && <span className="mt-0.5 block text-[13px] text-[var(--text-subtle)]">{hint}</span>}
      </span>
      {children}
    </Tag>
  );
};
const lines = (s: string) => s.split("\n").map((x) => x.trim()).filter(Boolean);

export default function Onboarding() {
  const { workspaceId, brandId } = useParams<{ workspaceId: string; brandId: string }>();
  const router = useRouter();
  const base = `/workspaces/${workspaceId}/brands/${brandId}`;
  const brand = useApi<{ languages: string[] }>(base);
  const [a, setA] = useState<OnboardingAnswers>({});
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [offersText, setOffersText] = useState("");
  const [competitorsText, setCompetitorsText] = useState("");
  const [bannedText, setBannedText] = useState("");

  useEffect(() => {
    api<{ answers: OnboardingAnswers; step: string }>(`${base}/onboarding`).then((r) => {
      setA(r.answers ?? {});
      const i = STEPS.findIndex((s) => s.id === r.step);
      if (i > 0) setStep(i);
      setOffersText((r.answers?.offers ?? []).map((o) => (o.price ? `${o.name} | ${o.price}` : o.name)).join("\n"));
      setCompetitorsText((r.answers?.competitors ?? []).map((c) => c.name).join("\n"));
      setBannedText((r.answers?.bannedWords ?? []).join("\n"));
    }).catch((e: Error) => setErr(e.message));
  }, [base]);

  const answers = (): OnboardingAnswers => ({
    ...a,
    offers: lines(offersText).map((l) => { const [name, price] = l.split("|").map((x) => x.trim()); return { name: name!, kind: "service" as const, ...(price && { price }) }; }),
    competitors: lines(competitorsText).map((name) => ({ name })),
    bannedWords: lines(bannedText),
  });

  async function save(next: number, complete = false) {
    setBusy(true);
    setErr("");
    try {
      await api(`${base}/onboarding`, { method: "PUT", body: JSON.stringify({ answers: answers(), step: STEPS[Math.min(next, STEPS.length - 1)]!.id, complete }) });
      if (complete) router.push(`/w/${workspaceId}/b/${brandId}/kit${a.website?.trim() ? SITE_READ_HASH : ""}`);
      else setStep(next);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const set = <K extends keyof OnboardingAnswers>(k: K, v: OnboardingAnswers[K]) => setA((x) => ({ ...x, [k]: v }));
  // until someone picks here, show what the brand already writes in
  const current = brand.data?.languages?.length ? brand.data.languages : ["en"];
  const langs = a.languages ?? { primary: current[0]!, supported: current };
  const last = step === STEPS.length - 1;

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5">
      <PageHeader
        eyebrow={`Brand set-up · Step ${step + 1} of ${STEPS.length}`}
        title={STEPS[step]!.title}
        description={STEPS[step]!.about}
        art={<Spot name="door" />}
      />

      <Card className="overflow-hidden p-0">
        <div className="border-b border-[var(--border)] bg-[var(--bg)] px-4 pb-3 pt-2 sm:px-8">
          <MugguTrack stages={STEPS.map((s) => ({ label: s.short }))} done={step + 1} />
        </div>

        <div key={step} className="rise flex flex-col gap-6 p-5 sm:p-8">
          {step === 0 && (<>
            <Field label="Business name" hint="Becomes the brand's name when you approve the Brand Kit. Leave it empty to keep the current one."><Input value={a.businessName ?? ""} onChange={(e) => set("businessName", e.target.value)} /></Field>
            <Field label="What kind of business is it?" hint="e.g. Cloud kitchen, dental clinic, interior design studio"><Input value={a.businessType ?? ""} onChange={(e) => set("businessType", e.target.value)} /></Field>
            <Field label="Describe it in one sentence" hint="Up to 200 characters becomes your one-line description."><Textarea className="min-h-20" maxLength={600} value={a.description ?? ""} onChange={(e) => set("description", e.target.value)} /></Field>
            <div className="grid gap-6 sm:grid-cols-2">
              <Field label="Location"><Input value={a.location ?? ""} onChange={(e) => set("location", e.target.value)} placeholder="Hyderabad" /></Field>
              <Field label="Website"><Input type="url" value={a.website ?? ""} onChange={(e) => set("website", e.target.value)} placeholder="https://" /></Field>
            </div>
          </>)}
          {step === 1 && (<>
            <Field group label="What should marketing achieve?" hint="Pick up to 3."><Chips options={GOALS} value={a.goals} onChange={(v) => set("goals", v)} labels={GOAL_LABEL} max={3} /></Field>
            <Field label="Who are your customers?" hint="Who they are, what they need, what makes them hesitate.">
              <Textarea className="min-h-24" value={a.audience?.description ?? ""} onChange={(e) => set("audience", { ...a.audience, description: e.target.value })} />
            </Field>
            <Field label="Where are they?"><Input value={a.audience?.geography ?? ""} onChange={(e) => set("audience", { description: a.audience?.description ?? "", geography: e.target.value })} placeholder="Gachibowli and Madhapur" /></Field>
          </>)}
          {step === 2 && (<>
            <Field label="What do you sell?" hint="One per line. Add a price after | if you want it used in posts: Breakfast tiffin | ₹1,499/month">
              <Textarea className="min-h-28" value={offersText} onChange={(e) => setOffersText(e.target.value)} />
            </Field>
            <Field label="Competitors" hint="One per line (optional)."><Textarea className="min-h-20" value={competitorsText} onChange={(e) => setCompetitorsText(e.target.value)} /></Field>
          </>)}
          {step === 3 && (<>
            <Field group label="How should you sound?" hint="Pick up to 4."><Chips options={TONES} value={a.tone} onChange={(v) => set("tone", v)} max={4} /></Field>
            <Field label="Words you never want used" hint="One per line. Checked automatically on every draft."><Textarea className="min-h-20" value={bannedText} onChange={(e) => setBannedText(e.target.value)} /></Field>
            <Field group label="Languages for your content">
              <LanguagePicker value={langs} onChange={(v) => set("languages", v)} />
            </Field>
          </>)}
          {step === 4 && (<>
            <Field group label="Where do you want to show up?"><Chips options={CHANNELS} value={a.channels} onChange={(v) => set("channels", v)} labels={Object.fromEntries(CHANNELS.map((c) => [c, channelLabel(c)]))} dot={channelDot} /></Field>
            <Field group label="How much marketing do you do today?"><Chips options={MATURITY} value={a.maturity ? [a.maturity] : []} onChange={(v) => set("maturity", v.at(-1))} labels={MATURITY_LABEL} /></Field>
            <div className="flex items-start gap-3 rounded-[14px] bg-[var(--accent-soft)] p-4">
              <Sparkles size={18} aria-hidden className="mt-0.5 shrink-0 text-[var(--accent-ink)]" />
              <p className="text-sm leading-relaxed text-[var(--text)]">Finishing creates a Brand Kit draft from your answers.{a.website?.trim() ? " Next you can have your website read for contact details, social channels, logo and colours. It uses no AI, and nothing is kept until you tick it." : ""}</p>
            </div>
          </>)}
          {err && (
            <p role="alert" className="rounded-[12px] bg-[color-mix(in_srgb,var(--danger)_9%,var(--surface))] px-4 py-3 text-sm text-[var(--danger)] shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--danger)_25%,transparent)]">{err}</p>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-[var(--border)] px-5 py-4 sm:px-8">
          <Button variant="ghost" disabled={step === 0 || busy} onClick={() => setStep(step - 1)}><ArrowLeft size={16} aria-hidden />Back</Button>
          <span className="tabular hidden text-[13px] text-[var(--text-subtle)] sm:inline">Answers are saved each time you continue</span>
          {!last
            ? <Button disabled={busy} onClick={() => save(step + 1)}>{busy ? "Saving…" : "Continue"}{!busy && <ArrowRight size={16} aria-hidden />}</Button>
            : <Button disabled={busy} onClick={() => save(step, true)}>{busy ? "Saving…" : "Create Brand Kit"}{!busy && <Check size={16} aria-hidden />}</Button>}
        </div>
      </Card>
    </div>
  );
}
