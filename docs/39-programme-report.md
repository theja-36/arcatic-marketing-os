# 39 — Programme report

2026-11-26. Branch `production-completion`, local commits only, nothing pushed or deployed.

**Status: not launch ready. Not hosted-staging verified.** "Local verified" covers only the 21 capabilities marked V below, on runs of 2026-11-18/19. Those runs could not be repeated: the local database stack is no longer installed.

**The programme is not finished.** Phases 1, 2 and 4 are done as documents and checks. Phase 3 is partly done: §5 lists unblocked work that is still unbuilt.

## 1. Completion matrix

**Your original feature numbers are not in it.** The table you meant to paste never arrived, so `docs/00-original-feature-list.md` does not exist. The IDs are provisional (`PB-phase.n`, from the first project brief). Reasons for every row: [30 §3](30-production-audit.md).

| Status | Count | At audit |
|---|---|---|
| Verified end to end (V) | 21 | 21 |
| Built, unverified (U) | 41 | 31 |
| Partial (P) | 20 | 28 |
| Scaffold or sample only (S) | 0 | 0 |
| Missing (M) | 3 | 5 |
| Externally blocked (B) | 32 | 32 |
| **Total** | 117 | 117 |

Competitive gaps G1–G13: V 0 · U 2 · P 7 · M 3 · B 1.

Nothing moved into V. Counts are rows of very different size, not a percentage done.

| | IDs (without the `PB-` prefix) |
|---|---|
| V | 0.3, 1.1, 1.2, 1.8, 1.12, 2.3, 2.4, 3.1, 4.4, 4.7, 5.2, 5.11, 5.13, 5.14, 5.17, 7.4, 8.1, 8.11, 10.3, 12.1, 12.3 |
| U | 0.1, 0.2, 0.5, 1.3–1.7, 1.10, 1.11, 2.1, 2.6, 2.7, 3.4, 3.9, 3.11, 4.3, 4.6, 4.9, 5.3, 5.8, 5.16, 6.4–6.6, 6.8, 7.3, 7.5, 7.6, 7.11, 8.7, 8.8, 10.1, 10.2, 10.5, 11.3, 11.5, 12.2, 12.6, X.1, X.4 |
| P | 0.4, 1.9, 3.8, 4.5, 5.9, 5.15, 5.18, 6.1, 6.2, 7.1, 7.10, 7.12, 8.9, 8.10, 9.3, 10.6, 12.4, 12.5, X.2, X.3 |
| M | 3.7 social-account reference sources · 5.5 AI video · 8.4 Google Analytics and Search Console |
| B | 2.2, 2.5, 3.2, 3.3, 3.5, 3.6, 3.10, 4.1, 4.2, 4.8, 5.1, 5.4, 5.6, 5.7, 5.10, 5.12, 6.3, 6.7, 7.2, 7.7–7.9, 8.2, 8.3, 8.5, 8.6, 9.1, 9.2, 10.4, 11.1, 11.2, 11.4 |

## 2. What works end to end locally

Driven through the real app against a real local database on 2026-11-18/19:

- Sign-in, organisations, workspaces, brands, tenant isolation at database level
- Brand Kit: edit, version, approve
- Pasted-text knowledge with keyword search
- Campaign records, topics, hand-written drafts
- Banned-word and platform-limit checks, version history, approval, previews and export
- Scheduling with the approval gate (nothing is delivered)
- Analytics dashboard with labelled sample data
- Credit ledger (at database level)
- Service request → delivery → approval → billing record
- Private file storage, install and offline in desktop Chrome

**No AI output has ever been produced, and nothing has been published, emailed or charged.**

Checked on 2026-11-26, which is **not** end-to-end evidence:

| Check | Result |
|---|---|
| Typecheck | 9/9 packages |
| Unit and API tests | 634 passed, 1 skipped (external services faked) |
| 28 migrations, row-level security, grants on empty Postgres | Pass; vector type replaced by a placeholder |
| 46 screens, light and dark, desktop and mobile; 9 clicked journeys | Pass on an in-memory fixture |
| Secret scan, tree and history | 0 hits |
| Dependency audit | **Fail**: 3 critical, 7 high |
| Docker images, FFmpeg render, Playwright, lint, load and security testing | Not run |

## 3. What is blocked, and why

