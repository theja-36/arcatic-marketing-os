# 30 — Production audit

Audit date: 2026-11-26. Branch: `production-completion` (local, not pushed). Baseline commit: `00f13e1`.

## 0. Read this first

1. **The original feature table has not been received.** `docs/00-original-feature-list.md` does not exist and the programme message did not contain the table. Nothing has been invented. §3 uses **provisional IDs `PB-<phase>.<n>`** taken line by line from the original project brief (the first message of 2026-11-17). These are *not* your feature numbers. When the table is pasted into `docs/00-original-feature-list.md`, each of your numbers will be mapped to these rows and any item with no row will be added.
2. **A page, route, table or passing unit test is not counted as a verified feature.**
3. **The local database stack could not be started during Phase 1.** The Supabase containers and images are no longer present in Docker (the data volumes `supabase_db_arcatic-os` and `supabase_storage_arcatic-os` still exist). Re-downloading them needs approval. So no database, RLS, journey, API-with-database or browser check was re-run on this date. Statuses marked **V** rely on recorded runs from 2026-11-18/19 and say so.

   **Update, later the same day:** the download was approved and the current code was run against a real database, API and worker. Results are in §1.1 and §2.3; §1 above them describes the state at audit time.

### Status codes

| Code | Meaning |
|---|---|
| **V** | Verified end to end: driven through the real API/UI against a real database, with recorded evidence |
| **U** | Implemented, unverified: code looks complete enough to use, never driven end to end |
| **P** | Partial: a meaningful part of the capability is not built |
| **S** | Scaffold, mock or sample only |
| **M** | Missing |
| **B** | Externally blocked: cannot be verified or finished without credentials, hosting, a device or an approval (the note says how much code exists) |

Evidence keys: **J** = `docs/evidence/local-journey/20261119141435.md` (33/33, 2026-11-19) · **E2E** = `docs/evidence/phase12/local-staging-20261118105925/` (98 checks, 2026-11-18) · **RLS-n** = section n of `supabase/tests/smoke/10_rls_smoke.sql` (database only; all sections passed on a real Supabase database on 2026-11-26) · **UT** = unit/API tests run today with fakes · **J2** = `docs/evidence/local-journey/20261126175333.md` (31/31, 2026-11-26) · **PR** = `docs/evidence/local-programme/20261126175448.md` (40/40, 2026-11-26).

## 1. Checks run today

| Check | Result | Detail |
|---|---|---|
| Typecheck (`pnpm typecheck`) | **Pass** | 9/9 packages. `scripts/` is not covered by any tsconfig |
| Lint (`pnpm lint`) | **Not configured** | No package defines a `lint` script; the command succeeds having run nothing |
| Unit + API tests (`pnpm test`) | **Pass, 1 skipped** | core 217, api 148, jobs (pass, 1 Docker/FFmpeg test skipped), ai 38, integrations 37, web 18, database 10. External services are faked |
| Production web build | **Pass** | Next warns it inferred the workspace root (another lockfile above the repo) |
| Python ads sidecar | **Partly run** | `test_normalize` 3/3, `test_build` 7/7 pass. `test_sdk` 2 errors: `google-ads` / `facebook-business` not installed locally (environment, not run) |
| Shell script syntax | Pass | `bash -n scripts/staging/*.sh` |
| Compose files | Pass with dummy values | `docker compose config` |
| Secret scan (tree + full git history) | **Pass** | Own scanner (token shapes + literal local secret values, never printed). gitleaks/trufflehog are not installed. Two earlier hits were false positives (an inline comment; a Docker-internal example URL) |
| Dependency audit (`pnpm audit`) | **Fail** | 3 critical, 7 high, 28 moderate, 2 low (§5) |
| Migration consistency | Static only | 21 files, ordered, no duplicate numbers; row-level security is enabled on all tables (loop in 0006 plus explicit statements later). **Not applied to a fresh database today.** Hosted staging is at 20; 0021 is local only |
| Database / RLS smoke | **Not run** | See §0.3 |
| Journey / demo verify / browser review | **Not run** | See §0.3 |
| Docker image builds | **Not run** | Base images would need downloading |
| FFmpeg render | **Not run** | `ffmpeg` is not installed on this machine |
| Load, penetration, accessibility, restore drills | **Never run** | |

### 1.1 Latest results (end of 2026-11-26)

