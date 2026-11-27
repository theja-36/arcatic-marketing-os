# 39 — Programme report

2026-11-26. Branch `production-completion`, local commits only, nothing pushed or deployed.

**Status: not launch ready. Not hosted-staging verified.** "Local verified" covers only the 24 capabilities marked V below. The current code was run against a real local database, API and worker on 2026-11-26; that run did not cover every V row (some rest on runs of 2026-11-18/19).

**The programme is not finished.** Phases 1, 2 and 4 are done as documents and checks. Phase 3 is partly done: §5 lists unblocked work that is still unbuilt.

## 1. Completion matrix

**Your original feature numbers are not in it.** The table you meant to paste never arrived, so `docs/00-original-feature-list.md` does not exist. The IDs are provisional (`PB-phase.n`, from the first project brief). Reasons for every row: [30 §3](30-production-audit.md).

| Status | Count | At audit |
|---|---|---|
| Verified end to end (V) | 29 | 21 |
| Built, unverified (U) | 34 | 31 |
| Partial (P) | 20 | 28 |
| Scaffold or sample only (S) | 0 | 0 |
| Missing (M) | 3 | 5 |
| Externally blocked (B) | 31 | 32 |
| **Total** | 117 | 117 |

Competitive gaps G1–G13: V 1 · U 2 · P 7 · M 2 · B 1.

New in V: 1.4 (roles and brand access), 1.5 (audit log), 7.11 (publishing dry run), 6.4–6.8 (video editor and render, on this Mac only). Counts are rows of very different size, not a percentage done.

| | IDs (without the `PB-` prefix) |
|---|---|
| V | 0.3, 1.1, 1.2, 1.4, 1.5, 1.8, 1.12, 2.3, 2.4, 3.1, 4.4, 4.7, 5.2, 5.11, 5.13, 5.14, 5.17, 6.4–6.8, 7.4, 7.11, 8.1, 8.11, 10.3, 12.1, 12.3 |
| U | 0.1, 0.2, 0.5, 1.3, 1.6, 1.7, 1.10, 1.11, 2.1, 2.6, 2.7, 3.4, 3.9, 3.11, 4.3, 4.6, 4.9, 5.3, 5.8, 5.16, 7.3, 7.5, 7.6, 8.7, 8.8, 10.1, 10.2, 10.5, 11.3, 11.5, 12.2, 12.6, X.1, X.4 |
| P | 0.4, 1.9, 3.8, 4.5, 5.9, 5.15, 5.18, 6.1, 6.2, 7.1, 7.10, 7.12, 8.9, 8.10, 9.3, 10.6, 12.4, 12.5, X.2, X.3 |
| M | 3.7 social-account reference sources · 5.5 AI video · 8.4 Google Analytics and Search Console |
| B | 2.2, 2.5, 3.2, 3.3, 3.5, 3.6, 3.10, 4.1, 4.2, 4.8, 5.1, 5.4, 5.6, 5.7, 5.10, 5.12, 6.3, 7.2, 7.7–7.9, 8.2, 8.3, 8.5, 8.6, 9.1, 9.2, 10.4, 11.1, 11.2, 11.4 |

## 2. What works end to end locally

Driven through the real app against a real local database. **Re-run on 2026-11-26** unless marked otherwise:

- Sign-in, organisations, workspaces, brands, roles, per-brand access, tenant isolation at database level
- Brand Kit (seeded and approved), pasted-text knowledge, campaigns, topics, hand-written drafts
- Banned-word and platform-limit checks, versions, approval, previews, export, a linked copy per channel
- A review inbox: what was submitted, what changed since the last decision (text, design and files), its checklist, and the decision
- Scheduling with the approval gate, and a **publishing dry run through the real worker** (against a stand-in for Postiz; nothing sent)
- A publishing queue: upcoming, needs attention and done, with reschedule, turn off, retry and cancel (retry clicked only on the fixture)
- Community: manual import, reply drafts, saved replies
- Audit log, workspace and personal export, deletion scheduling and cancelling, account deletion
- Service request flow, private file storage, analytics screens with labelled sample data
- Vector and hybrid knowledge search (made-up vectors, no embedding model)

