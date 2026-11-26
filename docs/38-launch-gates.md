# 38 — Launch gates

Labels: **local verified** → **hosted-staging verified** → **launch ready**. A label applies only to what its evidence covers.

**Current label (2026-11-26): not launch ready, not hosted-staging verified.** "Local verified" applies only to the capabilities marked **V** in [30 §3](30-production-audit.md). The current code was run against a real local database and worker on 2026-11-26 ([30 §2.3](30-production-audit.md)); that run did not cover every capability.

## Gate A — Local verified (current release)

| # | Gate | Result |
|---|---|---|
| A1 | Typecheck, unit and API tests | **Pass** (1 render test skipped by default; it passes when run against an installed FFmpeg) |
| A2 | Migrations apply to an empty database; row-level security and grants checks | **Pass** (29 migrations, smoke sections 1–29, on a real Supabase database; all 30 on a throwaway Postgres) |
| A3 | Production web build | **Pass** |
| A4 | Screen and journey checks | **Pass** on a fixture backend |
| A5 | Journeys against a real local database and worker with the current code | **Pass** (45/45 and 57/57; Temporal schedules not covered) |
| A6 | Vector search checked with real pgvector | **Pass** (made-up vectors; no embedding model) |
| A7 | Video render with FFmpeg | **Pass on this machine** (FFmpeg 9.1; the worker image's FFmpeg is not verified) |
| A8 | No critical or high dependency advisories | **Pass** (1 moderate remains, audit §5) |
| A9 | Secret scan of tree and history | **Pass**, rerun at the end of 2026-11-26 (own scanner) |

**Gate A: not passed** for the current code.

## Gate B — Hosted-staging verified

| # | Gate | Result |
|---|---|---|
| B1 | Gate A | Fail |
| B2 | Deployed from a commit; migrations `0021`–`0030` applied after an approved dry run | Not started |
| B3 | `pnpm staging:preflight` all pass | Not started |
| B4 | Hosted journeys: sign-up, brand, knowledge, draft, approval, export, invite email | Not started |
| B5 | Tenant-isolation checks against the hosted project with two test workspaces | Not started |
| B6 | Worker schedules running 24 h; queue health green | Not started |
| B7 | One real AI generation with a spend limit; cost recorded; credits settled | Not started |
| B8 | Restore drill and rollback rehearsal | Not started |
| B9 | External monitor delivering an alert to a person | Not started |

## Gate C — Launch ready

| # | Gate | Result |
|---|---|---|
| C1 | Gate B | Not started |
| C2 | Paid database plan with backups; stored files copied elsewhere | Not started |
| C3 | Privacy policy, terms, DPA, sub-processor list published ([37](37-privacy-legal-checklist.md)) | Not started |
| C4 | Retention decided; deletion run live on test data | Not started |
| C5 | Each platform to be offered is approved and published to once from a test account | Not started |
| C6 | Payment provider live; one test-mode cycle reconciled first | Not started |
| C7 | Prices cover measured cost ([33](33-production-cost-model.md): some plans can lose money at current settings) | **Fail** |
| C8 | Independent security test; load test | Not started |
| C9 | Accessibility checked with a screen reader and on real phones | Not started |
| C10 | Staged beta completed without a severity-1 or -2 incident | Not started |
| C11 | Support contact and incident owner named | Not started |