| Check | Result |
|---|---|
| Typecheck | Pass, 9/9 |
| Unit + API tests | Pass: core 263, api 231, jobs 94 (1 skipped), ai 41, integrations 37, web 28, database 10 |
| Migrations on a real Supabase database (PostgreSQL 17, pgvector 0.8.2) | Pass: 29 migrations, then `0030` (posting times) applied on top |
| Row-level security smoke (sections 1–29) and grants, on that database | Pass, after D-19 was fixed (grants failed before); run before `0030` |
| Vector and hybrid knowledge search with real pgvector | Pass (`supabase/tests/real/30_vector_search.sql`) |
| `scripts/local/db-check.sh` (throwaway Postgres) | Pass with all 30 migrations (plain Postgres, vector replaced by a placeholder); also checks a database with Supabase's older default privileges |
| Demo seed and `demo:verify` through the real API, worker and web app | Pass: every listed page and API read |
| Real journeys | `demo:journey` 45/45 (`docs/evidence/local-journey/20261126210814.md`), `demo:programme` 57/57 including posting times and the queue (`docs/evidence/local-programme/20261126210822.md`) |
| Built-in browser on the real stack | Sign-in, Team, Audit log, Channels, content editor, one channel copy by click; review inbox (comparison, checklist, one approval by click; a design before and after, and the files, viewed); publishing queue (reschedule, turn off, cancel by click); a draft with two attached library images (thumbnails, preview and the format warning viewed; adding files by click only on the fixture); two PNGs turned into JPEG copies from real storage and saved (the saved files read back as JPEG); an image uploaded and attached from inside a draft; a video upload through real storage ending in the “FFmpeg isn't available” notice; that test clip, then marked ready by hand in the local database, played in the draft |
| Video and audio with FFmpeg 9.1 on the real stack | Uploads processed and played, a damaged file refused, a preview and a final render, then sent to a draft, reviewed and approved. Found D-26 to D-28 (`docs/evidence/local-ffmpeg/20261126.md`). The worker image's own FFmpeg was not run |
| Video editor controls and renders | Trim, split, reorder, overlays including Telugu, audio and format change checked by pixels and tones, every export size by its dimensions; one video scheduled in dry run. Found D-29 to D-32 (`docs/evidence/local-ffmpeg/20261126-editor.md`) |
| Screen checks on the fixture | 46 routes and 16/16 journeys, with draft attachments, uploads and video playback, JPEG copies and posting times (includes a production web build). The posting-times editor and “Add to queue” have been seen only here, not on the real stack |
| Secret scan, tree and history | 0 hits (849 files and history; own scanner) |
| Dependency audit | **Pass at high level**: 0 critical, 0 high, 1 moderate (§5). Before the upgrade: 3 critical, 7 high, 28 moderate, 2 low |
| Email library after the upgrade | One message caught by the local mail catcher through the app's mailer; a recipient off the allow-list was refused. No external email |
| Hosted anything, any AI, social, payment or email provider | **Not run** |

## 2. Severity-ranked defects

"Confirmed" = reproduced by running code. "Code review" = read in source, not yet reproduced.

| ID | Sev | Defect | How established |
|---|---|---|---|
| D-01 | **Critical** | SSRF guard bypass. `assertSafeUrl` allows IPv4-mapped (`::ffff:127.0.0.1`, `::ffff:169.254.169.254`), IPv4-compatible (`::127.0.0.1`), 6to4 (`2002:7f00:1::`), site-local (`fec0::/10`) literals and trailing-dot internal names (`metadata.google.internal.`). Reaches image import, crawl seeds, SEO fetches, brand analysis, and user-supplied Postiz/Mautic/Matomo/WordPress URLs | Confirmed offline |
| D-02 | **High** | An admin (user or admin-role API key) can demote, suspend or remove an **owner** while another owner exists. The database trigger checks only the *new* role and only on role changes; the API checks only the new role | Code review |
| D-03 | **High** | Brand restriction is not enforced by the API. `workspaceContext` discards `brandRestricted` and per-brand roles; routes that write with the service role (e.g. community import, replies, projects) authorise on the workspace role only, so a restricted member can write into a brand they cannot see | Code review |
| D-04 | **High** | No rate limiting or abuse controls anywhere in the API (auth, API keys, uploads, job starts, webhooks, public push receipt) and no request-body size limit | Code review |
| D-05 | **High** | No privacy data export or account/workspace deletion. Brand delete is soft and a code comment promises a purge job that does not exist | Code review |
| D-06 | **High** | Vulnerable dependencies, including runtime `nodemailer` (several high) | `pnpm audit` |
| D-07 | Medium | Web app sends no Content-Security-Policy, frame, referrer or HSTS headers | Code review |
| D-08 | Medium | No web error, not-found or loading boundaries (`error.tsx` etc.): a render error shows the framework default | Code review |
| D-09 | Medium | No recovery for stuck jobs: a job whose workflow never runs or dies outside its handler stays `queued`/`running`; no dead-letter view or retry action. Stale credit holds are expired only by a Temporal schedule, which the local server cannot run | Code review |
| D-10 | Medium | Uploads accept any MIME type and are not content-checked; the `service-files` bucket has no size limit | Code review |
| D-11 | Medium | Worker has no health check; API has no access log, metrics or error tracking; logs are bare `console` JSON | Code review |
| D-12 | Medium | CI runs typecheck, tests and one SQL smoke file only: no build, audit, secret scan, lint or grant checks; triggers on `main` and PRs only | Code review |
| D-13 | Low | No linter or formatter configured | Check run |
| D-14 | Low | `x-request-id` is echoed and logged without length or character limits | Code review |
| D-15 | Low | Invitation links are returned to the inviter; no invitation email is sent | Code review |
| D-16 | Info | The GitHub repository `theja-36/arcatic-os` is **public**. Pushed files reveal a shared Coolify/Traefik host (no hostname or IP). Four older local commits not yet pushed include the staging domain and a server IP (`docs/26`). Decide before pushing | `gh repo view`, grep |
| D-17 | **High** | A campaign brief's audience, offer, key message and references were never passed to drafting. **Fixed** (tests) | Found while adding media references |
| D-18 | Low | The shared card component overrode smaller padding that screens asked for. **Fixed** (screens rechecked) | Seen in screenshots |
| D-19 | Medium | On a Supabase database with its older default privileges (every local stack), anonymous visitors held table privileges on 70+ tables, and visitors and signed-in users held `TRUNCATE`, which row-level security does not cover. No policy let a visitor read rows and the REST API offers no truncate, so no way to exploit it was found. **Fixed** by migration `0029`; applied only to the test database | Grants check on a real database |
| D-20 | Low | Settings → Channels said publishing was "not set up" and "No accounts yet" while its data was still loading or had failed. **Fixed** (typecheck; fixture journeys) | Seen in the browser |
| D-21 | Low | The editor showed internal channel keys ("Gbp", "Tiktok", "linkedin version"). **Fixed** (seen in the browser) | Seen in the browser |
| D-22 | Low | The development console reports a missing list `key` in the workspace layout. **Open**; cause not found | Browser console |
| D-23 | High | The design editor drew every layer from its centre while designs are measured from the top-left corner (a Fabric 7 default), so text, shapes and pictures sat half a box up and left, partly off the canvas, and exported images were wrong the same way. **Fixed**. Images exported before the fix should be exported again, and a text box dragged in the editor before it may have a shifted position saved | Seen in the browser; a pixel check in the fixture journeys fails with the old setting |
| D-24 | Low | Saving a text edit did not copy the draft's list of attached files to the new version. **Fixed** | Code review; API test |
| D-25 | Medium | AI rewrites, translations, copies to another channel and restores of an earlier version did not carry the draft's attached files. **Fixed**: each keeps them; a restore brings back the files that version had | API and activity tests; copy and restore on the real stack. The AI rewrite and translation paths are tested with a fake model only |
| D-26 | Medium | A video sent to content without a caption had no text box, so the draft could never be completed. **Fixed**: Caption and Hashtags boxes are always made, and a stuck draft offers “Add caption” | Seen in the browser; API test |
| D-27 | Medium | A saved draft with every box blank and no attached file or design passed the checklist, so it could be submitted empty. **Fixed** | API test (found while fixing D-26) |
| D-28 | High | Sending a rendered video to content ignored the Brand Kit's banned words and required disclaimers, and approval relies on that check. **Fixed** | Code review during the real run; API test; disclaimer seen in the browser |
| D-29 | High | A see-through shape rendered almost solid and drained the colour behind it, unlike the editor preview. **Fixed** | Seen in a render; pixel check in `scripts/verify-render.ts` |
| D-30 | Medium | Non-Latin text, or a format change, left Preview and Final disabled until the user pressed Save, with nothing saying so. **Fixed** | Seen in the browser; core test |
| D-31 | Medium | The video editor's number fields could not be cleared and retyped; typed digits were lost. **Fixed** | Seen in the browser, before and after |
| D-32 | Low | The videos list kept showing the format a project was created with. **Fixed** (projects saved before the fix correct themselves on their next save) | Database check; API test |

