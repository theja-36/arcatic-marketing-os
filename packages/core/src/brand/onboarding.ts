import { z } from "zod";
import type { BrandKit } from "./kit.js";
import { applyKitOps, type KitOp, type OpContext } from "./ops.js";

export const GOALS = ["awareness", "leads", "sales", "footfall", "bookings", "retention", "launch", "community", "hiring"] as const;
export const TONES = ["friendly", "professional", "warm", "bold", "playful", "expert", "premium", "youthful", "calm", "inspiring", "witty", "traditional"] as const;
export const CHANNELS = ["instagram", "facebook", "linkedin", "x", "youtube", "tiktok", "threads", "pinterest", "gbp", "whatsapp", "email", "blog", "website"] as const;
export const MATURITY = ["starting", "occasional", "consistent", "advanced"] as const;
/** How big the business is. Decides which onboarding steps are asked and how deep. */
export const SIZES = ["solo", "small", "medium", "large"] as const;
export const BUDGETS = ["none", "under_10k", "10k_50k", "50k_2l", "2l_10l", "over_10l"] as const;
export const WHO_MARKETS = ["me", "team_member", "agency", "mixed"] as const;
export const CHALLENGES = ["no_time", "no_ideas", "low_reach", "few_leads", "inconsistent", "no_results_data", "many_locations", "approvals", "languages", "competition"] as const;
export const STAGES = ["idea", "new", "growing", "established"] as const;

export const SIZE_INFO: Record<(typeof SIZES)[number], { label: string; about: string }> = {
  solo: { label: "Just me", about: "One person runs everything" },
  small: { label: "Small team", about: "2 to 10 people" },
  medium: { label: "Medium", about: "11 to 100 people, or a few branches" },
  large: { label: "Large", about: "100+ people, many branches or departments" },
};

/** Answers from the onboarding wizard. Every field optional so the wizard can save per step. */
export const OnboardingAnswersSchema = z.object({
  businessName: z.string().trim().min(1).max(120).optional(),
  businessType: z.string().trim().max(120).optional(),
  industry: z.string().trim().max(120).optional(),
  description: z.string().trim().max(600).optional(),
  location: z.string().trim().max(200).optional(),
  website: z.string().trim().max(400).optional(),
  goals: z.array(z.enum(GOALS)).max(5).optional(),
  audience: z.object({ description: z.string().trim().max(1000), geography: z.string().max(200).optional() }).optional(),
  offers: z.array(z.object({ name: z.string().trim().min(1).max(160), kind: z.enum(["product", "service", "bundle", "subscription", "event", "other"]).default("service"), price: z.string().max(80).optional() })).max(20).optional(),
  competitors: z.array(z.object({ name: z.string().trim().min(1).max(120), url: z.string().max(400).optional() })).max(10).optional(),
  tone: z.array(z.enum(TONES)).max(5).optional(),
  bannedWords: z.array(z.string().trim().min(1).max(60)).max(50).optional(),
  languages: z.object({ primary: z.string().min(2).max(10), supported: z.array(z.string().min(2).max(10)).min(1) }).optional(),
  channels: z.array(z.enum(CHANNELS)).max(13).optional(),
  maturity: z.enum(MATURITY).optional(),
  // ---- depth (added with size-adaptive onboarding) ----
  size: z.enum(SIZES).optional(),
  stage: z.enum(STAGES).optional(),
  yearsInBusiness: z.number().int().min(0).max(200).optional(),
  teamSize: z.number().int().min(1).max(1_000_000).optional(),
  marketingBudget: z.enum(BUDGETS).optional(),
  whoMarkets: z.enum(WHO_MARKETS).optional(),
  challenges: z.array(z.enum(CHALLENGES)).max(5).optional(),
  usps: z.array(z.string().trim().min(1).max(200)).max(8).optional(),
  whatWorks: z.string().trim().max(600).optional(),
  locations: z.array(z.object({
    name: z.string().trim().min(1).max(120),
    address: z.string().trim().max(300).optional(),
    hours: z.string().trim().max(200).optional(),
    serviceArea: z.string().trim().max(200).optional(),
  })).max(50).optional(),
  segments: z.array(z.object({
    name: z.string().trim().min(1).max(120),
    description: z.string().trim().max(600).optional(),
    needs: z.string().trim().max(400).optional(),
    hesitations: z.string().trim().max(400).optional(),
  })).max(8).optional(),
  departments: z.array(z.string().trim().min(1).max(80)).max(20).optional(),
});
export type OnboardingAnswers = z.infer<typeof OnboardingAnswersSchema>;

const MATURITY_LABEL: Record<(typeof MATURITY)[number], string> = {
  starting: "Just starting with marketing",
  occasional: "Posts occasionally, no plan",
  consistent: "Posts consistently with a basic plan",
  advanced: "Runs planned multi-channel campaigns",
};

const BUDGET_LABEL: Record<(typeof BUDGETS)[number], string> = {
  none: "No marketing budget yet", under_10k: "Under ₹10,000 a month", "10k_50k": "₹10,000 to ₹50,000 a month", "50k_2l": "₹50,000 to ₹2 lakh a month",
  "2l_10l": "₹2 lakh to ₹10 lakh a month", over_10l: "Over ₹10 lakh a month",
};
export const budgetLabel = (b: (typeof BUDGETS)[number]) => BUDGET_LABEL[b];

