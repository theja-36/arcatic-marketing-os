# 30 — Production audit

Audit date: 2026-11-26. Branch: `production-completion` (local, not pushed). Baseline commit: `42ff71a`.

## 0. Read this first

1. **Feature numbers are your original IDs 1-185** (`docs/00-original-feature-list.md`, received 2026-11-27). §3 maps every ID. Competitive gaps stay separate as G1+ (§4).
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
| D-33 | High | Words on a design were never checked against the brand's banned words, and saving the words alone skipped the design checks. **Fixed** | Core and API tests; seen in the browser (blocked word held the draft) |
| D-34 | Medium | Text laid over a video was not checked against banned words. **Fixed** | API test |
| D-35 | Low | Large initials on a profile picture failed with a validation error. **Fixed** | Core test |
| D-36 | Medium | Story layouts started with text too close to the edge, in the area the app covers with its own buttons. **Fixed** | Core test over every size and layout |
| D-37 | Medium | A brand font the device lacks was drawn as a Times-style face, in the editor and the exported image, with no word about it. **Fixed**: plain sans-serif and a notice | Seen in the browser; web test |
| D-38 | Medium | Dragging button text left its background behind, each save shifted the box, logo moves were not saved, and resize handles changed things that were never stored. **Fixed** (a logo move was first tested on 2026-11-27, once a logo could be chosen: moved, saved, reloaded) | Seen in the browser, before and after; web test |
| D-39 | Low | Discard did not redraw the design. **Fixed** | Seen in the browser, before and after |
| D-40 | Medium | The design editor ran off the side of a phone screen. **Fixed** | Seen in the browser at 375 px, before and after |
| D-41 | Medium | The sticker size gave an opaque square, or three white letters on nothing. **Fixed**: a round shape with all the words | Exported file read back: transparent corners; core test |
| D-42 | High | Changing part of a record filled in defaults for the rest: moving a topic on the calendar or approving it made it a social post, renaming a brand through the API reset its languages to English, and renaming an ad draft emptied its brief, audience and special ad categories. **Fixed** (already-changed records are not repaired) | Found by reading code; core tests. Not reproduced in the browser |
| D-43 | Medium | Nothing ever set a brand's logo record, so the video editor's “+ Logo” always answered “Add a logo to the Brand Kit first”. **Fixed**: approving a Brand Kit version sets it from the chosen library picture | Found by reading code; API test; seen working in the browser after the fix |
| D-44 | Medium | A campaign's “Scheduled” count never moved: a queued draft keeps the status “approved”, so scheduled posts were shown as merely approved. **Fixed**: the campaign page reads the queue | Seen in the browser, before and after |
| D-45 | Medium | Archiving a draft that was waiting for review left the request in the Review inbox, and approving it there brought the draft back from the archive. **Fixed**: archiving cancels the request (requests stranded before this are not cleared) | Found while removing test data, by reading the database functions; API test. Not repeated in the browser |
| D-46 | High | Drafting a campaign topic with AI was always reserved and charged at the social-post rate (1 credit), whatever the format; a blog article costs 8. Both the button and the scheduler did this. **Fixed**: the topic's own format is priced | Found while adding the cost preview; API test. No real charge has ever been made |
| D-47 | Medium | Regenerating a draft with no block the AI may change (all hand-written or locked) would still start a paid job, save an identical version and withdraw any approval. The bulk service would also have rewritten approved and archived drafts. **Fixed**: refused or skipped before anything is reserved | Found by reading the rewrite and job code; API tests |
| D-48 | Medium | “Regenerate” on a campaign topic drafted from scratch, replacing hand edits (kept only in history), and on an approved draft it withdrew the approval, so a queued post would be missed. **Fixed**: finished topics are rewritten block by block keeping hand edits; approved and sent drafts are refused | Found by reading the code and database trigger; API test |
| D-49 | **High** | A member limited to some brands who holds `member.update` (an admin) could lift their own limit or anyone else's (`PATCH /members/:id` never checked brand access, and the database rank guard skips acting on yourself), and could add `brand_members` rows for themselves straight through PostgREST. D-03's fix did not cover this. **Fixed**: the API refuses both; migration `0035` adds database guards on `brand_restricted` and on `brand_members` (no limited actor, never your own rows, no member or brand role above yours); `accept_invite` keeps its trusted flag on while it writes brand rows | Code audit 2026-12-01; API tests; RLS smoke §30 (fails without `0035`) |
| D-50 | **High** | API keys escaped brand limits: a limited admin could create a key, and every key saw every brand. **Fixed**: limited members can't create keys; a key can't create another key (it could also shed its scopes) | Code audit 2026-12-01; API tests |
| D-51 | **High** | An API key kept working after its creator was removed, suspended or demoted. **Fixed**: each use checks the creator is still an active member with access to every brand, and caps the key at the creator's current role | Code audit 2026-12-01; core test (`effectiveKeyRole`) |
| D-52 | **High** | Credit packs: a repeated request key reused the earlier top-up row (its credits) but invoiced the newly named pack, so paying for a small pack could deliver a big one; concurrent repeats could create two invoices for one row. **Fixed**: a key is bound to its pack, and only the request that inserted a row invoices it (409 otherwise) | Code audit 2026-12-01; API tests |
| D-53 | Medium | `GET /seasonal-events` and the planner read seasonal events without a workspace filter; with an API key (service role, no RLS) that returned every tenant's custom events and notes. **Fixed**: shared events plus the workspace's own | Code audit 2026-12-01; API test |
| D-54 | Medium | A service specialist could delete any object in the `service-files` bucket (another customer's deliverables included) through `DELETE /desk/requests/:id/files?path=`. **Fixed**: only files of the current round of their own request; `..` segments refused there and on confirm | Code audit 2026-12-01; API test |
| D-55 | **High** | Media storage policies checked only the workspace, so a member limited to some brands could list, download and (editors) overwrite every brand's files through the Storage API. **Fixed** (`0035`): the brand in the object path decides, `_` (workspace-level files) follows the workspace rule | Code audit 2026-12-01; RLS smoke §30 checks the path rule. The policies themselves need the Supabase stack (the throwaway database has no storage schema) — **not yet run there** |
| D-56 | Medium | Every call to `create_organization` granted 100 trial credits, so one person could farm credits. **Fixed** (`0035`): trial credits for a person's first organisation only; later ones start on the trial plan with none | Code audit 2026-12-01; RLS smoke §30 |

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
| D-06 | Fixed (audit, tests, build, local journeys) | `nodemailer` 10, `vitest` 4, `vite` 7, patched `postcss` | 1 moderate (`@hono/node-server`, §5); Docker images not rebuilt. CI (TypeScript, Python, database jobs) has passed on every pushed commit since `b47e092` |
| D-07 | Fixed (production build checked) | CSP and security headers | CSP keeps `'unsafe-inline'` for scripts; signed-in pages checked only in the fixture build (§2.2, no console errors) |
| D-08 | Fixed (404 checked in browser) | Error, not-found and loading boundaries | Error boundary never triggered in a browser |
| D-09 | Fixed for generation jobs (tests) | Maintenance run closes jobs whose workflow is gone and releases holds | Campaign topic / repurpose output rows are not updated by it; no retry button; relies on the Temporal schedule |
| D-10 | Fixed (tests; `0023` applies) | Declared-type allow-list; delivered files checked by content; `service-files` size limit | No malware scanning |
| D-11 | Partly | Access log; worker health endpoint and Docker health check | Metrics, error tracking, alerting; image not rebuilt |
| D-12 | Partly | CI adds web build, dependency audit (fails on high or critical), Python tests | Secret scan, lint, grant checks. CI has run on every push to `main` since 2026-11-27 |
| D-13 | **Open** | | Adding a linter needs a package download |
| D-14 | Fixed (tests) | Request ids restricted to safe characters, 100 max | |
| D-15 | Built (tests) | The invitation is emailed through the guarded mailer; the inviter still gets the link and is told whether an email went | No email has been delivered; needs a provider and domain |
| D-16 | Open | | Your decision before pushing |
| ID 98 and publishing safety | Added (tests, RLS smoke) | Publishing and ad spend are dry runs unless `PUBLISH_MODE` / `ADS_MODE` say `live` (migration `0024`) | Shown on Settings → Channels (fixture); never run with a real scheduler |
| AI cost record | Added (tests) | Tokens and estimated provider cost recorded per call (`ai_usage`, `0025`), summary at `/admin/ai-usage` | No real model call yet. Monthly spending limits (`0027`, tests) apply once `AI_MONTHLY_SPEND_LIMIT_USD` is set; they are a backstop that concurrent calls can slightly overshoot |
| AI adapters | Added (tests), 2026-11-27 | OpenAI-compatible adapters for text, embeddings and images, chosen by environment variables; screens say when a provider is not configured; refused requests no longer leave records behind; repurposing was never checked for a text model (fixed) | No real or paid call made. Fixture responses only. Only the strategy screen's notice was looked at in a browser |
| ID 4 (no-AI read) | Added, 2026-11-27 | A built-in reader lists what a website states about the business (description, type, location, contacts, channels, logo, colours, fonts) with the page for each; the person ticks what goes into the Brand Kit. No crawler, model or credits | Browser check against the real database with a **made-up site served from memory**, plus one real read of `example.com` (nothing to find there). Not tried on real business sites; saving the ticked items was not clicked through (adding and discarding was). Pages built by JavaScript will show little. Does not replace the AI analysis, which still needs a crawler and a model |
| IDs 48-54, 58 (campaign builder) | Added, 2026-11-27 | Four steps (basics, message, channels, calendar) create one campaign with dated topics, by hand or filled in from a strategy brief. No AI or credits. Formats are matched to each channel; a brief that already has a campaign is not offered again and a second one is refused | Browser and local database check with hand-written data (removed afterwards). Local only. The topics' link to the strategy was added after that check and is covered by a test only. Building from a brief then activating the same strategy was read in code, not run |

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

## 3. Capability matrix (your original IDs 1-185)

Source: `docs/00-original-feature-list.md`, saved as pasted and not renumbered. Mapped 2026-11-27 from this audit, the evidence files and code reading. **V means verified locally**: nothing here is verified on hosting or launch ready.

How a status was chosen:

* One status per ID, for the whole of that ID.
* **B** when the code is there and an outside service, credential, approval or download is what stops it. AI writing stays B until a real model has produced that thing through the app, even where writing it by hand is verified. Items run with a real model are V for the local test stack and one free model only.
* **P** when a meaningful part is not built, whether or not something else is also blocked.
* Tests with fakes, and screens run over a stand-in, never raise a status to V.
* Your table gives one description per group. Where the wording does not give one phrase per ID, the group is marked † and the “Read as” column is my reading: correct it if you meant something else.

### 3.1 Counts

| Status | Meaning | Count | IDs |
|---|---|---|---|
| V | Verified | 135 | 1-3, 6-27, 30-31, 35-37, 39-41, 43, 45-54, 56, 58-73, 75-77, 80-98, 100-104, 106-107, 111, 119-120, 123-124, 134-147, 149-157, 159, 162-171, 176-177, 182-184 |
| U | Implemented, unverified | 8 | 121, 125-129, 131-132 |
| P | Partial | 1 | 34 |
| S | Scaffold or sample only | 0 | — |
| M | Missing | 2 | 79, 99 |
| B | Externally blocked | 39 | 4-5, 28-29, 32-33, 38, 42, 44, 55, 57, 74, 78, 105, 108-110, 112-118, 122, 130, 133, 148, 158, 160, 172-175, 178-181, 185 |
| | **Total** | **185** | |

Counts of IDs, not a percentage of completeness: IDs differ greatly in size.

A text model no longer stops anything by itself (checked 2026-11-28). The AI items still marked B also need an image or picture-reading model, transcription, a document reader, a real website to read, or a real Temporal server.

### 3.2 Groups with mixed status (14 of 69; the other 55 share one status)

The reason for each ID is in §3.3.

| Group | Capability (your wording) | Split |
|---|---|---|
| 1-5 † | Website onboarding, business goals/audience, website analysis, initial identity | **V** 1-3 · **B** 4-5 |
| 27-29 | Source library, extra websites, product/service-page knowledge | **V** 27 · **B** 28-29 |
| 34-35 † | Social-account reference sources | **V** 35 · **P** 34 |
| 39-43 | Media library, image/video upload, Drive media import, image URLs | **V** 39-41, 43 · **B** 42 |
| 44-45 | AI-generated assets and reuse of brand assets | **V** 45 · **B** 44 |
| 65-69 | Review windows, concurrent campaigns, future planning, timed/immediate generation | **V** 65-69 |
| 73-74 † | Social posts and captions | **V** 73 · **B** 74 |
| 78-79 | AI images and videos | **M** 79 · **B** 78 |
| 104-106 | Calendar, scheduled publishing, campaign scheduling | **V** 104, 106 · **B** 105 |
| 108-111 | Multiple accounts, crossposting, short-video distribution, target toggles | **V** 111 · **B** 108-110 |
| 133-136 | Engagement learning, edit learning, voice refinement, future adaptation | **V** 134-136 · **B** 133 |
| 158-159 | Video-to-content and one-to-many generation | **V** 159 · **B** 158 |
| 160-162 | Website/document/blog repurposing | **V** 162 · **B** 160-161 |
| 170-172 | Credits, different generation costs, top-ups | **V** 170-171 · **B** 172 |

### 3.3 Every ID

**1-5 † — Website onboarding, business goals/audience, website analysis, initial identity**

| ID | Read as | St | Why |
|---|---|---|---|
| 1 | Website onboarding | V | Questionnaire to approved Brand Kit on screen; website reader run against a made-up site served from memory (`docs/evidence/local-programme/drive-through-20261127.md`). The size-based wizard of 2026-12-04 was driven again in the browser on the real stack, solo and medium paths, resume and approval (`docs/evidence/local-programme/onboarding-wizard-20261204.md`). |
| 2 | Business goals | V | Goals entered on screen, kept after reload and approved into the Brand Kit (`docs/evidence/local-programme/drive-through-20261127.md`). The size-based wizard of 2026-12-04 was driven again in the browser on the real stack, solo and medium paths, resume and approval (`docs/evidence/local-programme/onboarding-wizard-20261204.md`). |
| 3 | Audience (onboarding) | V | Audience entered on screen and stored in the approved Brand Kit. The size-based wizard of 2026-12-04 was driven again in the browser on the real stack, solo and medium paths, resume and approval (`docs/evidence/local-programme/onboarding-wizard-20261204.md`). |
| 4 | Website analysis | B | Needs an AI model and a crawler. A separate no-AI reader lists what a site states; checked on a made-up site only |
| 5 | Initial identity | B | Drafting an identity from a website needs AI. Answers and ticked reader items can fill the kit by hand |

**6-10 † — Brand Kit, profile, positioning/name editing, brand-aware generation**

| ID | Read as | St | Why |
|---|---|---|---|
| 6 | Brand Kit | V | Saved, versioned and approved through the real API and database |
| 7 | Profile | V | Same editor and save path |
| 8 | Positioning editing | V | Same |
| 9 | Name editing | V | Brand Kit › Rename on the real stack: the brand, the top menu and a new kit draft; approving it put the name in the generation context |
| 10 | Brand-aware generation | V | Drafts carried the kit's facts, disclaimer and word rules, and changed when the kit changed. Real free model through the API, local stack (2026-11-28, `docs/evidence/local-ai-real/20261128.md`) |

**11-19 — Voice, purpose, audience, tone, emotions, character, syntax, language, editable traits**

| ID | Read as | St | Why |
|---|---|---|---|
| 11 | Voice | V | Brand Kit › Voice, saved and approved. Whether writing follows it is ID 10 |
| 12 | Purpose | V | Brand Kit › Purpose, saved and approved on the real stack and present in the generation context. Whether writing follows it is ID 10 |
| 13 | Audience (voice) | V | Brand Kit › Audience |
| 14 | Tone | V | Brand Kit field |
| 15 | Emotions | V | Brand Kit field |
| 16 | Character | V | Brand Kit field “Personality” |
| 17 | Syntax | V | Brand Kit field “Sentence style” |
| 18 | Language | V | Chosen when adding a brand, in the questionnaire or in the Brand Kit; the approved version sets what creation screens offer. Writing quality in each language is a separate question |
| 19 | Editable traits | V | Every trait above can be edited and re-approved |

**20-25 — Visual description, keywords, logos, colors, fonts, kit updates**

| ID | Read as | St | Why |
|---|---|---|---|
| 20 | Visual description | V | “Imagery style” field, saved on the real stack |
| 21 | Visual keywords | V | Brand Kit field, saved and approved on the real stack and present in the generation context |
| 22 | Logos | V | A library picture chosen as the logo and approved; it appeared on a new design and under the video editor's “+ Logo”. No export or render with it was run |
| 23 | Colors | V | Saved on the real stack |
| 24 | Fonts | V | Saved on the real stack |
| 25 | Kit updates | V | New versions, approval and history |

**26 — Regenerate existing drafts after brand changes**

| ID | Read as | St | Why |
|---|---|---|---|
| 26 | Regenerate drafts after brand changes | V | Brand Kit lists AI drafts written with details that have since changed, with cost and a rewrite button. Run on the local stack with a real free model (2026-11-27, `docs/evidence/local-ai-real/20261127.md`); clicked in the browser |

**27-29 — Source library, extra websites, product/service-page knowledge**

| ID | Read as | St | Why |
|---|---|---|---|
| 27 | Source library | V | Pasted note added, searched, retitled and tagged, made private, re-read and deleted on screen. File and web sources were not re-driven |
| 28 | Extra websites | B | Needs a crawler |
| 29 | Product/service page knowledge | B | Needs a crawler |

**30-31 † — Document upload and business-document ingestion**

| ID | Read as | St | Why |
|---|---|---|---|
| 30 | Document upload | V | TXT and CSV (`docs/evidence/local-programme/documents-txt-csv-20261204.md`), PDF and Word through a local Docling (`docs/evidence/local-programme/docling-documents-20261204.md`). PowerPoint, Excel and HTML not tried |
| 31 | Business-document ingestion | V | Same as 30: a PDF of wholesale terms and a Word brand story read into Knowledge (`docs/evidence/local-programme/docling-documents-20261204.md`) |

**32-33 — Video knowledge ingestion and transcription**

| ID | Read as | St | Why |
|---|---|---|---|
| 32 | Video knowledge ingestion | B | Needs a transcription service |
| 33 | Transcription | B | Needs Whisper or another speech-to-text service |

**34-35 † — Social-account reference sources**

| ID | Read as | St | Why |
|---|---|---|---|
| 34 | Social account as reference source | P | Imports the published posts of an account on the publishing service (Postiz); driven on the local stack against a stand-in for that service, not a real one. Posts published elsewhere need platform connectors, not built ([evidence](evidence/local-programme/social-references-20261127.md)) |
| 35 | Social posts as reference material | V | A pasted social post chosen as reference was used by the model and recorded as its source. Imported posts are as in 34. Real free model through the API, local stack (2026-11-28, `docs/evidence/local-ai-real/20261128.md`) |

**36-37 — Paste text, analyze and save named knowledge**

| ID | Read as | St | Why |
|---|---|---|---|
| 36 | Paste text | V | Ingested by the real worker; keyword search works |
| 37 | Analyze and save named knowledge | V | A pasted-text source got a real summary, tags and language. Real free model through the API, local stack (2026-11-27, `docs/evidence/local-ai-real/20261127.md`) |

**38 — Google Drive knowledge import**

| ID | Read as | St | Why |
|---|---|---|---|
| 38 | Google Drive knowledge import | B | Needs a Google OAuth client |

**39-43 — Media library, image/video upload, Drive media import, image URLs**

| ID | Read as | St | Why |
|---|---|---|---|
| 39 | Media library | V | Folders, name and #tag search, move, replace, delete driven on screen (`docs/evidence/local-programme/drive-through-20261127.md`) |
| 40 | Image upload | V | Uploaded and attached on the real stack |
| 41 | Video upload | V | Uploaded through real storage and processed with FFmpeg |
| 42 | Drive media import | B | Needs a Google OAuth client |
| 43 | Image by URL | V | A real public image imported, shown and deleted on the local stack; a private address refused ([evidence](evidence/local-programme/image-by-url-20261127.md)) |

**44-45 — AI-generated assets and reuse of brand assets**

| ID | Read as | St | Why |
|---|---|---|---|
| 44 | AI-generated assets | B | Needs an image model |
| 45 | Reuse of brand assets | V | Library files attached to drafts and used in video projects |

**46-49 — Strategy, weekly plans, campaigns, timeline**

| ID | Read as | St | Why |
|---|---|---|---|
| 46 | Strategy | V | 10-credit, 4-week strategy written. Real free model through the API, local stack (2026-11-27, `docs/evidence/local-ai-real/20261127.md`) |
| 47 | Weekly plans | V | 6 dated topics for one week. Real free model through the API, local stack (2026-11-27, `docs/evidence/local-ai-real/20261127.md`) |
| 48 | Campaigns | V | Created and read on the real stack, including the four-step builder |
| 49 | Timeline | V | 14-week campaign: weekly grid, Topics by week, planner and calendar (`docs/evidence/local-programme/drive-through-20261127.md`) |

**50-54 — Dates, goals, themes, audiences, campaign-specific context**

| ID | Read as | St | Why |
|---|---|---|---|
| 50 | Dates | V | Saved and read back |
| 51 | Goals | V | Saved and read back |
| 52 | Themes | V | Saved through the builder |
| 53 | Audiences | V | Saved and read back |
| 54 | Campaign-specific context | V | Saved and read back. Its effect on AI drafting is tested with a fake model only |

**55-57 † — Campaign webpage/document/image/video references**

| ID | Read as | St | Why |
|---|---|---|---|
| 55 | Webpage references | B | Needs a crawler to add a web page as a source |
| 56 | Document references | V | A real draft used a PDF chosen as its reference and recorded it as the source (`docs/evidence/local-programme/docling-documents-20261204.md`) |
| 57 | Image and video references | B | Choosing and frame sampling driven on the real stack; needs a model that reads pictures. Sound is not used |

**58-64 — Topics, topic editing, frequency, content types, volume, channels, defaults**

| ID | Read as | St | Why |
|---|---|---|---|
| 58 | Topics | V | Created on the real stack |
| 59 | Topic editing | V | Title and date changed and fields cleared on screen, read back from the database |
| 60 | Frequency | V | Saved and read back |
| 61 | Content types | V | Saved and read back |
| 62 | Volume | V | Saved and read back |
| 63 | Channels | V | Saved and read back |
| 64 | Defaults | V | A brand saves a campaign's channels, formats, rhythm, length, review window and drafting settings; new campaigns start from them (starting from a strategy brief: not tried) |

**65-69 — Review windows, concurrent campaigns, future planning, timed/immediate generation**

| ID | Read as | St | Why |
|---|---|---|---|
| 65 | Review windows | V | Approve-by dates, a warning once the window starts, and unapproved posts held back from campaign scheduling; when a window starts, people who can approve get one in-app (and push) notification per campaign and planned day (`docs/evidence/local-programme/review-reminder-20261127.md`); drafting early enough on a schedule is not verified |
| 66 | Concurrent campaigns | V | Two active at once with their own schedulers; one paused and resumed while the other ran. Generation was set to manual |
| 67 | Future planning | V | Campaigns and dated topics ahead of time |
| 68 | Timed generation | V | Real free model on a real Temporal dev server: a topic within the lead time drafted at once, a later one waiting until the day before, and drafted when moved inside it (`docs/evidence/local-programme/real-temporal-20261204.md`). The timer running out by itself was not waited for |
| 69 | Immediate generation | V | A campaign topic written on demand. Real free model through the API, local stack (2026-11-27, `docs/evidence/local-ai-real/20261127.md`) |

**70 — Generation credit preview**

| ID | Read as | St | Why |
|---|---|---|---|
| 70 | Generation credit preview | V | Seen in the browser on campaign topics, the topic buttons and the rewrite panel, besides the create and strategy screens; no real charge has been made |

**71-72 — Regenerate campaign and turn generation on/off**

| ID | Read as | St | Why |
|---|---|---|---|
| 71 | Regenerate campaign | V | Campaign Content tab rewrites all its unapproved drafts after a preview. Run on the local stack with a real free model (2026-11-27, `docs/evidence/local-ai-real/20261127.md`); clicked in the browser |
| 72 | Turn generation on/off | V | Manual, immediate, pause and resume, with drafts written only when switched on. Real free model through the API, local stack (2026-11-28, `docs/evidence/local-ai-real/20261128.md`) |

**73-74 † — Social posts and captions**

| ID | Read as | St | Why |
|---|---|---|---|
| 73 | Social posts | V | A Telugu social post written from Create → quick form passed the brand checks; English and Telugu drafts through the API. Run on the local stack with a real free model (2026-11-27, `docs/evidence/local-ai-real/20261127.md`) |
| 74 | Captions | B | Needs a model that reads pictures. The one free model usable with the data setting reads text only |

**75 — Static visual posts**

| ID | Read as | St | Why |
|---|---|---|---|
| 75 | Static visual posts | V | A guided branded graphic became a draft, its layout drawn on screen and exported at 1080 × 1080. Real free model, local stack (2026-11-28, `docs/evidence/local-ai-real/20261128.md`) |

**76-77 — Emails and blogs**

| ID | Read as | St | Why |
|---|---|---|---|
| 76 | Emails | V | English and Telugu emails. Real free model through the API, local stack (2026-11-27, `docs/evidence/local-ai-real/20261127.md`) |
| 77 | Blogs | V | One article. Real free model through the API, local stack (2026-11-27, `docs/evidence/local-ai-real/20261127.md`) |

**78-79 — AI images and videos**

| ID | Read as | St | Why |
|---|---|---|---|
| 78 | AI images | B | Needs an image model |
| 79 | AI videos | M | No generative video |

**80 — Multilingual generation**

| ID | Read as | St | Why |
|---|---|---|---|
| 80 | Multilingual generation | V | English and Telugu only: drafting and translation. Run on the local stack with a real free model (2026-11-27, `docs/evidence/local-ai-real/20261127.md`). No native reader has checked the Telugu |

**81-82 — Review and manual personalization**

| ID | Read as | St | Why |
|---|---|---|---|
| 81 | Review | V | Review inbox: compare, comment, approve or send back |
| 82 | Manual personalization | V | Hand editing with checks and versions |

**83-86 — Improve, change tone, simplify, avoid words**

| ID | Read as | St | Why |
|---|---|---|---|
| 83 | Improve | V | Run on the local stack with a real free model (2026-11-27, `docs/evidence/local-ai-real/20261127.md`); clicked in the editor |
| 84 | Change tone | V | Run on the local stack with a real free model (2026-11-27, `docs/evidence/local-ai-real/20261127.md`); clicked in the editor |
| 85 | Simplify | V | Run on the local stack with a real free model (2026-11-27, `docs/evidence/local-ai-real/20261127.md`); clicked in the editor |
| 86 | Avoid words | V | Banned words block submission |

**87-89 — Regeneration, bulk edits and regeneration focus**

| ID | Read as | St | Why |
|---|---|---|---|
| 87 | Regeneration | V | Run on the local stack with a real free model (2026-11-27, `docs/evidence/local-ai-real/20261127.md`); clicked in the editor. One answer came back unchanged and was refused without charge |
| 88 | Bulk edits | V | Tick drafts in the content list, preview, one direction for all. Run on the local stack with a real free model (2026-11-27, `docs/evidence/local-ai-real/20261127.md`); clicked in the browser |
| 89 | Regeneration focus | V | The direction reaches the stored prompt. Run on the local stack with a real free model (2026-11-27, `docs/evidence/local-ai-real/20261127.md`); clicked in the editor |

**90 — Regeneration credit preview**

| ID | Read as | St | Why |
|---|---|---|---|
| 90 | Regeneration credit preview | V | Seen in the browser in the editor and the rewrite panel; no real charge has been made |

**91-96 — Add/replace/edit/remove/trim/align audio**

| ID | Read as | St | Why |
|---|---|---|---|
| 91 | Add audio | V | Driven in the editor and checked in the render |
| 92 | Replace audio | V | Same |
| 93 | Edit audio (volume, fades) | V | Volume and fades set in the editor and measured in the rendered preview |
| 94 | Remove audio | V | Added track removed in the editor; the preview then measured silent |
| 95 | Trim audio | V | Driven in the editor |
| 96 | Align audio | V | Placed on the timeline in the editor |

**97 — Edited-video preview**

| ID | Read as | St | Why |
|---|---|---|---|
| 97 | Edited-video preview | V | Preview rendered and played |

**98 — Schedule edited video**

| ID | Read as | St | Why |
|---|---|---|---|
| 98 | Schedule edited video | V | Reviewed and scheduled in dry run; delivery is IDs 112-117 |

**99 — Stock-video library**

| ID | Read as | St | Why |
|---|---|---|---|
| 99 | Stock-video library | M | Not built; needs a licensed provider |

**100-103 — Own-video design, text/image/graphic overlays**

| ID | Read as | St | Why |
|---|---|---|---|
| 100 | Own-video design | V | Timeline editor with the brand's own clips |
| 101 | Text overlays | V | Including Telugu, checked in the render |
| 102 | Image overlays | V | Checked in the render |
| 103 | Graphic overlays | V | Shapes and logo checked in the render |

**104-106 — Calendar, scheduled publishing, campaign scheduling**

| ID | Read as | St | Why |
|---|---|---|---|
| 104 | Calendar | V | Month, agenda and queue; a scheduled post moved on the month view (simulated drag), a past day refused |
| 105 | Scheduled publishing | B | Scheduling and dry run are verified; publishing needs connected accounts |
| 106 | Campaign scheduling | V | The whole campaign previewed and scheduled in dry run; delivery is IDs 112-117 |

**107 — Approval before publishing**

| ID | Read as | St | Why |
|---|---|---|---|
| 107 | Approval before publishing | V | Unapproved content cannot be scheduled |

**108-111 — Multiple accounts, crossposting, short-video distribution, target toggles**

| ID | Read as | St | Why |
|---|---|---|---|
| 108 | Multiple accounts | B | Needs real connected accounts |
| 109 | Crossposting | B | Linked copies are verified; posting to several accounts is not |
| 110 | Short-video distribution | B | Export set for short-video channels; delivery needs accounts |
| 111 | Target toggles | V | Two accounts ticked and scheduled together, against a local stand-in in dry run; no real platform |

**112-117 — Instagram, Facebook, LinkedIn, X, TikTok, YouTube**

| ID | Read as | St | Why |
|---|---|---|---|
| 112 | Instagram | B | Needs Postiz and Meta app review |
| 113 | Facebook | B | Same |
| 114 | LinkedIn | B | Needs Postiz and a LinkedIn app |
| 115 | X | B | Needs Postiz and paid X API access |
| 116 | TikTok | B | Needs Postiz and TikTok app audit |
| 117 | YouTube | B | Needs Postiz and Google verification |

**118 — Google Business Profile publishing**

| ID | Read as | St | Why |
|---|---|---|---|
| 118 | Google Business Profile | B | Through Postiz only; needs API access approval |

**119 — WordPress publishing**

| ID | Read as | St | Why |
|---|---|---|---|
| 119 | WordPress publishing | V | Local WordPress 6 in Docker: connected, two approved posts published (HTML body, featured image), recorded as published (`docs/evidence/local-programme/wordpress-local-20261204.md`). A hosted site was not tried |

**120 — Email distribution / Mailchimp equivalent**

| ID | Read as | St | Why |
|---|---|---|---|
| 120 | Email distribution | V | Local Mautic: two approved emails sent to a segment, both delivered to the local mail catcher (`docs/evidence/local-programme/matomo-mautic-local-20261204.md`). Mailchimp and listmonk are not built; a real mail service was not used |

**121 — Unified Insights dashboard**

| ID | Read as | St | Why |
|---|---|---|---|
| 121 | Unified Insights dashboard | U | Totals matched hand counts on hand-entered test rows; no platform has supplied data |

**122 — Social performance**

| ID | Read as | St | Why |
|---|---|---|---|
| 122 | Social performance | B | Needs connected accounts |

**123 — Website analytics**

| ID | Read as | St | Why |
|---|---|---|---|
| 123 | Website analytics | V | Local Matomo with locally generated visits: synced into the app and shown on the Analytics screen (`docs/evidence/local-programme/matomo-mautic-local-20261204.md`) |

**124 — Email performance**

| ID | Read as | St | Why |
|---|---|---|---|
| 124 | Email performance | V | Sends, opens and a click read back from local Mautic and shown on the Analytics screen (`docs/evidence/local-programme/matomo-mautic-local-20261204.md`) |

**125-129 — Platform summaries, drill-down, 7/30-day/year filters**

| ID | Read as | St | Why |
|---|---|---|---|
| 125 | Platform summaries | U | Checked on hand-entered test rows only |
| 126 | Drill-down | U | Checked on hand-entered test rows only |
| 127 | 7-day filter | U | Matched hand counts on hand-entered test rows only |
| 128 | 30-day filter | U | Matched hand counts on hand-entered test rows only |
| 129 | Year filter | U | Matched hand counts on hand-entered test rows only |

**130 — Google Analytics connection**

| ID | Read as | St | Why |
|---|---|---|---|
| 130 | Google Analytics connection | B | Built (service account, daily site and campaign figures) and tested with stand-in responses; no Google account has been connected ([evidence](evidence/local-programme/google-analytics-20261127.md)). Migration `0034` is on the test stack only |

**131-132 — Performance trends and recommendations**

| ID | Read as | St | Why |
|---|---|---|---|
| 131 | Performance trends | U | Checked on hand-entered test rows only |
| 132 | Recommendations | U | A planted pattern was found; accept and dismiss work. No platform data |

**133-136 — Engagement learning, edit learning, voice refinement, future adaptation**

| ID | Read as | St | Why |
|---|---|---|---|
| 133 | Engagement learning | B | Needs real performance data |
| 134 | Edit learning | V | Six real drafts edited and approved; the proposals matched the edits. Real free model through the API, local stack (2026-11-28, re-checked on current code 2026-12-04: `docs/evidence/local-ai-real/20261204.md`) |
| 135 | Voice refinement | V | Proposals accepted and applied; the next real draft followed them. Real free model through the API, local stack (2026-11-28, re-checked on current code 2026-12-04: `docs/evidence/local-ai-real/20261204.md`) |
| 136 | Future adaptation | V | Accepted guidance was in the next prompt, recorded on the draft, and that draft was shorter. One draft, so how reliably is not known. Real free model through the API, local stack (2026-11-28, `docs/evidence/local-ai-real/20261128.md`) |

**137-140 † — Brainstorming and guided text/visual creation**

| ID | Read as | St | Why |
|---|---|---|---|
| 137 | Brainstorming | V | 6 ideas; the list was flagged for lacking the disclaimer. Real free model through the API, local stack (2026-11-27, `docs/evidence/local-ai-real/20261127.md`) |
| 138 | Guided creation | V | The guided Social post screen was completed in the browser. That draft held “n/a” in empty fields; fixed afterwards (unit test only). Real free model, local stack (2026-11-28, `docs/evidence/local-ai-real/20261128.md`) |
| 139 | Guided text creation | V | The guided Social post screen produced a text draft; other text guides’ requests ran through the API, not each guide’s screen. Real free model, local stack (2026-11-28, `docs/evidence/local-ai-real/20261128.md`) |
| 140 | Guided visual creation | V | The guided Branded graphic screen produced a draft and its layout opened on screen. Real free model, local stack (2026-11-28, `docs/evidence/local-ai-real/20261128.md`) |

**141-147 — Newsletters, press releases, case studies, briefs, landing copy, sales sheets, product copy**

| ID | Read as | St | Why |
|---|---|---|---|
| 141 | Newsletters | V | One newsletter. Real free model through the API, local stack (2026-11-27, `docs/evidence/local-ai-real/20261127.md`) |
| 142 | Press releases | V | Quote and contact placeholders kept. Real free model through the API, local stack (2026-11-27, `docs/evidence/local-ai-real/20261127.md`) |
| 143 | Case studies | V | Sections hold the given facts. Real free model through the API, local stack (2026-11-28, `docs/evidence/local-ai-real/20261128.md`) |
| 144 | Briefs | V | All sections, unknowns left as "To confirm". Real free model through the API, local stack (2026-11-28, `docs/evidence/local-ai-real/20261128.md`) |
| 145 | Landing-page copy | V | Written, with a warning that the button text is too long. Real free model through the API, local stack (2026-11-27, `docs/evidence/local-ai-real/20261127.md`) |
| 146 | Sales sheets | V | One sheet. Real free model through the API, local stack (2026-11-27, `docs/evidence/local-ai-real/20261127.md`) |
| 147 | Product copy | V | One product description. Real free model through the API, local stack (2026-11-27, `docs/evidence/local-ai-real/20261127.md`) |

**148 — Product photos**

| ID | Read as | St | Why |
|---|---|---|---|
| 148 | Product photos | B | Needs an image model |

**149-151 — Facebook ad copy, YouTube scripts, X threads**

| ID | Read as | St | Why |
|---|---|---|---|
| 149 | Facebook ad copy | V | Written, with a warning that the primary text is too long. Real free model through the API, local stack (2026-11-27, `docs/evidence/local-ai-real/20261127.md`) |
| 150 | YouTube scripts | V | Long and short scripts. Real free model through the API, local stack (2026-11-27, `docs/evidence/local-ai-real/20261127.md`) |
| 151 | X threads | V | One thread. Real free model through the API, local stack (2026-11-27, `docs/evidence/local-ai-real/20261127.md`) |

**152-156 † — Profile pictures, covers, banners, channel art, thumbnails, stickers**

| ID | Read as | St | Why |
|---|---|---|---|
| 152 | Profile pictures | V | Drafted initials, kept the required disclaimer in the draft’s text (the round layout draws the initials only), exported at 400 × 400. Real free model, local stack (2026-11-28, `docs/evidence/local-ai-real/20261128.md`) |
| 153 | Covers | V | A Facebook cover was drafted, drawn on screen and exported at 851 × 315. Real free model, local stack (2026-11-28, `docs/evidence/local-ai-real/20261128.md`) |
| 154 | Banners and channel art | V | A LinkedIn banner (1584 × 396) and YouTube channel art (2560 × 1440) were drafted, drawn and exported. Real free model, local stack (2026-11-28, `docs/evidence/local-ai-real/20261128.md`) |
| 155 | Thumbnails | V | A YouTube thumbnail was drafted, drawn and exported at 1280 × 720. Real free model, local stack (2026-11-28, `docs/evidence/local-ai-real/20261128.md`) |
| 156 | Stickers | V | A round sticker was drafted, drawn and exported at 512 × 512 (PNG). Real free model, local stack (2026-11-28, `docs/evidence/local-ai-real/20261128.md`) |

**157 — Mobile creation workflows**

| ID | Read as | St | Why |
|---|---|---|---|
| 157 | Mobile creation workflows | V | Write a new post, change existing drafts, copy one to other channels, send for approval and schedule, at 375 px on the local stack; not tried on a real phone or with camera upload |

**158-159 — Video-to-content and one-to-many generation**

| ID | Read as | St | Why |
|---|---|---|---|
| 158 | Video to content | B | Needs transcription and AI |
| 159 | One-to-many generation | V | One pasted-text source became a post and a short video. Real free model through the API, local stack (2026-11-27, `docs/evidence/local-ai-real/20261127.md`) |

**160-162 — Website/document/blog repurposing**

| ID | Read as | St | Why |
|---|---|---|---|
| 160 | Website repurposing | B | Needs a crawler and AI |
| 161 | Document repurposing | V | A Word document repurposed by the free model into an Instagram and a LinkedIn post (`docs/evidence/local-programme/docling-documents-20261204.md`) |
| 162 | Blog repurposing | V | A hand-written blog post became a LinkedIn post and an X thread from the Repurpose screen; both used only its facts and passed the brand checks. Real free model, local stack (2026-11-28, `docs/evidence/local-ai-real/20261128.md`) |

**163-164 — AI document editing and projects**

| ID | Read as | St | Why |
|---|---|---|---|
| 163 | AI document editing | V | On the content screen: “shorten” rewrote a one-pager, and an instruction added a section without touching the others, after a fix. Real free model, local stack (2026-11-28, `docs/evidence/local-ai-real/20261128.md`) |
| 164 | Projects | V | Created and filled on the real database |

**165-167 — Brand workspaces, isolated kits, multi-brand operation**

| ID | Read as | St | Why |
|---|---|---|---|
| 165 | Brand workspaces | V | Used by every journey |
| 166 | Isolated Brand Kits | V | Row-level security and API refusals on a real database |
| 167 | Multi-brand operation | V | Third brand added, fourth refused by the plan, switching shows that brand's work; run on the 3-brand plan |

**168-169 — Team users and connected-account allowances**

| ID | Read as | St | Why |
|---|---|---|---|
| 168 | Team user allowance | V | Refused past the limit when inviting and, after migration 0033 (test stack only), when accepting |
| 169 | Connected-account allowance | V | A fourth account refused on a three-account plan; accounts were made up, none connected |

**170-172 — Credits, different generation costs, top-ups**

| ID | Read as | St | Why |
|---|---|---|---|
| 170 | Credits | V | Ledger, reserve and refund at database level; no real generation has used them |
| 171 | Different generation costs | V | Quotes match the cost table and earlier real reservations; premium and economy never charged |
| 172 | Top-ups | B | Needs Lago and Stripe test keys |

**173-175 † — Plan changes, billing, cancellation/reactivation**

| ID | Read as | St | Why |
|---|---|---|---|
| 173 | Plan changes | B | Same |
| 174 | Billing | B | Same |
| 175 | Cancellation and reactivation | B | Same |

**176-177 † — SEO/AEO-oriented content**

| ID | Read as | St | Why |
|---|---|---|---|
| 176 | SEO-oriented content | V | An article drafted for a target keyword and scored on screen (77/100). The checker itself flagged keyword stuffing and that 264 words is short. Real free model, local stack (2026-11-28, `docs/evidence/local-ai-real/20261128.md`) |
| 177 | AEO-oriented content | V | The article opened with a direct answer, asked questions as headings, ended with the three FAQs requested and produced FAQPage data. Answer-engine score 95. Real free model, local stack (2026-11-28, `docs/evidence/local-ai-real/20261128.md`) |

**178-180 † — Automated Google/Meta ad campaigns**

| ID | Read as | St | Why |
|---|---|---|---|
| 178 | Automated Google ad campaigns | B | Needs a developer token and sandbox |
| 179 | Automated Meta ad campaigns | B | Needs Meta app review and sandbox |
| 180 | Ad campaign automation | B | Brief, approval and budget guards exist; creation needs 178/179 |

**181 — Winning organic content to paid creative**

| ID | Read as | St | Why |
|---|---|---|---|
| 181 | Winning organic content to paid creative | B | A post can become an ad draft once an ad account is connected |

**182 — Campaign landing pages**

| ID | Read as | St | Why |
|---|---|---|---|
| 182 | Campaign landing pages | V | An approved landing-page draft opens as a web page at `/p/<address>`, served by the API; publish, update and take down checked on the local test stack. No visual builder, form, visitor figures or own domain; nothing is hosted |

**183 — Human-finished content**

| ID | Read as | St | Why |
|---|---|---|---|
| 183 | Human-finished content | V | Service request to delivery, approval and billing, 98 checks |

**184 — Guided discovery/onboarding**

| ID | Read as | St | Why |
|---|---|---|---|
| 184 | Guided discovery/onboarding | V | Five-step questionnaire driven end to end (`docs/evidence/local-programme/drive-through-20261127.md`). The size-based wizard of 2026-12-04 was driven again in the browser on the real stack, solo and medium paths, resume and approval (`docs/evidence/local-programme/onboarding-wizard-20261204.md`). |

**185 — Cross-channel growth reporting**

| ID | Read as | St | Why |
|---|---|---|---|
| 185 | Cross-channel growth reporting | B | Needs connected channels, web analytics and email |

### 3.4 Built but not in your list (no IDs, not counted above)

| Capability | St | Evidence / reason |
|---|---|---|
| Sign-in (email, session) | V | Real users signed in. Hosted magic link and reset: blocked |
| Roles, brand limits, audit log | V | Refused by API and database on a real stack. No per-brand role override screen |
| Invitations | U | No email has ever been delivered |
| Private file storage; database, row-level security, pgvector | V | Real Supabase database |
| Hand-written drafting, version history, platform previews and export | V | Journeys on the real stack |
| Publishing dry-run switch | V | Nothing sent to the stand-in service |
| Retry, rate limits, unpublish | P | In-process tests; no per-platform limiter, no unpublish |
| Background jobs | P | No retry or dead-letter screen |
| Tenant isolation; connected-account secret encryption | U | No route-by-route second-tenant test; key rotation not designed |
| API keys, privacy export and deletion | U | Never used against real storage or an outside client |
| PWA install and offline | V | Desktop Chrome. Android blocked |
| Push notifications | P | Closed-app and Android unverified |
| Tracing and AI evaluations | P | Tracer client; no evaluation set |
| Competitor and keyword research | B | Needs AI and a crawler |
| Metering and reconciliation | P | No ledger-versus-invoice report |

## 4. Competitive gaps (G1+, kept separate; definitions in `docs/28` §3)

Not part of the 185 and not counted with them. 13 gaps: V 1 · U 2 · P 8 · M 1 · B 1.

| ID | Gap | St | Reason |
|---|---|---|---|
| G1 | Website → brand onboarding with confirm step and voice chips | P | Identity preview added; guided confirm flow missing; extraction B |
| G2 | Content plan with scheduled generation | P | Campaign workspace V for manual path; generation B |
| G3 | Community inbox | P | Inbox, saved replies, manual import V (J); provider comment sync M/B |
| G4 | Per-channel customisation in composer | P | A linked copy per channel, checked and approved on its own; no side-by-side composer |
| G5 | Queue and scheduling modes, list view | P | List view built and driven on the real stack: upcoming, needs attention and done, with reschedule, turn off, retry and cancel. Posting times per account (weekly, in the account's time zone) and “Add to queue”, which takes the next free one; the database stops two queued posts sharing a time (programme check 4q–4z2). No reordering or shuffling of the queue, recurring posts or suggested times. A role that cannot read channels (reviewer) sees posts without the account or channel name |
| G6 | Drag to reschedule | U | Built; real-pointer drag not verified |
| G7 | Approvals inbox presentation | V | Review inbox: list, differences since the last decision, preview, checklist, decide; designs shown before and after with the changes in words; the files each version would publish. `docs/evidence/local-journey/20261126191227.md` (41/41); one approval clicked on the real stack. Video plays in the inbox on the fixture, and on the real stack with a video rendered by the app, which was then approved (`docs/evidence/local-ffmpeg/20261126.md`) |
| G8 | Brand assets in editor and previews | P | Preview uses some kit values and shows the first attached image. Drafts attach, order and remove images and videos from the media library, with the channel's format problems shown and, for Instagram, a JPEG copy of a PNG or WebP made in the browser (`docs/evidence/local-journey/20261126194144.md`). Images and video can also be uploaded from inside the draft, and an attached video plays in the preview and in the attachment list (the library picker shows still thumbnails only). With FFmpeg installed, MP4, MOV and WebM uploaded on the real stack are processed and play; without it they end as failed. No real social channel has received an attached file |
| G9 | Home with performance and generated content | U | Command centre built; sample data only |
| G10 | Analytics learning loop | P | Human-approved insights only |
| G11 | Paid ads management | B | |
| G12 | Mobile composing | P | 2026-11-27: **/m → Create → Write it yourself**: text, language, pictures or video, save, send for approval, schedule or queue. **My drafts** opens an existing draft: change words and attachments, reviewer's note shown, checks listed, typed words kept if the save is refused, copy to other channels. Checked locally at 375 px with a stub account in dry-run (library picture; phone camera upload and a real phone not tried). No AI; designs and videos are changed in the full app |
| G13 | Channel groups, suggested times | M | |

## 5. Dependency and licence risks

**Vulnerabilities (2026-11-26, after the upgrade).** One moderate advisory remains: `@hono/node-server` 1.x `serveStatic` path decoding (fixed in 2.1.3, a major version). The API does not serve static files. Cleared: `nodemailer` (7 → 10), `postcss` (override on the copy Next bundles), `vite` (pinned to 7), `vitest` (2 → 4) with `tinypool`, `@vitest/mocker` and `esbuild`. The `next>postcss` and `vite` overrides in the root `package.json` should be dropped once upstream versions include the fixes.

**npm licences (production tree).** Mostly MIT/Apache/BSD/ISC. To review: `web-push` and `lightningcss` (MPL-2.0, file-level copyleft), `sharp-libvips` (LGPL-3.0, dynamically linked), `unionfs` (licence not declared; transitive).

**Separate services.** Postiz, Firecrawl, Lago (AGPL-3.0); ComfyUI, Matomo, Mautic (GPL-3.0). Running them unmodified over the network avoids linking, but **any modification of an AGPL service must be published to its users**, and legal review is required before selling the product. FFmpeg builds with x264 are GPL. Image/video **model weights carry their own licences** (e.g. some are non-commercial). Remotion is not used; it is free only for individuals and companies of up to 3 (details in `docs/31` §17). Details and re-check in `docs/31`.

## 6. Risks

| Area | Risk |
|---|---|
| Security | The 2026-12-04 audit's findings are fixed ([evidence](evidence/local-programme/audit-20261204.md)); migration 0041 still needs your approval before any shared database. D-01…D-04, D-07, D-10. DNS rebinding remains possible between the URL check and the fetch (needs egress filtering). JWTs stay valid until expiry after sign-out |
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