### 2.1 Fixes made after the audit (2026-11-26)

"Tests" means unit/API tests with fakes. **Nothing here has been run on hosting.**

**Database re-check (later on 2026-11-26, `sh scripts/local/db-check.sh`).** All 28 migrations apply to an empty Postgres, the RLS smoke test passes (sections 1–29) and the hosted-style grants check passes. The image available has no pgvector, so the vector type was replaced by a placeholder in a scratch copy: **vector search and its index are not checked**. Section 25 of the smoke test, added earlier with migration 0022, had a SQL error that would have failed CI; fixed. Every query the data export makes runs against the migrated schema.

| ID | State | What changed | Still open |
|---|---|---|---|
| D-01 | Fixed (tests) | IPv6 allow-list, trailing-dot names, extra reserved ranges | DNS rebinding between check and fetch |
| D-02 | Fixed (tests + RLS smoke) | API checks target rank; migration `0022` adds the database guard | Applying 0022 to the demo or hosted database needs your approval |
| D-03 | Fixed (tests) | Every brand route and `/generations` checks brand visibility and per-brand role | Re-checked on a real database for brand lists and content (PR 2a–2i); not every route |
| D-04 | Fixed (tests) | Per-principal, per-workspace and per-address limits; 2 MB body limit | Counters are per API process: needs a shared limiter before running several |
| D-05 | **Built, switched off by default** | Export (API + Team page). Owner schedules workspace deletion (7-day grace, cancellable); account deletion (refused for a sole owner); worker job removes files then rows for due workspaces and brands deleted 30+ days ago (`0026`, `purge.ts`; tests; RLS smoke §27 finds no rows left) | Does nothing until `DATA_PURGE_MODE=live`. Never run against real storage; Team page controls clicked in a browser against the fixture only (§2.2). Gaps below |
| D-06 | Fixed (audit, tests, build, local journeys) | `nodemailer` 10, `vitest` 4, `vite` 7, patched `postcss` | 1 moderate (`@hono/node-server`, §5); Docker images not rebuilt; CI has not run |
| D-07 | Fixed (production build checked) | CSP and security headers | CSP keeps `'unsafe-inline'` for scripts; signed-in pages checked only in the fixture build (§2.2, no console errors) |
| D-08 | Fixed (404 checked in browser) | Error, not-found and loading boundaries | Error boundary never triggered in a browser |
| D-09 | Fixed for generation jobs (tests) | Maintenance run closes jobs whose workflow is gone and releases holds | Campaign topic / repurpose output rows are not updated by it; no retry button; relies on the Temporal schedule |
| D-10 | Fixed (tests; `0023` applies) | Declared-type allow-list; delivered files checked by content; `service-files` size limit | No malware scanning |
| D-11 | Partly | Access log; worker health endpoint and Docker health check | Metrics, error tracking, alerting; image not rebuilt |
| D-12 | Partly | CI adds web build, dependency audit (fails on high or critical), Python tests | Secret scan, lint, grant checks; CI has not run (branch not pushed) |
| D-13 | **Open** | | Adding a linter needs a package download |
| D-14 | Fixed (tests) | Request ids restricted to safe characters, 100 max | |
| D-15 | Built (tests) | The invitation is emailed through the guarded mailer; the inviter still gets the link and is told whether an email went | No email has been delivered; needs a provider and domain |
| D-16 | Open | | Your decision before pushing |
| PB-7.11 | Added (tests, RLS smoke) | Publishing and ad spend are dry runs unless `PUBLISH_MODE` / `ADS_MODE` say `live` (migration `0024`) | Shown on Settings → Channels (fixture); never run with a real scheduler |
| PB-X.3 (cost) | Added (tests) | Tokens and estimated provider cost recorded per call (`ai_usage`, `0025`), summary at `/admin/ai-usage` | No real model call yet. Monthly spending limits (`0027`, tests) apply once `AI_MONTHLY_SPEND_LIMIT_USD` is set; they are a backstop that concurrent calls can slightly overshoot |
| PB-X.3 (adapters) | Added (tests), 2026-11-27 | OpenAI-compatible adapters for text, embeddings and images, chosen by environment variables; screens say when a provider is not configured; refused requests no longer leave records behind; repurposing was never checked for a text model (fixed) | No real or paid call made. Fixture responses only. Only the strategy screen's notice was looked at in a browser |
| PB-2.2 (no-AI read) | Added, 2026-11-27 | A built-in reader lists what a website states about the business (description, type, location, contacts, channels, logo, colours, fonts) with the page for each; the person ticks what goes into the Brand Kit. No crawler, model or credits | Browser check against the real database with a **made-up site served from memory**, plus one real read of `example.com` (nothing to find there). Not tried on real business sites; saving the ticked items was not clicked through (adding and discarding was). Pages built by JavaScript will show little. Does not replace the AI analysis, which still needs a crawler and a model |
| PB-4 (campaign builder) | Added, 2026-11-27 | Four steps (basics, message, channels, calendar) create one campaign with dated topics, by hand or filled in from a strategy brief. No AI or credits. Formats are matched to each channel; a brief that already has a campaign is not offered again and a second one is refused | Browser and local database check with hand-written data (removed afterwards). Local only. The topics' link to the strategy was added after that check and is covered by a test only. Building from a brief then activating the same strategy was read in code, not run |