From 2026-11-18/19 and not repeated: install and offline in desktop Chrome, the full billing loop.

**No AI output has ever been produced, and nothing has been published, emailed or charged.**

| Check on 2026-11-26 | Result |
|---|---|
| Typecheck | 9/9 packages |
| Unit and API tests | 704 passed, 1 skipped (external services faked). The skipped render test passes against the installed FFmpeg |
| 29 migrations, row-level security, grants, real pgvector | Pass on a real Supabase database; migration `0030` applied there afterwards, and all 30 pass the throwaway-database check |
| Real-stack journeys | 45/45 and 57/57 |
| 16 clicked journeys on an in-memory fixture | 16/16 |
| Secret scan, tree and history | 0 hits (849 files and history; own scanner) |
| Dependency audit | **Pass**: 0 critical, 0 high, 1 moderate (was 3 critical, 7 high) |
| 46 screens on the in-memory fixture, production web build | Pass |
| Video and audio with FFmpeg 9.1 on the real local stack: upload, playback, render, review, approval | Pass for what was tried; three faults found and fixed (D-26 to D-28, `docs/evidence/local-ffmpeg/20261126.md`) |
| Video editor controls, every export size, one video scheduled in dry run | Pass for what was tried; four faults found and fixed (D-29 to D-32, `docs/evidence/local-ffmpeg/20261126-editor.md`) |
| Temporal schedules, Docker images, Playwright, lint, load and security testing | Not run |

**Found by the real-database run and fixed:** on a Supabase database with its older default privileges, visitor and signed-in roles held more table permissions than intended, including `TRUNCATE` (D-19, migration `0029`). Row-level security still hid the rows. The earlier throwaway-database check did not model this; it does now.

## 3. What is blocked, and why

| Waiting for | Blocks |
|---|---|
| AI model key with a spend limit | 2.5, 4.1, 4.2, 4.8, 5.1, 5.6, 5.7, 5.10, 5.12, 6.3, 9.1, 9.2, 11.1, 11.2 |
| Crawler | 2.2, 3.2 |
| Document and transcription services | 3.3, 3.5 |
| Embedding provider | 3.10 |
| Google OAuth client | 3.6 |
| Image generation provider or GPU | 5.4 |
| Postiz, platform developer apps and reviews | 7.2, 7.7, 7.8, 8.2 |
| WordPress test site | 7.9 |
| Matomo, Mautic, ad accounts | 8.3, 8.5, 8.6, 11.4 |
| Payment provider | 10.4 |
| Hosting, domain, email domain, Temporal (paused by you) | All hosted verification; Temporal schedules |
| Your approval to apply `0022`–`0030` | Using your original demo data with the current code |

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
| **After access arrives:** verify and fix against providers, platforms, billing and hosting | 40–80 |
| **Total** | **95–165** |

Unblocked and not built:

- Studio: images inside long-form text; video playback in the library picker; video editor: show "Send to content" messages next to that button, clear out unused text pictures; try footage from a phone
- Publishing: queue reordering and shuffling, recurring posts and other scheduling modes; channel groups and suggested times; Mailchimp; Instagram data-deletion callback and comment webhooks; TikTok's required posting screen; JPEG conversion at publish time (Instagram drafts have a button that makes a JPEG copy instead)
- Onboarding: guided confirm step; social-account reference sources; persona records
- Mobile: editing existing drafts, more than one channel per draft (a phone composer was built on 2026-11-27; see the checkpoint)
- Insights and billing: Google Analytics and Search Console adapter; ledger-against-invoice report; removing the Google Ads developer-token requirement
- Operations: job retry and dead-letter screen; metrics, error tracking and alerting; copy of stored files; shared rate limiter
- Quality: linter, Playwright in CI (these need download approval); `@hono/node-server` 2.x (the one moderate advisory); AI evaluation set; the development-console warning (D-22)

## 6. Local preview

