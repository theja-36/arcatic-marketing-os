# 42 — Deeper onboarding by business size, and the daily brief

Added 2026-12-04, from the product-versus-vision audit (a solo shop and a company with branches need different questions; owners need one page that says what today needs).

## Onboarding by size
- **Answers** (`packages/core/src/brand/onboarding.ts`) now include: size (`solo`, `small`, `medium`, `large`), team size, years in business (stage), who does the marketing, monthly budget band, hardest problems, what has worked, differentiators (USPs), locations (name, address, hours, area served; up to 50), customer groups (name, who, needs, hesitations; up to 8) and departments. Every field is optional, so a step can be saved alone.
- **The wizard adapts** (`onboardingStepsFor`, `onboardingDepth`): solo = 6 steps, no locations, no customer groups; small adds Locations; medium adds customer groups and asks for locations (labelled "Your locations"; not enforced: Continue works with none); large adds departments. Size is chosen in step 2; steps recompute straight away. Saved step ids are stable, so a half-finished wizard resumes where it was.
- **What it feeds.** Finishing creates a Brand Kit draft: `profile.size` (with the team size in its text), `profile.serviceArea`, `marketing.budget`, `marketing.challenges`, differentiators, one audience per customer group (needs become desires, hesitations become objections). A value someone edited or approved in the kit still wins over the wizard (unchanged rule).
- **Competitors with a web address** become rows on the SEO page, ready to analyse (never analysed automatically: that costs credits). Unsafe or unreachable addresses stay in the kit as text. The response says how many were added (`competitorsAdded`).

## Daily brief
- **What it is.** One row per brand per day (`daily_briefs`, migration 0036): a headline and sections — Needs you, Today, This week, Coming up, What the numbers say, Competitors. Built from our own tables only (schedules, approvals, publishing jobs, seasonal events, insights, competitors, connections, Brand Kit score). **No model is used, so it costs no credits and states nothing the data doesn't show.** It deliberately has no reach or engagement figures: those are on Analytics, and the stored metric rows mix lifetime totals with daily ones.
- **Headline priority:** failed posts, then approvals waiting, then a festival within 7 days with nothing scheduled, then nothing scheduled for 7 days, then posts going out today, then "a quiet day".
- **When.** Temporal schedule `daily-brief` at 01:30 UTC (7:00 am IST) runs `dailyBriefWorkflow`: every active brand (not switched off), five at a time; a failing brand is skipped. It tells workspace owners and admins in the app (and by email if the brand turned that on and email sending is configured). One notice per person per brand per day. The page also builds today's brief on first visit and has Refresh.
- **Time zone** is fixed to Asia/Kolkata (`BRIEF_TZ`); per-user zones are not done.
- **API:** `GET /brands/:id/briefs` (recent briefs, today's date, settings), `POST /brands/:id/briefs/refresh`, `PUT /brands/:id/briefs/settings` (`brand.update`). Read needs `analytics.read`. Clients can't write the tables (row-level security, section 31 of the smoke test).
- **UI:** `/w/:ws/b/:brand/brief` (nav: "Daily brief"), a one-line link on Home when today's brief exists.

## Checked
Typecheck 9/9; all tests pass; smoke 47 routes, 0 hard failures; journeys 18/18; database check (36 migrations, row-level security section 31, grants) on the throwaway database; new tests `onboarding-depth` and `brief` in core (one caught a real bug: `ftp://` addresses were being turned into `https://ftp//…`); real stack: migration 0036 applied to the local test stack only, the page and wizard looked at with demo data, a medium-size onboarding saved through the real API (kit draft, serviceArea, budget, one competitor row), the worker activity run once (brief written, one notice, second run adds none). Journeys added: the brief page; the wizard growing from 6 to 7 steps and back.

## Not done
- Brief delivery by push/email was not exercised against a real mail or push service (the notifier is the existing one and its tests are unchanged).
- Seeded onboarding answers are not yet fed into strategy generation as constraints (budget, team); the strategy still reads goals, maturity and location only.
- No per-user time zone; no "what changed at competitors" until competitor tracking exists (next on the list in the audit).