**What deletion does and does not do.**

- Invoices and billing records are removed with the workspace. Whether tax law requires keeping them is a legal decision to make **before** `DATA_PURGE_MODE=live`.
- Audit entries are kept (action, record id, user id, time) with record contents and network details blanked. How long to keep even that is undecided.
- Provider cost records (`ai_usage`) are removed with the workspace, so operator totals for earlier periods shrink after a purge.
- Not removed: copies already held by providers (published posts, connected-account services, email and AI providers, model traces) and database backups.
- The workspace stays fully usable during the grace period, and no email announces the schedule (email is off).
- Account deletion leaves the person's email on any invitation row that was addressed to them.
- A deleted brand cannot be restored from the product, even inside its 30 days.

### 2.2 Screen and journey checks (2026-11-26, later)

Both use an installed Chrome, headless, with the real web app and real API routes over an **in-memory fixture** (one owner, one workspace, one brand). **They are not evidence that a feature works with a database, a worker or a provider**, so no status in §3 or §4 was raised on their strength.

| Check | Command | Result |
|---|---|---|
| Screens: 46 routes × desktop/mobile × light/dark, plus a failing and a slow server | `node scripts/ui/smoke.mjs` | 0 hard failures, no console errors. One flag: `/onboarding` shows no message when the server fails, which is expected (it loads nothing before you submit). Report and screenshots: `docs/evidence/ui/` |
| Journeys: hand-written draft → save → reload → export; copy a draft to another channel; send back and resubmit in the review inbox; retry and cancel posts in the publishing queue; review a changed design and its files; attach, reorder and remove images on a draft; upload a picture and a video from inside a draft and play the video in the draft and in review; make a JPEG copy of a PNG; set posting times and add a draft to the queue; add brand; invite; limit a teammate to a brand and read the audit log; API key create/revoke; schedule/cancel deletion; sole-owner refusal; mobile navigation | `node scripts/ui/journeys.mjs` | 16/16 pass (`docs/evidence/ui/journeys.json`) |

These are own scripts, not Playwright (installing it needs a download). Neither runs in CI.

**Found by these checks and fixed:** screens showed an empty state or nothing when the server failed; some light-theme text was below 4.5:1 contrast; unlabelled fields, missing headings/landmarks and touch targets under 24px; the mobile bottom bar left the current section off screen; Create said hand-writing was "always available" although it needs an approved Brand Kit; API-key errors were not shown; a blank Temporal address read as "Connected to".

**Still not checked:** screen readers, Safari/Firefox, real devices, drag and drop, the visual and video editors with real content, populated analytics/calendar/community screens beyond the earlier demo review.

### 2.3 Real-stack run (2026-11-26, after approval to download)

A **new, separate** Supabase project (`arcatic-verify`, outside the repository) held a fresh database with all 29 migrations. The existing demo volumes were backed up and never mounted. Temporal was the local test server; email, AI and social providers were not configured. Publishing used a **stand-in for Postiz on this machine**, in dry run: it received two read requests and no post or upload.

Not covered: Temporal schedules (the test server refused both, so billing, analytics and maintenance runs did not execute), real file deletion, invitations by email, API keys from an external client, video rendering (run later, see §1.1), any provider.

Observed once and not explained: on first visits to the development web server some screens waited about 20 seconds before requesting data; repeat visits took about 2 seconds. A production build against this stack was not measured.

## 3. Capability matrix (provisional IDs)