Free some disk space first: about 2 GB was left, and the web development server uses about 0.5 GB while running.

### Full local demo (real database)

Stop anything else using ports 54321–54324, 7233, 4000 and 3000. Run each long-running command in its own terminal tab.

From `.verify-stack` (next to `arcatic-os`):

```bash
../.tools/supabase-2.122.1/node_modules/.bin/supabase start -x edge-runtime,studio,postgres-meta,vector,logflare,imgproxy,supavisor
```

Temporal test server (a cached binary; if the system has cleared it, running `pnpm test` fetches it again, which is a download):

```bash
"$TMPDIR/temporal-test-server-sdk-typescript-1.26.0" 7233
```

From `arcatic-os`:

```bash
cd apps/api && pnpm exec tsx --env-file=../../.env src/server.ts
```

```bash
cd apps/worker && pnpm exec tsx --env-file=../../.env src/main.ts
```

```bash
cd apps/web && pnpm exec next dev -p 3000
```

Then open `http://localhost:3000/sign-in`:

1. **Sign in as Customer owner.** The strip at the top says it is sample data.
2. **Studio → Content**: open a draft, edit, **Save version**; under **Other channels**, make a copy.
3. **Sign in as Editor**, submit for approval; **as Reviewer**, open **Studio → Review**, send it back with a comment; change it as Editor and resubmit; as Reviewer see what changed and approve.
4. **Settings → Team**: limit the editor to a brand. **Settings → Audit log**: see who did it.
5. **Settings → Channels**: what each channel accepts. Publishing is not configured here.
   **Calendar → Queue**: **Done** lists the dry runs and cancelled posts left by the checks. No channel is connected, so nothing new can be scheduled.
6. **Community**, **Insights** (sample figures), **Services**.

When finished, press Ctrl-C in each tab and stop the database from `.verify-stack` with the same CLI and `stop`. Data is kept, including the extra drafts and entries left by today's checks.

### Screens only (no database)

```bash
node scripts/ui/preview.mjs
```

Wait for "Preview ready", open `http://127.0.0.1:4600/sign-in`. This is the real web app over memory; nothing is kept and it is not proof that features work.

## 7. Launch gap list

In order. Gates and pass marks: [38](38-launch-gates.md).

1. Legal entity, domain, website, privacy policy, terms, DPA.
2. Hosted staging from a commit, migrations `0021`–`0030` after an approved dry run.
3. Paid database with backups; stored files copied elsewhere; restore and rollback rehearsed.
4. Monitoring that alerts a person; Temporal schedules proven on a real Temporal service.
5. One AI provider live with spend limits; output quality evaluated; cost measured; prices revised.
6. Email delivering sign-up and reset messages.
7. Publishing routes approved and used once from test accounts, or sell without publishing.
8. Payment provider live after one reconciled test cycle.
9. A video render proven inside the worker image on hosting (so far only on this Mac), or video editing left out.
10. Independent security test, load test, accessibility check with a screen reader and real phones.
11. Private beta with no severity-1 or -2 incident.

Still unverified from before, with no further manual tests requested: push click on a closed desktop app and Android. Large-media tests stay blocked on the free database plan.

## Checkpoint 2026-11-27

Done, committed locally:

- Video editor pass: Telugu text, image and logo overlays, trim, split, reorder and audio replace checked in the browser against real renders; render errors now show beside the Render button ([evidence](evidence/local-ffmpeg/20261126-editor.md)). Word wrapping for long words and the "Send to content" message position are covered by code and a test only.
- [00](00-original-feature-list.md) created. **Your feature table has not arrived**, so nothing is mapped to your numbers.
- AI adapters (tests only, **no real or paid call made**): text, embeddings and images can use Anthropic or an OpenAI-compatible service; without one the screens say so and the work is refused before anything is saved or any credit held.