/** What the owner told us is approved by definition; it seeds the kit before website analysis. */
export function onboardingToOps(a: OnboardingAnswers): KitOp[] {
  const ops: KitOp[] = [];
  const set = (path: string, value: unknown) => {
    if (value === undefined || (Array.isArray(value) && value.length === 0) || value === "") return;
    ops.push({ op: "set", path, value });
  };
  if (a.businessName || a.languages) ops.push({ op: "set_meta", name: a.businessName, languages: a.languages });
  set("profile.businessType", a.businessType);
  set("profile.industry", a.industry);
  set("profile.location", a.location ?? a.locations?.[0]?.address ?? a.locations?.[0]?.name);
  set("profile.size", a.size ? `${SIZE_INFO[a.size].label}: ${SIZE_INFO[a.size].about}${a.teamSize ? `, ${a.teamSize} people` : ""}` : undefined);
  set("profile.team", a.departments?.length ? `Departments: ${a.departments.join(", ")}` : undefined);
  set("profile.serviceArea", a.locations?.length ? a.locations.map((l) => [l.name, l.serviceArea].filter(Boolean).join(" (") + (l.serviceArea ? ")" : "")).join("; ").slice(0, 1900) : undefined);
  set("marketing.budget", a.marketingBudget ? BUDGET_LABEL[a.marketingBudget] : undefined);
  set("marketing.challenges", a.challenges);
  set("differentiators", a.usps);
  set("oneLiner", a.description && a.description.length <= 200 ? a.description : undefined);
  set("marketing.goals", a.goals);
  set("marketing.channels", a.channels);
  set("marketing.maturity", a.maturity ? MATURITY_LABEL[a.maturity] : undefined);
  set("voice.tone", a.tone);
  set("vocabulary.banned", a.bannedWords);
  set("competitors", a.competitors?.map((c) => (c.url ? `${c.name} (${c.url})` : c.name)));
  for (const g of a.segments ?? []) {
    ops.push({ op: "add", list: "audiences", value: {
      name: g.name, ...(g.description && { description: g.description }),
      desires: g.needs ? [g.needs] : [], objections: g.hesitations ? [g.hesitations] : [], pains: [],
    } });
  }
  if (a.audience?.description) {
    ops.push({ op: "add", list: "audiences", value: { name: a.audience.geography ? `Customers in ${a.audience.geography}` : "Primary customers", description: a.audience.description } });
  }
  for (const o of a.offers ?? []) ops.push({ op: "add", list: "offers", value: o });
  if (a.website) set("profile.contact", { website: a.website });
  return ops;
}

/** Re-seeding replaces list items that came from onboarding, so saving the wizard twice doesn't duplicate them. */
export function seedKitFromOnboarding(kit: BrandKit, answers: OnboardingAnswers, ctx: Omit<OpContext, "origin">) {
  const cleaned: BrandKit = {
    ...kit,
    audiences: kit.audiences.filter((f) => f.origin !== "onboarding"),
    offers: kit.offers.filter((f) => f.origin !== "onboarding"),
  };
  // a value someone edited in the Brand Kit (or an approved AI fact) wins over the wizard
  const ops = onboardingToOps(answers).filter((op) => {
    if (op.op !== "set") return true;
    const cur = kit.facts[op.path];
    return !cur || cur.origin === "onboarding" || cur.status !== "approved";
  });
  return applyKitOps(cleaned, ops, { ...ctx, origin: "onboarding" });
}

/**
 * The wizard asks fewer questions of a one-person shop and more of a company with branches.
 * `size` is picked in the second step; until then the solo path is shown.
 */
export const ONBOARDING_STEP_IDS = ["business", "size", "goals", "offers", "places", "voice", "channels"] as const;
export type OnboardingStepId = (typeof ONBOARDING_STEP_IDS)[number];
export function onboardingStepsFor(size?: (typeof SIZES)[number]): OnboardingStepId[] {
  return ONBOARDING_STEP_IDS.filter((s) => s !== "places" || (size !== undefined && size !== "solo"));
}
/** Which optional blocks a size sees inside the steps. */
export const onboardingDepth = (size?: (typeof SIZES)[number]) => ({
  segments: size === "medium" || size === "large",
  departments: size === "large",
  team: size !== undefined && size !== "solo",
  locationsRequired: size === "medium" || size === "large",
});

/** Competitors with a usable web address become rows on the SEO page, ready to analyse. */
export function competitorRows(a: OnboardingAnswers): Array<{ name: string; url: string }> {
  const out: Array<{ name: string; url: string }> = [];
  for (const c of a.competitors ?? []) {
    if (!c.url) continue;
    try {
      const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(c.url) ? c.url : `https://${c.url}`);
      if (u.protocol === "http:" || u.protocol === "https:") out.push({ name: c.name, url: u.toString() });
    } catch { /* not a web address; stays in the kit as text */ }
  }
  return out;
}