**Totals now (117 provisional rows):** V 29 · U 34 · P 20 · S 0 · M 3 · B 31. At audit time: V 21 · U 31 · P 28 · S 0 · M 5 · B 32. Three rows moved to **V** on the real-stack run of §2.3: PB-1.4, 1.5 and 7.11; the FFmpeg runs added PB-6.4 to 6.8 to **V**. These are counts of rows, not a percentage of completeness; rows differ greatly in size. Competitive gaps (13): V 1 · U 2 · P 7 · M 2 · B 1.

### Phase 0 — Audit and architecture
| ID | Capability | St | Evidence / reason |
|---|---|---|---|
| PB-0.1 | Repository inventory and per-repo record | U | `docs/00-repo-audit.md` (document, from 2026-11-17) |
| PB-0.2 | Architecture diagram and job/queue design | U | `docs/01-architecture.md` |
| PB-0.3 | Monorepo structure | V | Builds and typechecks today |
| PB-0.4 | Env vars, local Compose, staging/production strategy | P | `.env*.example`, compose files, `docs/08`, `25`; production strategy not exercised |
| PB-0.5 | Risk register | U | `docs/06` |

### Phase 1 — Platform foundation
| ID | Capability | St | Evidence / reason |
|---|---|---|---|
| PB-1.1 | Authentication (email link, session) | V | E2E, J sign real users in (password grant). Magic-link/reset on hosted: B |
| PB-1.2 | Organisations, workspaces, brands | V | RLS-1…6, J (existing data); organisation creation UI not re-driven |
| PB-1.3 | Users, invitations, member management | U | Invite (emailed when a provider exists), accept, roles, brand limits; D-02 fixed. No email ever delivered; screens driven on the fixture only |
| PB-1.4 | Roles and permissions, brand members | V | RLS-1…6, 29 and PR 2a–2i on a real database: owner limits a member to a brand, API and database both refuse the other brand. Per-brand role override has no screen |
| PB-1.5 | Audit logs | V | PR 5, 5b, 6b: entries listed and paged through the API, refused to an editor; screen seen in the browser |
| PB-1.6 | Settings | U | Workspace settings pages |
| PB-1.7 | API keys | U | UT; request limits added (D-04); never used by an external client |
| PB-1.8 | File storage (private, per-workspace) | V | E2E uploads deliverables to real local Storage; D-10 open |
| PB-1.9 | Background-job infrastructure | P | Idempotent start, progress, cancel; stuck generation jobs are now closed (D-09). Topic and repurpose rows are not repaired; no retry or dead-letter screen |
| PB-1.10 | Error handling | U | API envelope; web error, not-found and loading boundaries and failed-load notices added. Error boundary never triggered in a browser |
| PB-1.11 | Base design system | U | `docs/29`; 46 routes reviewed light/dark, desktop/mobile on the fixture. Not reviewed with real content on all screens |
| PB-1.12 | Database schema + RLS + pgvector | V | 29 migrations and RLS 1–29 on a real Supabase database, 2026-11-26; `0030` applied there afterwards and covered by `db-check.sh` |

### Phase 2 — Onboarding and brand intelligence
| ID | Capability | St | Evidence / reason |
|---|---|---|---|
| PB-2.1 | Onboarding questionnaire | U | Wizard page + API; not driven end to end |
| PB-2.2 | Website analysis (home/about/pricing/…) | B | Code + UT; needs AI model and Firecrawl |
| PB-2.3 | Brand Kit model (profile, ICP, offers, voice, visual, channel rules, languages) | V | RLS-10, seeded kit rendered; UT |
| PB-2.4 | Manual editing, versions, approval | V | RLS-10; approval atomicity |
| PB-2.5 | AI suggestions, confidence, source citations | B | Data model + UI fields; needs AI to produce them |
| PB-2.6 | Versioned Brand Context in every generation | U | Compiler + UT; no real model call ever made |
| PB-2.7 | Selective regeneration after brand change, preserving human edits | U | Lookup by fact dependency (RLS-15); never run with real generation |

### Phase 3 — Knowledge
| ID | Capability | St | Evidence / reason |
|---|---|---|---|
| PB-3.1 | Pasted text / notes | V | Demo seed ingests text through the worker; RLS-12 |
| PB-3.2 | URL and full-site crawl | B | Code + UT; Firecrawl |
| PB-3.3 | PDF/DOCX/HTML upload and parsing | B | Code + UT; Docling service not run (could run locally) |
| PB-3.4 | TXT/CSV ingestion | U | Native parsing code; not driven |
| PB-3.5 | Audio/video transcription | B | Code + UT; Whisper absent (FFmpeg is installed on this Mac) |
| PB-3.6 | Google Drive import | B | Code + UI; needs Google OAuth client and review |
| PB-3.7 | Social-account reference sources | M | Not built |
| PB-3.8 | Media library | P | Folders, upload, picker; tagging/search/replace not verified |
| PB-3.9 | External image URL import with security checks | U | Built; D-01 fixed (tests). DNS rebinding between check and fetch remains |
| PB-3.10 | Embeddings and semantic retrieval | B | Vector and hybrid search checked with real pgvector and made-up vectors; no embedding model run; keyword search works |
| PB-3.11 | Source metadata, permissions, freshness, tags, summary | U | Columns and UI; summaries need AI |