- Website details without AI: **Brand Kit → Read details from your website**. Browser-checked with a made-up site served from memory; one real read of `example.com`. Not tried on real business websites, and saving the ticked items was not clicked through. Finishing the set-up wizard with a website now opens this reader, and found contact details are added to the website you typed instead of being offered as a replacement. That hand-over was browser-checked with the wizard's saves answered in the browser, so the demo's stored answers and Brand Kit stayed as they were. The AI analysis still needs a crawler plus a model.

- Campaign builder: **Campaigns → New campaign**, four steps ending in a dated list of posts; also from a strategy brief that has no campaign yet. Browser-checked against the local database with made-up data that was removed afterwards: create by hand (Telugu title kept), create from a brief, duplicate refused, phone width. The check found and fixed three faults (email posts given to Instagram, a set-up link that could only fail, topics not linked to their strategy; the last is covered by a test only).

Not done: no browser look at the new notices beyond the strategy screen; no real provider has answered any of the new adapters; image models for an image API must be added to `ai_models` by you.

- Rich text: Tiptap 3.35.0 installed with your approval (51 packages, all MIT, 10.6 MB; [31](31-integration-readiness.md) §17). Bold, italic and links in the running text of long-form drafts, stored as light Markdown in the same blocks, so no database change. The previews and the article/email HTML show the formatting; text files, search, brand checks and social posts use the words without the signs. Browser-checked on a throwaway blog draft (removed afterwards): Telugu with a suffix joined to a formatted word, toolbar bold, italic and link, save, reload, preview, phone width. Production web build passes. Not tried: a real Telugu keyboard, typing key by key, pasting from Word or Google Docs, Safari or Firefox, a real article or email delivery (HTML covered by tests only).
  - Limits: the review "what changed" view shows the signs (`**`) as typed; a pair of asterisks pasted into a long-form paragraph reads as formatting; social posts stay plain on purpose.

- Phone composer: **/m → Create → Write it yourself** (for example `http://localhost:3000/m/<workspace id>?tab=create`). Browser-checked at phone width against the local database, API and worker with the stub LinkedIn account, dry-run: write (Telugu kept), attach from the library, save, the brand's required-disclaimer rule blocked sending until fixed, send for approval, schedule. The test post was removed. Not tried: camera/file upload from this screen, the queue option, a real phone.

Next: remaining original-scope gaps. These wait on your feature table for numbering.

## Things you should know

- **The design editor was placing layers wrongly** (audit D-23, now fixed): text, shapes and pictures sat up and left of where the design puts them, and exported images came out the same way. Re-export any image made with it before 2026-11-26.
- **Disk space is very low.** About 7.5 GB was free before today's download and about 2 GB after; it fell to 0.6 GB while the web app compiled every page. I removed the web app's build caches (`apps/web/.next`, `.next-uitest`), which rebuild by themselves. No Docker volumes or other projects were touched. Later the same day it fell to **0.4 GB** during a browser check, with about 18 GB of macOS swap in use; the local API server stopped around then (no error in its log, so the cause is not confirmed). I stopped everything the check had started.
- The download was **larger than the estimate**: the database images take about 4.1 GB on disk (I said about 3 GB), plus 128 MB for the command-line tool.
- While starting a preview earlier, Corepack **downloaded pnpm 12.23.0 from the npm registry without your approval**, then failed on a version mismatch. Nothing in the project changed.
- The demo's Strategy screen lists nine "failed" strategies dated 2026-11-26, from runs with no AI model before refusals stopped saving records. They are left in place.
- The demo's media library holds test files from the video editor checks (titles starting `[CHECK]`, `check-`, and four early `video-text-o1.png` pictures saved before such pictures were hidden). They show in the pickers; nothing was deleted.
- Screen checks use your installed Google Chrome, headless, with a temporary profile.
- Dependency upgrade (you approved the download): `nodemailer` 10, `vitest` 4, `vite` 7, patched `postcss`. Afterwards typecheck, tests, production web build, screen checks, real-database journeys and one local email passed. **The Docker images were not rebuilt with it and CI has not run** (not pushed).
- Some screens waited about 20 seconds for data on their first visit to the development server; repeat visits took about 2 seconds. Cause not established; a production build was not measured.