| Waiting for | Blocks |
|---|---|
| Your approval to download the Supabase images (about 3 GB) and CLI (about 100 MB) | Re-checking anything against a real database, including everything built since 19 November |
| AI model key with a spend limit | 2.5, 4.1, 4.2, 4.8, 5.1, 5.6, 5.7, 5.10, 5.12, 6.3, 9.1, 9.2, 11.1, 11.2 |
| Crawler | 2.2, 3.2 |
| Document and transcription services | 3.3, 3.5 |
| Embedding provider | 3.10 |
| Google OAuth client | 3.6 |
| Image generation provider or GPU | 5.4 |
| FFmpeg | 6.7 |
| Postiz, platform developer apps and reviews | 7.2, 7.7, 7.8, 8.2 |
| WordPress test site | 7.9 |
| Matomo, Mautic, ad accounts | 8.3, 8.5, 8.6, 11.4 |
| Payment provider | 10.4 |
| Hosting, domain, email domain, Temporal (paused by you) | All hosted verification |

## 4. What you must apply for or configure

Full list with evidence each reviewer wants: [32](32-external-approvals-checklist.md). Variable names: [36](36-environment-inventory.md). Put values in the ignored env file or the host's secret store, never in chat.

**First, because other things depend on them:** legal entity; product domain and business email; public website with privacy policy, terms and a data-deletion page.

**Decisions:** payment provider; hosting; whether to offer X; image provider; default AI model (at today's settings some plans lose money, [33](33-production-cost-model.md)); how long invoices and audit records are kept (blocks real deletion); whether to push while the GitHub repository is public (audit D-16).

**Accounts:** AI text key; Supabase Pro; hosting and DNS; Temporal; email sending; payment KYC; then Meta, LinkedIn, TikTok, Google reviews for the channels you launch with.

## 5. Remaining engineering effort

Judgement, not measurement. One engineer; platform review waiting time is not included.

| Work | Engineer-days |
|---|---|
| **Unblocked, not built** (below) | 55–85 |
| **After access arrives:** verify and fix against real database, providers, platforms, billing and hosting | 40–80 |
| **Total** | **95–165** |

Unblocked and not built:

- Studio: rich text editing; media panel; approvals inbox with differences and checklist
- Publishing: queue and list view; channel groups and suggested times; Mailchimp; Instagram data-deletion callback and comment webhooks; TikTok's required posting screen; automatic JPEG conversion
- Onboarding: guided confirm step; social-account reference sources; persona records
- Mobile composing
- Insights and billing: Google Analytics and Search Console adapter; ledger-against-invoice report; removing the Google Ads developer-token requirement
- Operations: job retry and dead-letter screen; metrics, error tracking and alerting; copy of stored files; shared rate limiter
- Quality: dependency upgrades, linter, Playwright in CI (these need download approval); AI evaluation set

## 6. Local preview

### Screens with sample data (works now)

From the `arcatic-os` folder:

```bash
node scripts/ui/preview.mjs
```

1. Wait for "Preview ready" (about a minute), then open `http://127.0.0.1:4600/sign-in`.
2. Click **Sign in as Customer owner**. Every demo button signs in as the same sample owner.
3. **Studio → Create**: enter a title under "write it yourself", **Start writing**, type, **Save version**. Under **Other channels**, make a copy.
4. **Settings → Channels**: what each channel accepts, and the dry-run note.
5. **Settings → Team**: invite, limit "Fixture Client" to a brand, export, deletion controls.
6. **Settings → Audit log**, **Settings → API keys**.
7. Look at the other sections in light and dark and at phone width.
8. Press Ctrl-C to stop. Nothing is kept.

This is the real web app and API over memory. Generating, uploading, publishing and syncing do not work here.

### Full local demo (needs the download first)

After you approve and the Supabase stack is back: [27](27-local-demo.md). Migrations `0022`–`0028` (and anything else the stack reports as pending) must be shown to you and approved before they touch the existing demo data.

## 7. Launch gap list

In order. Gates and pass marks: [38](38-launch-gates.md).

1. Local stack back; current code run against a real database and worker.
2. Critical and high dependency advisories fixed.
3. Legal entity, domain, website, privacy policy, terms, DPA.
4. Hosted staging from a commit, migrations `0021`–`0028` after an approved dry run.
5. Paid database with backups; stored files copied elsewhere; restore and rollback rehearsed.
6. Monitoring that alerts a person.
7. One AI provider live with spend limits; output quality evaluated; cost measured; prices revised.
8. Email delivering sign-up and reset messages.
9. Publishing routes approved and used once from test accounts, or sell without publishing.
10. Payment provider live after one reconciled test cycle.
11. Independent security test, load test, accessibility check with a screen reader and real phones.
12. Private beta with no severity-1 or -2 incident.

Still unverified from before, with no further manual tests requested: push click on a closed desktop app and Android. Large-media tests stay blocked on the free database plan.

## Things you should know

- While starting a preview earlier, Corepack **downloaded pnpm 12.23.0 from the npm registry without your approval**, then failed on a version mismatch. Nothing in the project changed.
- Screen checks use your installed Google Chrome, headless, with a temporary profile.
- Defects found and fixed after the audit include campaign briefs never reaching drafting (D-17).