### Phase 4 — Strategy and campaigns
| ID | Capability | St | Evidence / reason |
|---|---|---|---|
| PB-4.1 | 90-day strategy generation | B | Code + UT with fake model |
| PB-4.2 | Weekly plans, themes, pillars, topics, channel mix, metrics generation | B | Same |
| PB-4.3 | Edit every generated field, revisions | U | RLS-13; editor not fully driven |
| PB-4.4 | Campaign records (dates, goals, audience, channels, frequency, types, volume, review window) | V | J cadence/references round-trip |
| PB-4.5 | Audience model (reusable personas) | P | Campaigns pick Brand Kit audiences or free text, and the text now reaches drafting (D-17). No separate persona records |
| PB-4.6 | Campaign media references | U | Up to 4 reference images per campaign: saving and refusal of foreign images driven (PR 3, 3b). Passing them to drafting is tested with fakes only; no real model |
| PB-4.7 | Topic planning and manual drafting | V | J |
| PB-4.8 | Scheduled/automatic and immediate generation | B | Runner workflow + UT; needs AI and a real Temporal server |
| PB-4.9 | Concurrent campaigns, pause/resume/cancel | U | RLS-14, in-process Temporal tests |

### Phase 5 — Content engine
| ID | Capability | St | Evidence / reason |
|---|---|---|---|
| PB-5.1 | Social posts, captions, carousels, stories, threads, scripts, ads, email, blog generation | B | 24 content types defined; UT with fake model |
| PB-5.2 | Hand-written drafting for text types | V | J. Needs an approved Brand Kit version (the Create screen says so) |
| PB-5.3 | Static visual posts (Fabric.js canvas, templates, export) | U | `VisualEditor`; layers were mispositioned (D-23, fixed); drawn read-only in the review inbox on the real stack; editing and export not driven |
| PB-5.4 | AI images, product photos, profile/banner/thumbnail assets | B | ComfyUI client + UT; needs GPU and licensed model |
| PB-5.5 | AI video | M | Only timeline editing of uploaded media; no generative video |
| PB-5.6 | Multilingual (incl. Telugu) generation and translation | B | 8 languages configured; never run against a model |
| PB-5.7 | Brand context + knowledge retrieval injection | B | Code + UT |
| PB-5.8 | Model selection, prompt templates, structured output | U | Tiers/templates + UT; no real call |
| PB-5.9 | Human editing | P | Block editor; bold, italic and links in long-form running text (blog, email, newsletter, press release, case study, landing page, document), browser-checked locally. Lists and headings are separate blocks. No images inside text |
| PB-5.10 | AI improve / tone / simplify / rewrite / expand | B | 7 transforms in code |
| PB-5.11 | Banned-word and platform-limit enforcement (deterministic) | V | J |
| PB-5.12 | Regeneration with focus, bulk regeneration | B | Code + UT |
| PB-5.13 | Version history | V | RLS-8,11; J |
| PB-5.14 | Approval workflow | V | J submit, send back, resubmit, compare, approve, role 403; RLS; review inbox seen in the browser |
| PB-5.15 | Credit cost preview, reservation, settlement | P | Ledger V at database level (RLS-7); never exercised by a real generation |
| PB-5.16 | Full provenance (prompt, model, inputs, brand snapshot, sources, cost, feedback) | U | Stored by code; no real run |
| PB-5.17 | Platform previews and export | V | J export; previews seen in browser 2026-11-19 |
| PB-5.18 | Per-channel variants in one composer | P | A linked copy per channel, checked and approved on its own (J-level: PR 1–1d, one click in the browser). No side-by-side composer |

### Phase 6 — Media and video
| ID | Capability | St | Evidence / reason |
|---|---|---|---|
| PB-6.1 | Upload, collections, tags, search, preview, replace, reuse | P | Upload/collections/picker; replace and reuse not verified |
| PB-6.2 | Drive and URL import | P | URL import built (D-01); Drive B |
| PB-6.3 | Save generated assets to library | B | Needs generation |
| PB-6.4 | Timeline: trim, split, reorder | V | Driven in the editor and checked in the rendered file (`docs/evidence/local-ffmpeg/20261126-editor.md`) |
| PB-6.5 | Text/image/logo overlays | V | Text (including Telugu), image, logo and shape rendered from the editor and checked. Overlays can be reordered |
| PB-6.6 | Audio add/replace/trim/align | V | Add, trim, place and replace driven in the editor; volume and fades by the render check |
| PB-6.7 | Preview and FFmpeg render | V | Preview and final square render on the real local stack (`docs/evidence/local-ffmpeg/20261126.md`); render test passes with the installed FFmpeg. Worker image and hosting not run |
| PB-6.8 | Platform export presets; send to scheduling | V | All nine sizes rendered by the render check; two from the editor. A video was reviewed and scheduled in dry run only |

### Phase 7 — Publishing and calendar
| ID | Capability | St | Evidence / reason |
|---|---|---|---|
| PB-7.1 | Unified calendar (campaigns, drafts, approvals, scheduled, published, failed) | P | Month/agenda/queue, move by drag or date field; the queue was driven on the real stack (programme check 4k–4p); real-pointer drag unverified |
| PB-7.2 | Connected accounts, OAuth flows, account permissions | B | Via Postiz; code + UT |
| PB-7.3 | Channel selection, crossposting, target toggles | U | `PublishPanel`; one target scheduled through the real API (PR 4e). Crossposting to several accounts not driven; delivery blocked |
| PB-7.4 | Scheduling and approval gate before publishing | V | RLS-18; PR 4e–4i through the real API and worker; delivery not possible |
| PB-7.5 | Retry and failure handling | U | In-process Temporal tests |
| PB-7.6 | Platform-specific validation | U | `publishing/validate.ts` UT, incl. JPEG-only images for Instagram; channel table on Settings → Channels. No platform has accepted or refused anything |
| PB-7.7 | Instagram, Facebook, LinkedIn, X, TikTok, YouTube delivery | B | Postiz instance, platform apps and reviews |
| PB-7.8 | Google Business Profile adapter | B | Via Postiz only; no separate direct adapter |
| PB-7.9 | WordPress adapter | B | Own adapter + UT; needs a test site |
| PB-7.10 | Email (Mautic) and Mailchimp | P | Mautic client B; Mailchimp M |
| PB-7.11 | Dry-run mode for publishing | V | PR 4a–4j: real scheduler and worker end the job as a dry run, nothing sent to the stand-in service, content not marked published |
| PB-7.12 | Permission, rate-limit awareness, reversibility | P | Permissions yes; no per-platform rate limiter; no unpublish |

