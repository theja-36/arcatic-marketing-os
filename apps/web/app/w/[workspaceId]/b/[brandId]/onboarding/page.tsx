"use client";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Plus, X } from "lucide-react";
import { BUDGETS, CHALLENGES, CHANNELS, GOALS, MATURITY, SIZES, SIZE_INFO, STAGES, TONES, WHO_MARKETS, budgetLabel, onboardingDepth, onboardingStepsFor, type OnboardingAnswers, type OnboardingStepId } from "@arcatic/core";
import { Button, Card, Input, PageHeader, Textarea, cn } from "@arcatic/ui";
import { api } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import { channelDot, channelLabel } from "@/lib/channels";
import { MugguTrack } from "@/components/art/Muggu";
import { LanguagePicker } from "@/components/kit/LanguagePicker";
import { SITE_READ_HASH } from "@/components/kit/SiteRead";

const STEP_INFO: Record<OnboardingStepId, { title: string; short: string; about: string }> = {
  business: { title: "Your business", short: "Business", about: "The basics: what it is, where it is and where people find it online." },
  size: { title: "Size and team", short: "Size", about: "How big you are decides how much more we ask, and how the plan is shaped." },
  goals: { title: "Goals & customers", short: "Goals", about: "What marketing should do for you, and who it should speak to." },
  offers: { title: "Offers & competitors", short: "Offers", about: "What you sell, what makes you different and who else people might buy from." },
  places: { title: "Locations", short: "Places", about: "Every branch or area you serve, so posts can speak to each." },
  voice: { title: "Voice & language", short: "Voice", about: "How your posts should sound, and the languages they're written in." },
  channels: { title: "Marketing today", short: "Today", about: "Where you show up, what you do now and what is hard." },
};
const SIZE_LABEL = Object.fromEntries(SIZES.map((x) => [x, SIZE_INFO[x].label])) as Record<string, string>;
const STAGE_LABEL: Record<string, string> = { idea: "Planning to start", new: "Under a year", growing: "1 to 5 years", established: "Over 5 years" };
const WHO_LABEL: Record<string, string> = { me: "I do it myself", team_member: "Someone on my team", agency: "An agency or freelancer", mixed: "A mix" };
const CHALLENGE_LABEL: Record<string, string> = { no_time: "No time", no_ideas: "Run out of ideas", low_reach: "Few people see posts", few_leads: "Few enquiries", inconsistent: "Hard to stay regular", no_results_data: "Don't know what works", many_locations: "Many locations", approvals: "Slow approvals", languages: "Several languages", competition: "Strong competition" };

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
              on ? "bg-[var(--surface)] font-medium text-[var(--text)] shadow-[var(--panel-sm)]"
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