### Phase 8 — Analytics and learning
| ID | Capability | St | Evidence / reason |
|---|---|---|---|
| PB-8.1 | Normalised warehouse and dashboard | V | RLS-19; rendered with labelled sample data |
| PB-8.2 | Social metrics sync | B | Via Postiz; never run |
| PB-8.3 | Matomo web analytics | B | Client + UT |
| PB-8.4 | Google Analytics / Search Console | M | No code |
| PB-8.5 | Email metrics | B | Mautic |
| PB-8.6 | Google Ads / Meta metrics | B | Sidecar; SDK tests offline only |
| PB-8.7 | Drill-down and 7/30/365-day filters | U | Page + UT |
| PB-8.8 | Trends, top/bottom content, recommendations | U | UT; only sample data |
| PB-8.9 | Engagement/edit/voice learning | P | Signals and approval-gated proposals; no evidence of improvement |
| PB-8.10 | Langfuse tracing and evaluations | P | Tracer client; no eval suite |
| PB-8.11 | Availability states (zero vs missing vs unsupported) | V | UT + browser 2026-11-19 |

### Phase 9 — Growth suite
| ID | Capability | St | Evidence / reason |
|---|---|---|---|
| PB-9.1 | Wizards (brainstorm, social, visual, newsletter, press, case study, brief, landing, sales sheet, product copy/photo, ads, YouTube, X, profile) | B | 18 wizards defined; produce output only with AI |
| PB-9.2 | Repurposing video/document/blog/URL → many assets with attribution | B | Workflow + UT |
| PB-9.3 | AI document editing and projects | P | Projects V (RLS-20); AI editing B |

### Phase 10 — Commercial
| ID | Capability | St | Evidence / reason |
|---|---|---|---|
| PB-10.1 | Multi-brand workspaces, invites, roles | U | See PB-1.3/1.4 |
| PB-10.2 | Plan limits and entitlements | U | UT, RLS-21 |
| PB-10.3 | Credit wallet, ledger, reserve/refund | V | RLS-7, E2E billing loop (database level) |
| PB-10.4 | Top-ups, invoices, upgrade/downgrade/cancel/reactivate | B | Lago + Stripe test mode; code + UT |
| PB-10.5 | Usage metering and cost estimation | U | UT |
| PB-10.6 | Reconciliation | P | Top-up reconcile + stale-hold expiry; no ledger-vs-invoice report |

### Phase 11 — SEO and ads
| ID | Capability | St | Evidence / reason |
|---|---|---|---|
| PB-11.1 | SEO/AEO content, scoring, internal links, claims | B | Deterministic scoring UT; drafting needs AI |
| PB-11.2 | Competitor and keyword research | B | Needs AI + crawler |
| PB-11.3 | Ads brief, audiences, creative, compliance, approval, budgets | U | RLS-22, UT; approval/budget guards at database level |
| PB-11.4 | Ad campaign creation and reporting | B | Developer token, app review, sandbox |
| PB-11.5 | Organic-to-paid reuse | U | `ads/promote.ts` UT |

### Phase 12 — Services and mobile
| ID | Capability | St | Evidence / reason |
|---|---|---|---|
| PB-12.1 | Service request → delivery → approval → billing | V | E2E 98/98; RLS-23,24 |
| PB-12.2 | Scheduled service maintenance | U | Activity tests. The local test server cannot create Temporal schedules, so none has run |
| PB-12.3 | PWA: install, offline | V | Desktop Chrome, local; Android B |
| PB-12.4 | Mobile approvals, quick create, calendar, assets, status | P | `/m` hub; day-to-day use never walked through |
| PB-12.5 | Push notifications | P | Desktop display observed once; closed-app and Android UNVERIFIED |
| PB-12.6 | Mobile-ready API | U | Same REST API |

### Cross-cutting engineering principles
| ID | Capability | St | Evidence / reason |
|---|---|---|---|
| PB-X.1 | Tenant isolation | U | Composite foreign keys and RLS 1–29 on a real database; non-member and limited-member refusals through the API (J2, PR 2). No route-by-route test with a second tenant |
| PB-X.2 | Idempotent, retryable, observable, cancellable jobs with history | P | D-09 and D-11 partly fixed: stuck-job closing, queue health, worker health. No metrics, alerting or retry action |
| PB-X.3 | Swappable providers behind adapters | P | Adapters per service, provider setup states, AI cost record and spend limits. No single shared adapter contract; costs of other providers not recorded |
| PB-X.4 | Connected-account secret encryption | U | Encrypted secrets, unreadable to a signed-in owner, loaded by the real worker (PR 4d, 4f). Stored value not inspected; key rotation not designed |

### Deliverables requested in the brief
Documents 01–09 exist (PRD, IA, schema, API, AI workflows, integration matrix, jobs, credits, security, testing, deployment, build plan). They are design documents, not capabilities, and are not counted above.

## 4. Competitive gaps (G1+, kept separate; definitions in `docs/28` §3)

| ID | Gap | St | Reason |
|---|---|---|---|
| G1 | Website → brand onboarding with confirm step and voice chips | P | Identity preview added; guided confirm flow missing; extraction B |
| G2 | Content plan with scheduled generation | P | Campaign workspace V for manual path; generation B |
| G3 | Community inbox | P | Inbox, saved replies, manual import V (J); provider comment sync M/B |
| G4 | Per-channel customisation in composer | P | = PB-5.18 |
| G5 | Queue and scheduling modes, list view | P | List view built and driven on the real stack: upcoming, needs attention and done, with reschedule, turn off, retry and cancel. Posting times per account (weekly, in the account's time zone) and “Add to queue”, which takes the next free one; the database stops two queued posts sharing a time (programme check 4q–4z2). No reordering or shuffling of the queue, recurring posts or suggested times. A role that cannot read channels (reviewer) sees posts without the account or channel name |
| G6 | Drag to reschedule | U | Built; real-pointer drag not verified |
| G7 | Approvals inbox presentation | V | Review inbox: list, differences since the last decision, preview, checklist, decide; designs shown before and after with the changes in words; the files each version would publish. `docs/evidence/local-journey/20261126191227.md` (41/41); one approval clicked on the real stack. Video plays in the inbox on the fixture, and on the real stack with a video rendered by the app, which was then approved (`docs/evidence/local-ffmpeg/20261126.md`) |
| G8 | Brand assets in editor and previews | P | Preview uses some kit values and shows the first attached image. Drafts attach, order and remove images and videos from the media library, with the channel's format problems shown and, for Instagram, a JPEG copy of a PNG or WebP made in the browser (`docs/evidence/local-journey/20261126194144.md`). Images and video can also be uploaded from inside the draft, and an attached video plays in the preview and in the attachment list (the library picker shows still thumbnails only). With FFmpeg installed, MP4, MOV and WebM uploaded on the real stack are processed and play; without it they end as failed. No real social channel has received an attached file |
| G9 | Home with performance and generated content | U | Command centre built; sample data only |
| G10 | Analytics learning loop | P | Human-approved insights only |
| G11 | Paid ads management | B | |
| G12 | Mobile composing | P | 2026-11-27: **/m → Create → Write it yourself**: text, language, pictures or video, save, send for approval, schedule or queue. Checked locally at 375 px with a stub account in dry-run (library picture; phone camera upload and a real phone not tried). One channel per draft; no AI; no editing of an existing draft |
| G13 | Channel groups, suggested times | M | |

## 5. Dependency and licence risks

**Vulnerabilities (2026-11-26, after the upgrade).** One moderate advisory remains: `@hono/node-server` 1.x `serveStatic` path decoding (fixed in 2.1.3, a major version). The API does not serve static files. Cleared: `nodemailer` (7 → 10), `postcss` (override on the copy Next bundles), `vite` (pinned to 7), `vitest` (2 → 4) with `tinypool`, `@vitest/mocker` and `esbuild`. The `next>postcss` and `vite` overrides in the root `package.json` should be dropped once upstream versions include the fixes.

**npm licences (production tree).** Mostly MIT/Apache/BSD/ISC. To review: `web-push` and `lightningcss` (MPL-2.0, file-level copyleft), `sharp-libvips` (LGPL-3.0, dynamically linked), `unionfs` (licence not declared; transitive).

**Separate services.** Postiz, Firecrawl, Lago (AGPL-3.0); ComfyUI, Matomo, Mautic (GPL-3.0). Running them unmodified over the network avoids linking, but **any modification of an AGPL service must be published to its users**, and legal review is required before selling the product. FFmpeg builds with x264 are GPL. Image/video **model weights carry their own licences** (e.g. some are non-commercial). Remotion is not used; it is free only for individuals and companies of up to 3 (details in `docs/31` §17). Details and re-check in `docs/31`.

## 6. Risks

| Area | Risk |
|---|---|
| Security | D-01…D-04, D-07, D-10. DNS rebinding remains possible between the URL check and the fetch (needs egress filtering). API keys outlive their creator's membership. JWTs stay valid until expiry after sign-out |
| Privacy | D-05. Customer content will be sent to AI, crawling and publishing providers: needs a DPA list, retention terms and a privacy notice. Langfuse traces include prompts and outputs |
| Reliability | D-09, D-11. Single worker process. No backups or restore drill. Supabase Free pauses and caps uploads at 50 MB. Local Temporal is in-memory |
| Performance | No load test. No pagination on some lists (limits of 5,000–20,000 rows read into memory in places). No caching or CDN plan |
| Accessibility | Own contrast, label, focus and touch-target checks pass on all routes (§2.2). No screen-reader pass, no standard tool run, no real devices |
| Operational | No monitoring, alerting, on-call, runbooks or incident process. Migrations are forward-only. Disk on this Mac is critically low (about 2 GB free after the test stack was stopped; it fell to 0.6 GB while the web app was compiling) |

## 7. Remaining manual-only verification

* Closed-app desktop push and Android install/push (BLOCKED/UNVERIFIED; no further manual push tests are being requested).
* Real-pointer drag-and-drop on the calendar and video timeline.
* Screen-reader pass; real-device mobile pass.
* Every third-party OAuth consent screen and platform review submission.
* A real payment in test mode through the billing portal.