/** A small list editor: each item is a block of inputs with a remove button. */
function Repeater<T extends object>({ items, onChange, render, empty, max, addLabel }: { items: T[]; onChange: (v: T[]) => void; render: (item: T, update: (patch: Partial<T>) => void) => React.ReactNode; empty: T; max: number; addLabel: string }) {
  return (
    <div className="flex flex-col gap-3">
      {items.map((it, i) => (
        <div key={i} className="relative flex flex-col gap-2 rounded-[14px] bg-[var(--surface-2)] p-3 pr-12">
          {render(it, (patch) => onChange(items.map((x, j) => (j === i ? { ...x, ...patch } : x))))}
          <button type="button" aria-label={`Remove item ${i + 1}`} onClick={() => onChange(items.filter((_, j) => j !== i))}
            className="absolute right-2 top-2 inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--surface)] hover:text-[var(--text)]"><X size={16} aria-hidden /></button>
        </div>
      ))}
      {items.length < max && (
        <Button type="button" variant="secondary" size="sm" className="self-start" onClick={() => onChange([...items, { ...empty }])}><Plus size={15} aria-hidden />{addLabel}</Button>
      )}
    </div>
  );
}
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
  const [uspText, setUspText] = useState("");
  const [deptText, setDeptText] = useState("");

  useEffect(() => {
    api<{ answers: OnboardingAnswers; step: string }>(`${base}/onboarding`).then((r) => {
      setA(r.answers ?? {});
      const ids = onboardingStepsFor(r.answers?.size);
      const i = ids.findIndex((x) => x === r.step);
      if (i > 0) setStep(i);
      setUspText((r.answers?.usps ?? []).join("\n"));
      setDeptText((r.answers?.departments ?? []).join("\n"));
      setOffersText((r.answers?.offers ?? []).map((o) => (o.price ? `${o.name} | ${o.price}` : o.name)).join("\n"));
      setCompetitorsText((r.answers?.competitors ?? []).map((c) => (c.url ? `${c.name} | ${c.url}` : c.name)).join("\n"));
      setBannedText((r.answers?.bannedWords ?? []).join("\n"));
    }).catch((e: Error) => setErr(e.message));
  }, [base]);

  const ids = onboardingStepsFor(a.size);
  const depth = onboardingDepth(a.size);
  const answers = (): OnboardingAnswers => ({
    ...a,
    offers: lines(offersText).map((l) => { const [name, price] = l.split("|").map((x) => x.trim()); return { name: name!, kind: "service" as const, ...(price && { price }) }; }),
    competitors: lines(competitorsText).map((l) => { const [name, url] = l.split("|").map((x) => x.trim()); return { name: name!, ...(url && { url }) }; }),
    bannedWords: lines(bannedText),
    usps: lines(uspText),
    departments: depth.departments ? lines(deptText) : undefined,
    segments: depth.segments ? a.segments?.filter((g) => g.name.trim()) : undefined,
    locations: ids.includes("places") ? a.locations?.filter((l) => l.name.trim()) : undefined,
  });

  async function save(next: number, complete = false) {
    setBusy(true);
    setErr("");
    try {
      await api(`${base}/onboarding`, { method: "PUT", body: JSON.stringify({ answers: answers(), step: ids[Math.min(next, ids.length - 1)]!, complete }) });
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
  const sid = ids[Math.min(step, ids.length - 1)]!;
  const info = STEP_INFO[sid];
  const last = step >= ids.length - 1;

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5">
      <PageHeader
        title={info.title}
        description={<>{info.about} <span className="tabular text-[var(--text-subtle)]">Step {step + 1} of {ids.length}.</span></>}
      />

      <Card panel className="overflow-hidden p-0">
        <div className="border-b border-[var(--border)] px-4 pb-3 pt-2 sm:px-8">
          <MugguTrack stages={ids.map((x) => ({ label: STEP_INFO[x].short }))} done={step + 1} />
        </div>

        <div key={step} className="rise flex flex-col gap-6 p-5 sm:p-8">
          {sid === "business" && (<>
            <Field label="Business name" hint="Becomes the brand's name when you approve the Brand Kit. Leave it empty to keep the current one."><Input value={a.businessName ?? ""} onChange={(e) => set("businessName", e.target.value)} /></Field>
            <Field label="What kind of business is it?" hint="e.g. Cloud kitchen, dental clinic, interior design studio"><Input value={a.businessType ?? ""} onChange={(e) => set("businessType", e.target.value)} /></Field>
            <Field label="Describe it in one sentence" hint="Up to 200 characters becomes your one-line description."><Textarea className="min-h-20" maxLength={600} value={a.description ?? ""} onChange={(e) => set("description", e.target.value)} /></Field>
            <div className="grid gap-6 sm:grid-cols-2">
              <Field label="Location"><Input value={a.location ?? ""} onChange={(e) => set("location", e.target.value)} placeholder="Hyderabad" /></Field>
              <Field label="Website"><Input type="url" value={a.website ?? ""} onChange={(e) => set("website", e.target.value)} placeholder="https://" /></Field>
            </div>
            <Field group label="How long have you been running?"><Chips options={STAGES} value={a.stage ? [a.stage] : []} onChange={(v) => set("stage", v.at(-1))} labels={STAGE_LABEL} /></Field>
          </>)}
          {sid === "size" && (<>
            <Field group label="How big is the business?" hint="This changes what we ask next. You can change it later.">
              <div className="grid gap-3 sm:grid-cols-2">
                {SIZES.map((x) => (
                  <button type="button" key={x} aria-pressed={a.size === x} onClick={() => set("size", x)}
                    className={cn("flex flex-col items-start gap-0.5 rounded-[14px] bg-[var(--surface)] px-4 py-3 text-left transition-[box-shadow] duration-[var(--dur)]",
                      a.size === x ? "shadow-[var(--panel-sm)]" : "shadow-[inset_0_0_0_1px_var(--border-strong)] hover:bg-[var(--surface-2)]")}>
                    <span className="text-sm font-medium text-[var(--text)]">{SIZE_INFO[x].label}</span>
                    <span className="text-[13px] text-[var(--text-muted)]">{SIZE_INFO[x].about}</span>
                  </button>
                ))}
              </div>
            </Field>
            {depth.team && (
              <Field label="How many people work in the business?"><Input type="number" min={1} className="max-w-40" value={a.teamSize ?? ""} onChange={(e) => set("teamSize", e.target.value ? Number(e.target.value) : undefined)} /></Field>
            )}
            {depth.departments && (
              <Field label="Departments or teams that need their own content" hint="One per line: Sales, HR and hiring, Product, Support."><Textarea className="min-h-24" value={deptText} onChange={(e) => setDeptText(e.target.value)} /></Field>
            )}
            <Field group label="Who does the marketing today?"><Chips options={WHO_MARKETS} value={a.whoMarkets ? [a.whoMarkets] : []} onChange={(v) => set("whoMarkets", v.at(-1))} labels={WHO_LABEL} /></Field>
            <Field group label="Monthly marketing budget" hint="Only used to size the plan. Skip it if you'd rather not say."><Chips options={BUDGETS} value={a.marketingBudget ? [a.marketingBudget] : []} onChange={(v) => set("marketingBudget", v.at(-1))} labels={Object.fromEntries(BUDGETS.map((x) => [x, budgetLabel(x)]))} /></Field>
          </>)}
          {sid === "goals" && (<>
            <Field group label="What should marketing achieve?" hint="Pick up to 3."><Chips options={GOALS} value={a.goals} onChange={(v) => set("goals", v)} labels={GOAL_LABEL} max={3} /></Field>
            <Field label={depth.segments ? "Your customers in general" : "Who are your customers?"} hint="Who they are, what they need, what makes them hesitate.">
              <Textarea className="min-h-24" value={a.audience?.description ?? ""} onChange={(e) => set("audience", { ...a.audience, description: e.target.value })} />
            </Field>
            <Field label="Where are they?"><Input value={a.audience?.geography ?? ""} onChange={(e) => set("audience", { description: a.audience?.description ?? "", geography: e.target.value })} placeholder="Gachibowli and Madhapur" /></Field>
            {depth.segments && (
              <Field group label="Customer groups" hint="Up to 8. Each gets its own posts and tone, for example Families, Office teams, Students.">
                <Repeater
                  items={a.segments ?? []} max={8} addLabel="Add a group" empty={{ name: "", description: "", needs: "", hesitations: "" }}
                  onChange={(v) => set("segments", v)}
                  render={(g, upd) => (<>
                    <Input aria-label="Group name" placeholder="Group name" value={g.name} onChange={(e) => upd({ name: e.target.value })} />
                    <Input aria-label="Who they are" placeholder="Who they are" value={g.description ?? ""} onChange={(e) => upd({ description: e.target.value })} />
                    <Input aria-label="What they need" placeholder="What they need" value={g.needs ?? ""} onChange={(e) => upd({ needs: e.target.value })} />
                    <Input aria-label="What makes them hesitate" placeholder="What makes them hesitate" value={g.hesitations ?? ""} onChange={(e) => upd({ hesitations: e.target.value })} />
                  </>)}
                />
              </Field>
            )}
          </>)}
          {sid === "offers" && (<>
            <Field label="What do you sell?" hint="One per line. Add a price after | if you want it used in posts: Breakfast tiffin | ₹1,499/month">
              <Textarea className="min-h-28" value={offersText} onChange={(e) => setOffersText(e.target.value)} />
            </Field>
            <Field label="What makes you different?" hint="One per line. Up to 8: fresh daily, 20 years of experience, free delivery."><Textarea className="min-h-20" value={uspText} onChange={(e) => setUspText(e.target.value)} /></Field>
            <Field label="Competitors" hint="One per line. Add the website after | and it appears on the SEO page, ready to analyse: Cafe Nine | https://cafenine.in"><Textarea className="min-h-20" value={competitorsText} onChange={(e) => setCompetitorsText(e.target.value)} /></Field>
          </>)}
          {sid === "places" && (<>
            <Field group label={depth.locationsRequired ? "Your locations" : "More than one place?"} hint="Branch, shop or area, with the address, opening hours and where you deliver or serve. Leave empty if there is just one.">
              <Repeater
                items={a.locations ?? []} max={50} addLabel="Add a location" empty={{ name: "", address: "", hours: "", serviceArea: "" }}
                onChange={(v) => set("locations", v)}
                render={(l, upd) => (<>
                  <Input aria-label="Location name" placeholder="Name, e.g. Madhapur branch" value={l.name} onChange={(e) => upd({ name: e.target.value })} />
                  <Input aria-label="Address" placeholder="Address" value={l.address ?? ""} onChange={(e) => upd({ address: e.target.value })} />
                  <Input aria-label="Opening hours" placeholder="Opening hours, e.g. 9am to 9pm, closed Mondays" value={l.hours ?? ""} onChange={(e) => upd({ hours: e.target.value })} />
                  <Input aria-label="Area served" placeholder="Area served" value={l.serviceArea ?? ""} onChange={(e) => upd({ serviceArea: e.target.value })} />
                </>)}
              />
            </Field>
          </>)}
          {sid === "voice" && (<>
            <Field group label="How should you sound?" hint="Pick up to 4."><Chips options={TONES} value={a.tone} onChange={(v) => set("tone", v)} max={4} /></Field>
            <Field label="Words you never want used" hint="One per line. Checked automatically on every draft."><Textarea className="min-h-20" value={bannedText} onChange={(e) => setBannedText(e.target.value)} /></Field>
            <Field group label="Languages for your content">
              <LanguagePicker value={langs} onChange={(v) => set("languages", v)} />
            </Field>
          </>)}
          {sid === "channels" && (<>
            <Field group label="Where do you want to show up?"><Chips options={CHANNELS} value={a.channels} onChange={(v) => set("channels", v)} labels={Object.fromEntries(CHANNELS.map((c) => [c, channelLabel(c)]))} dot={channelDot} /></Field>
            <Field group label="How much marketing do you do today?"><Chips options={MATURITY} value={a.maturity ? [a.maturity] : []} onChange={(v) => set("maturity", v.at(-1))} labels={MATURITY_LABEL} /></Field>
            <Field group label="What is hardest right now?" hint="Pick up to 3."><Chips options={CHALLENGES} value={a.challenges} onChange={(v) => set("challenges", v)} labels={CHALLENGE_LABEL} max={3} /></Field>
            <Field label="What has worked so far?" hint="A post, offer or channel that brought people in."><Textarea className="min-h-20" maxLength={600} value={a.whatWorks ?? ""} onChange={(e) => set("whatWorks", e.target.value)} /></Field>
            <p className="border-t border-[var(--border)] pt-4 text-sm leading-relaxed text-[var(--text-muted)]">Finishing creates a Brand Kit draft from your answers.{a.website?.trim() ? " Next, your website can be read for contacts, channels, logo and colours: no AI, and nothing is kept until you tick it." : ""}</p>
          </>)}
          {err && (
            <p role="alert" className="rounded-[12px] bg-[var(--surface)] px-4 py-3 text-sm text-[var(--danger)] shadow-[inset_0_0_0_1px_var(--border)]">{err}</p>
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
