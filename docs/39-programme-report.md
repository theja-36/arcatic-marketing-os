# 39 — Programme report

2026-11-26. Branch `production-completion`. Pushed to GitHub only with your approval (last: `8982bca`, 2026-11-28). A web app deployment exists on Vercel since 2026-11-28 (see the last entry).

**Status: not launch ready. Not hosted-staging verified.** "Local verified" covers only the 135 of your 185 features marked V below. The current code was run against a real local database, API and worker on 2026-11-26; that run did not cover every V row (some rest on runs of 2026-11-18/19).

**The programme is not finished.** Phases 1, 2 and 4 are done as documents and checks. Phase 3 is partly done: §5 lists unblocked work that is still unbuilt.

## 1. Completion matrix

Your original feature IDs 1-185 ([00](00-original-feature-list.md)), mapped on 2026-11-27. One status per ID, with the reason for every one and the groups that had to be split: [30 §3](30-production-audit.md).

| Status | Count | IDs |
|---|---|---|
| Verified locally (V) | 135 | 1-3, 6-27, 30-31, 35-37, 39-41, 43, 45-54, 56, 58-73, 75-77, 80-98, 100-104, 106-107, 111, 119-120, 123-124, 134-147, 149-157, 159, 162-171, 176-177, 182-184 |
| Implemented, unverified (U) | 8 | 121, 125-129, 131-132 |
| Partial (P) | 1 | 34 |
| Scaffold or sample only (S) | 0 | — |
| Missing (M) | 2 | 79, 99 |
| Externally blocked (B) | 39 | 4-5, 28-29, 32-33, 38, 42, 44, 55, 57, 74, 78, 105, 108-110, 112-118, 122, 130, 133, 148, 158, 160, 172-175, 178-181, 185 |
| **Total** | **185** | |

Competitive gaps, separate from the 185: G1–G13 are V 1 · U 2 · P 8 · M 1 · B 1.

How to read this:

* **V is local only.** Nothing is hosted-staging verified or launch ready.
* **No S rows** does not mean no sample data: the Insights screens (121, 125-129, 131-132) have only been checked with sample and hand-entered test figures, none from a platform, so they are U, not V.
* **39 blocked.** The free text model has been used on every item it can reach; AI items still marked B need something else besides.
* These numbers replace the earlier provisional matrix (117 rows with `PB-` IDs). They are not comparable with it: your list is finer, and where the old matrix counted writing by hand separately, your list asks about generation.

## 2. What works end to end locally

Driven through the real app against a real local database. **Re-run on 2026-11-26** unless marked otherwise:

- Sign-in, organisations, workspaces, brands, roles, per-brand access, tenant isolation at database level
- Brand Kit (seeded and approved), pasted-text knowledge, campaigns, topics, hand-written drafts
- Banned-word and platform-limit checks, versions, approval, previews, export, a linked copy per channel
- Graphics by hand, no AI (2026-11-27): **Create → Design it yourself**. Words, colours and a layout; text moved and edited on the canvas; brand checks; image export; approval
- A review inbox: what was submitted, what changed since the last decision (text, design and files), its checklist, and the decision
- Campaigns (2026-11-27): schedule all approved drafts on their planned days after seeing the full list; approve-by dates from the review window; your own starting values for new campaigns
- Scheduling with the approval gate, and a **publishing dry run through the real worker** (against a stand-in for Postiz; nothing sent)
- A publishing queue: upcoming, needs attention and done, with reschedule, turn off, retry and cancel (retry clicked only on the fixture)
- Community: manual import, reply drafts, saved replies
- Audit log, workspace and personal export, deletion scheduling and cancelling, account deletion
- Service request flow, private file storage, analytics screens with labelled sample data
- Vector and hybrid knowledge search (made-up vectors, no embedding model)

From 2026-11-18/19 and not repeated: install and offline in desktop Chrome, the full billing loop.

- AI writing with a real free model (2026-11-27): drafts in English and Telugu, strategy, rewrites and bulk rewrites ([evidence](evidence/local-ai-real/20261127.md))

**Nothing has been published, emailed or paid for.**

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

Feature IDs from your list. An ID in two rows needs both.

| Waiting for | Blocks |
|---|---|
| An AI model that reads pictures, under the current data setting ([40](40-ai-integration.md)) | 57, 74 |
| Crawler | 4-5, 28-29, 55, 160 |
| Transcription service | 32-33, 158 |
| Image generation provider or GPU | 44, 78, 148 |
| Google OAuth client | 38, 42 |
| Postiz, platform developer apps and reviews | 105, 108-110, 112-118, 122, 133 |
| Google Analytics service account (Viewer) | 130 |
| Ad accounts and developer approval | 178-181 |
| Payment provider | 172-175 |
| Several of the above together | 185 |
| A hosted Temporal service (paused by you) | Hosted runs only: 68 and the schedules were checked on a local dev server (2026-12-04) |
| Hosting, domain, email domain (paused by you) | All hosted verification |
| Your approval to apply `0022`–`0034` | Using your original demo data with the current code |

## 4. What you must apply for or configure

Full list with evidence each reviewer wants: [32](32-external-approvals-checklist.md). Variable names: [36](36-environment-inventory.md). Put values in the ignored env file or the host's secret store, never in chat.

**First, because other things depend on them:** legal entity; product domain and business email; public website with privacy policy, terms and a data-deletion page.

**Decisions:** payment provider; hosting; whether to offer X; image provider; which AI model customers get, since testing used one free preview model (at today's settings some plans lose money, [33](33-production-cost-model.md)); how long invoices and audit records are kept (blocks real deletion); whether to push while the GitHub repository is public (audit D-16).

**Accounts:** a paid AI account before real customers; Supabase Pro; hosting and DNS; Temporal; email sending; payment KYC; then Meta, LinkedIn, TikTok, Google reviews for the channels you launch with.

## 5. Remaining engineering effort

Judgement, not measurement. One engineer; platform review waiting time is not included.

| Work | Engineer-days |
|---|---|
| **Unblocked, not built** (below) | 55–85 |
| **After access arrives:** verify and fix against providers, platforms, billing and hosting | 40–80 |
| **Total** | **95–165** |

Unblocked and not built, by your IDs (building these needs no account, key or purchase):

- Designs: upload or bundle the brand's own fonts (a missing one is replaced, with a notice)
- Studio: images inside long-form text; video playback in the library picker; "Send to content" messages beside that button; clear unused text pictures; try footage from a phone
- Mobile: a real phone and camera upload (157 is verified at phone width only, `docs/evidence/local-programme/phone-editing-20261127.md`)
- Landing pages (182) are built without a visual builder; forms, visitor figures and a customer's own domain are not built
- Social-account reference sources (34-35) and Google Analytics (130): adapters can be written, then need app approval
- Not possible without a purchase or provider choice: AI video (79), stock video (99)
- Competitive gaps: queue reordering and recurring posts, channel groups, suggested times, guided onboarding confirm step
- Other: Mailchimp; Instagram data-deletion callback and comment webhooks; TikTok's required posting screen; JPEG conversion at publish; persona records; ledger-against-invoice report; removing the Google Ads developer-token requirement
- Operations: job retry and dead-letter screen; metrics, error tracking and alerting; copy of stored files; shared rate limiter
- Quality: linter, Playwright in CI (these need download approval); `@hono/node-server` 2.x; AI evaluation set; the development-console warning (D-22)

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
5. One AI provider live with spend limits (tried locally with free models only); output quality evaluated by people, Telugu included; cost measured; prices revised.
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
- Your feature table arrived and is saved unchanged as [00](00-original-feature-list.md) (185 IDs). Every ID is mapped in [30 §3](30-production-audit.md); counts in §1 above. Mapping found things the earlier matrix missed: no screen renames a brand (9), the logo cannot be chosen from the library (22), nothing acts on the campaign review window (65), and drafts cannot be regenerated after a brand change or in bulk from any screen (26, 88).
- AI adapters (tests only, **no real or paid call made**): text, embeddings and images can use Anthropic or an OpenAI-compatible service; without one the screens say so and the work is refused before anything is saved or any credit held.

- Website details without AI: **Brand Kit → Read details from your website**. Browser-checked with a made-up site served from memory; one real read of `example.com`. Not tried on real business websites, and saving the ticked items was not clicked through. Finishing the set-up wizard with a website now opens this reader, and found contact details are added to the website you typed instead of being offered as a replacement. That hand-over was browser-checked with the wizard's saves answered in the browser, so the demo's stored answers and Brand Kit stayed as they were. The AI analysis still needs a crawler plus a model.

- Campaign builder: **Campaigns → New campaign**, four steps ending in a dated list of posts; also from a strategy brief that has no campaign yet. Browser-checked against the local database with made-up data that was removed afterwards: create by hand (Telugu title kept), create from a brief, duplicate refused, phone width. The check found and fixed three faults (email posts given to Instagram, a set-up link that could only fail, topics not linked to their strategy; the last is covered by a test only).

Not done: no browser look at the new notices beyond the strategy screen; no real provider has answered any of the new adapters; image models for an image API must be added to `ai_models` by you.

- Rich text: Tiptap 3.35.0 installed with your approval (51 packages, all MIT, 10.6 MB; [31](31-integration-readiness.md) §17). Bold, italic and links in the running text of long-form drafts, stored as light Markdown in the same blocks, so no database change. The previews and the article/email HTML show the formatting; text files, search, brand checks and social posts use the words without the signs. Browser-checked on a throwaway blog draft (removed afterwards): Telugu with a suffix joined to a formatted word, toolbar bold, italic and link, save, reload, preview, phone width. Production web build passes. Not tried: a real Telugu keyboard, typing key by key, pasting from Word or Google Docs, Safari or Firefox, a real article or email delivery (HTML covered by tests only).
  - Limits: the review "what changed" view shows the signs (`**`) as typed; a pair of asterisks pasted into a long-form paragraph reads as formatting; social posts stay plain on purpose.

- Phone composer: **/m → Create → Write it yourself** (for example `http://localhost:3000/m/<workspace id>?tab=create`). Browser-checked at phone width against the local database, API and worker with the stub LinkedIn account, dry-run: write (Telugu kept), attach from the library, save, the brand's required-disclaimer rule blocked sending until fixed, send for approval, schedule. The test post was removed. Not tried: camera/file upload from this screen, the queue option, a real phone.

- Graphics by hand: **Create → Design it yourself** (size, layout, words, photo from the library). No AI and no credits. Browser-checked against the local database: a story with a photo (move text, edit it, a banned word blocked, discard, save, export 1080×1920 JPEG, submit, approve), a profile picture (made and drawn), a sticker (exported PNG read back: transparent corners) and a Facebook cover (exported 851×315). Phone width checked for the form and the editor. The test drafts are archived; the exported test pictures are still in the demo's media library. The check found nine faults, all fixed (audit D-33 to D-41). 75 and 152-156 stay B, by the same rule as hand-written posts: generating them still needs a model.
  - Not tried then: thumbnail, channel-art and banner sizes in a browser; a real phone; Safari or Firefox. Moving a logo was tried later the same day (next item).
  - Decided by you on 2026-11-27: profile pictures, covers and stickers keep requiring the brand's required disclaimer, even though it is typed into a caption that is never posted with them.

- Brand fields (9, 12, 21, 22), now V: **Brand Kit → Rename**; **Profile → Purpose**; **Visuals → Logo** (from the media library) and **Visual keywords**. Browser-checked against the local database: renamed, chose a picture as the logo, added keywords and a purpose, approved; the compiled generation context held all four; the logo appeared under the video editor's “+ Logo” (not saved) and on a new design, where moving it survived save and reload. The test design is archived. The demo brand was put back: version 6 is identical to version 2, no logo; versions 3-5 remain in its history. Rename form checked at phone width. Fixed on the way: nothing had ever set the brand's logo record (D-43).
  - Not tried: an export or render containing the logo; uploading a new file from the logo picker (upload in the media library first); another brand's picture in the browser (refused in API tests).
  - Note: drafts written under the old name are not listed as affected by a rename.

- Campaigns (106, 64, 65), now V: **campaign → Overview → Schedule this campaign** shows every topic with when and where it will go, or why not, then schedules one at a time. **Brief & settings → Use these settings for new campaigns**; the builder starts from them and can forget them. The review window now shows an approve-by date per topic, warns once it starts, keeps unapproved posts out of campaign scheduling, and makes drafting start early enough. No database change. Browser-checked against the local database with the stub LinkedIn account in dry run: two hand-written posts (one approved, one waiting) scheduled for their days, a second look offered nothing twice, defaults saved, a campaign created from them carried them, forgotten again, phone width. Test campaigns removed, their schedules cancelled and drafts archived. The check found two older faults, both fixed (D-44, D-45).
  - Not tried: starting from a strategy brief with defaults saved; two accounts on one channel (the account choice); a refused post in the list; earlier drafting under the review window (needs AI; the rule has a unit test). There is no reminder message when a window starts, and single-post scheduling is unchanged.
  - Full page loads in the test browser took up to 140 seconds before the page asked for data, while moving between screens stayed quick. The test pane was hidden and the Mac was using over 9 GB of swap; not measured in a visible browser or a production build.

- Regeneration and cost preview (26, 70, 71, 88, 90). **Brand Kit** lists AI drafts written with details that have since changed; **Content** lets you tick drafts; **campaign → Content → Rewrite campaign drafts**. All three show what each draft costs or why it is left alone before anything is spent. The editor, campaign topics and topic buttons show costs. 70 and 90 are V; 26, 71 and 88 are built and B, because the rewrite itself needs an AI model that has never been connected. Browser-checked against the local database with labelled throwaway drafts and topics typed by hand and marked as model-written only so there was something to price (removed afterwards); no job was started and no credit used. Phone width checked for the content list. Fixed on the way: D-46 to D-48. No database change.
  - Not tried: an actual rewrite; the list of started or refused drafts after pressing the button (button is off without a model; the server side has API tests); more than 50 drafts.
  - Note: the older notice after approving a Brand Kit that counted affected drafts is replaced by the list on the same screen.

- AI through OpenRouter ([40](40-ai-integration.md), [evidence](evidence/local-ai-offline/20261127.md)). Adapter, per-request/per-job/daily caps with queueing and 429 backoff, per-task model table, Arcatic's account and customers' own accounts, AI state on screens, model evaluation harness, key script, secret scan. Migration `0031` is applied to the local test stack only. Items 26, 71, 83-85 and 87-89 ran end to end against an offline stand-in and **stay B: no real model has been called**.
  - Waiting for you: put your OpenRouter key in (`bash scripts/ai/set-openrouter-key.sh`), run `pnpm eval:ai`, have someone who reads Telugu check the outputs, then choose models. Decide `AI_DATA_COLLECTION` (deny by default; many free models need allow, which must not be used with real customer data) and any platform fee for customers' own accounts (none by default).
  - Not built: direct provider adapters, customers' own provider keys, an operator screen for the installation's model table.

- AI with a real model ([40](40-ai-integration.md), [evidence](evidence/local-ai-real/20261127.md)). Free models only, $0 charged. Four candidates compared (two never answered); extraction, strategy, drafting and rewrite routed to one free preview model at low effort, on the local test stack. Real use found and fixed: the prompt never mentioned the disclaimer; language was passed as a code; a runaway answer had no retry; an unchanged "translation" was saved and charged. 26, 71, 73, 80, 83-85 and 87-89 are now V (local).
  - Decided 2026-11-27: companies that keep prompts stay refused, test data included.
  - For you to decide: a Telugu reader for the outputs; lowering the key's spend limit if you like.
  - Not verified: customers' own accounts against the real service, paid models, embeddings, hosting.

- Second real-model pass ([evidence](evidence/local-ai-real/20261127.md#second-pass-later-the-same-day-api-unless-stated)): strategy, weekly plan, knowledge summary, repurposing and most writing formats through the API; 84 IDs are now V (local). Nine faults found and fixed, among them a charge for an empty answer and a guided form that showed nothing when its job failed. The 50-a-day limit was reached and held.
  - Weak with this free model: case studies, over-long ad and button text. Captions need a model that reads pictures. On 2026-11-27 you chose to keep refusing companies that keep prompts, even for test data, so captions wait for a suitable model (a paid one needs your approval first).
  - Not re-run after their fix: the brief's banned words, hashtags, short-video chapters.

- Review-window reminder ([evidence](evidence/local-programme/review-reminder-20261127.md)): approvers are notified when a window starts; checked on the real database and on screen, not yet by the 15-minute timer.

- Landing pages (182, [evidence](evidence/local-programme/landing-pages-20261127.md)): you chose on 2026-11-27 to have Arcatic serve them itself, with nothing new installed. An approved draft opens at `/p/<address>` without signing in; checked on the local test stack at phone and desktop widths. Migration `0032` is on that test stack only.
  - Before using it for real: approve `0032`, host the API, and decide who handles complaints about a public page ([37](37-privacy-legal-checklist.md)).

- Screen checks of six built features ([evidence](evidence/local-programme/screen-checks-20261127.md)): 18, 27, 59, 66, 104 and 111 are now V (local). Found and fixed: a language picked in the questionnaire never reached the creation screens and could not be changed later; clearing a topic's angle or call to action kept the old words; a source's title and tags could not be changed; a calendar day hid posts behind a "+1 more" that did not open.

**Five unverified areas driven on screen** ([evidence](evidence/local-programme/drive-through-20261127.md)): questionnaire (1-3, 184), media library (39), campaign timeline (49), audio volume, fades and removal (93-94), several brands (167). No AI or paid call. Six faults found and fixed, among them a brand switcher that showed the wrong brand name and a replaced picture that kept showing the old one. The website step used a made-up site, and the several-brands run used the 3-brand plan on the test stack.

**The 16 built, unverified features** ([evidence](evidence/local-programme/unverified-batch-20261127.md)): 168, 169 and 171 are now V (local); 13 stay U. No model or paid call. Found and fixed: accepting an invitation ignored the seat limit (migration `0033`, test stack only), a failed topic hid its reason, Insights left out today's website and follower figures and used India time for every brand, and an unfindable address showed "Something went wrong."
  - Needs you: approval to import one small public image (43); approval before `0033` goes to demo or staging.
  - You decided (2026-11-27): hand-entered test figures do not count, so the Insights IDs (121, 125-129, 131-132) stay unverified until a platform supplies data.
  - Needs model calls: 72, 134-135, 144.

**Video references (57)**: a campaign, and a caption, can now take one video from the library; AI drafting sees three still frames from it and is told it has not heard the sound. Tested with a real FFmpeg on a generated clip; moved from Partial to Externally blocked ([evidence](evidence/local-programme/video-references-20261127.md)): it needs a model that reads pictures. Also fixed: the drafting job took a reference file from another brand of the same workspace.
  - Later, with your approval, the Temporal test server was downloaded again: the full test suite passed, and both pickers and the worker's frame sampling were checked on the real stack. That found and fixed one more fault: a file picked under Caption was still sent after switching to another type.
  - Not checked: a real model on a frame.

**Social posts as reference material (34-35)** ([evidence](evidence/local-programme/social-references-20261127.md)): the audit said "Not built", but pasting a post already worked. Added: importing the published posts of a connected account. 35 is now U (a real model has not yet used such a post) and 34 P (only posts sent through the publishing service, checked against a local stand-in, not a real Postiz). Counts: V 104, U 14, P 2, M 3, B 62. No model or paid call. Also fixed: disconnecting a channel the publishing service had already dropped failed with a raw error, there was no button to disconnect the publishing service, and a failed re-read hid its reason.

**Google Analytics (130)** ([evidence](evidence/local-programme/google-analytics-20261127.md)): built as an analytics source beside Matomo; moved from Missing to Externally blocked. It needs your Google service account to be checked: no request was sent to Google. Counts: V 104, U 14, P 2, M 2, B 63. Also fixed: a failing website or ad source never showed "error" in Settings.
  - Needs you: approval before migration `0034` goes to demo or staging; to verify it, a service account with Viewer access to a GA4 property (you add the key yourself in Settings → Channels).

**Image by URL (43)** ([evidence](evidence/local-programme/image-by-url-20261127.md)): you approved importing one real public image; 43 is now V (local). The image was deleted afterwards. Counts: V 105, U 13, P 2, M 2, B 63.
  - The address in the old user agent was not your domain; replaced (next entry).

**ArcaticBot identity and manners** ([evidence](evidence/local-programme/bot-identity-20261127.md)): the app now reads other sites as `ArcaticBot/1.0 (+https://arcatic.vercel.app/bot)`, set by `PUBLIC_SITE_URL`. Every read, including image import and the crawler jobs, checks `robots.txt` first and is paced (1 s per site, `Crawl-delay` up to 10 s). A public `/bot` page was added to the web app. **Not deployed**; no status or count changed. Tests: web 39, integrations 47, ai 73, core 392, api 306, jobs 132 + 1 skipped, database 10.
  - Needs you: nothing is served at `arcatic.vercel.app` yet, and the name is not reserved for you; a contact address for the page (`BOT_CONTACT_EMAIL`); approval to deploy.
  - Not re-checked: 43's import from a real address was run before the `robots.txt` check was added.

**Publishing check** ([evidence](evidence/local-programme/publication-check-20261127.md)): the whole local history, amended commits included, holds no real credential. The empty public repository `arcatic-marketing-os` exists with secret scanning and push protection on. **Nothing pushed.**
  - Done with your approval: server address, staging hostnames and a local folder path removed from the history of both branches (commit ids changed; unredacted tips kept in local recovery refs).
  - Pushed with your approval (2026-11-27): `production-completion` at `b47e092` is `main` of `theja-36/arcatic-marketing-os`; no secret-scanning alerts when checked. Later commits stay local until you approve another push.
  - Needs you: what to do with the older public repository.

**Vercel and hosting preparation** ([plan](41-vercel-and-hosting.md)): only `apps/web` goes to Vercel. `apps/web/vercel.json` added (automatic Git deployments off); nothing deployed, bought or pushed.
  - Found and fixed: with no API address, a signed-in person was sent back to sign-in without a message and pages looked like an empty account. The app now says it is not connected or cannot reach its server (checked in the browser; 2 new tests).
  - GitHub's run on the pushed commit `b47e092` passed (TypeScript, Python and database jobs). Its only warnings are that four actions still target Node 20.
  - Needs you: push approval (the Vercel setting and this fix are local only), and not pressing Deploy until `BOT_CONTACT_EMAIL` is set.

**Second push and a flaky test** (2026-11-27): `fe87733` pushed with your approval; no Vercel project existed, so nothing deployed. GitHub's TypeScript job then failed on one timed-out test (database and Python passed).
  - Cause, reproduced locally: the test cancelled while a short progress step was finishing; the in-memory Temporal test server rejects that (`ACTIVITY_UNKNOWN`) and the run sticks. Two tests now wait for the long step before cancelling. Jobs tests pass (132, 1 skipped).
  - Not established: whether a real Temporal server ever behaves this way. Check job cancellation on hosted staging.

**Real-model checks** (2026-11-28, [evidence](evidence/local-ai-real/20261128.md)): through the API with the free model; 10, 35, 72, 134-136, 143 and 144 are now V (local). Counts: V 113, U 8, P 1, M 2, B 61. Four faults found and fixed: writing rules copied into a brief and a case study; a chosen reference source silently dropped; and that path skipping the private-source rule (covered by a unit test only).

**Guided screens, visuals, editing, repurposing and search drafts** (2026-11-28, same evidence): 75, 138-140, 152-156, 162, 163, 176 and 177 are now V (local). Counts: V 126, U 8, P 1, M 2, B 48.
  - Faults real use found, all fixed: “n/a” written into empty fields; a profile picture showing three letters of the name, then lacking its disclaimer; “add a section” replacing a section; a model’s planning notes landing in an article, which also dropped its FAQs; the closing paragraph repeating the opening; Brand Kit evidence shown as stored data; a 400 × 400 export coming out 399 × 399.
  - 40 of the day’s 50 model requests used. No paid call.
  - Afterwards: typecheck 9/9, 1010 tests passed and 1 skipped, secrets scan clean. Test data removed and the plan’s brand limit restored; servers and test containers stopped.
  - Pushed with your approval as `2e7ea2b`; GitHub’s TypeScript, Python and database jobs passed. No Vercel project existed, so nothing deployed.

Next: nothing more can be checked with a text model alone. What is left needs one of your approvals or accounts (§4).

**Vercel project** (2026-11-28): **not created.** The connection was refused (403) by both of its create operations; nothing was changed in Vercel, which has no project and no deployment.
  - Settings and placeholder variables are in `infrastructure/vercel-project.json` and `vercel-settings.json`; the commands are in [41 §3.1](41-vercel-and-hosting.md) and have not been run.
  - `/bot` now answers 404 until `BOT_CONTACT_EMAIL` holds an address (checked on the development server; 1 new test). Pushed with your approval as `4e4f90a`; GitHub’s TypeScript, Python and database jobs passed.

**Re-check of 144, 143, 35 and 72** (2026-11-28, [evidence](evidence/local-ai-real/20261128.md)): on the later code. Two faults came back or appeared (a writing rule in a brief; the instruction as a case study's challenge) and one was new (a brief of "x" in every field). All three fixed; no status or count changed. 134-135 were not re-run.
  - The day's 50 model requests are used up. Throwaway data removed; servers and test containers stopped. Pushed with your approval as `8982bca`; GitHub’s TypeScript, Python and database jobs passed.
  - Worth knowing: this free model often runs past the length limit, and a campaign topic that meets the daily limit is marked failed rather than left for the next day.

**Vercel, what really happened** (2026-11-28, read from the commit statuses on GitHub). **Earlier entries saying that no Vercel project existed or that nothing was attempted are wrong:** the Vercel connection cannot see this team's projects, and its empty lists were taken as fact.
  - A project `arcatic-marketing-os` has built on every push since 2026-11-27 21:07 UTC. Every build failed, so it published nothing seen.
  - A second project, `web` (made by you in the dashboard), deployed `8982bca` successfully at 08:28 UTC. The same commit failed in the first project, so the repository builds; the failure lies in that project's setup (its log was not read).
  - Checked afterwards with your sign-in ([41 §3.2](41-vercel-and-hosting.md)): `web` matches on framework, root directory, repository and branch; it differs on name and has no environment variables. Its Node.js setting was 26.x; changed to 22.x with your approval (applies from the next deployment; none was started). Live, app pages answer 500 and `/bot` 404. The failing project is gone.
  - Production build on this Mac: without variables, `/` and `/sign-in` answer 500; with the placeholders, sign-in loads. `/bot` is 404 in both.

**Documents: TXT and CSV** (2026-12-04, [evidence](evidence/local-programme/documents-txt-csv-20261204.md)): uploaded, read and found by search in the browser on the real stack. 30 and 31 move from B to P; PDF and office files still need the Docling service. Counts: V 126, U 8, P 3, M 2, B 46.

**Real Temporal server** (2026-12-04, [evidence](evidence/local-programme/real-temporal-20261204.md)): the dev server image (40 MB, your approval) ran locally. The three schedules were created and ran; 68 is now V (local). Counts: V 127, U 8, P 3, M 2, B 45.

**WordPress publishing** (2026-12-04, [evidence](evidence/local-programme/wordpress-local-20261204.md)): a local WordPress (your approval, 364 MB) received two approved posts, one with a featured image; 119 is now V (local). Counts: V 128, U 8, P 3, M 2, B 44.

**Matomo and Mautic** (2026-12-04, [evidence](evidence/local-programme/matomo-mautic-local-20261204.md)): local servers (your approval). Website visits and email sends, opens and a click flowed into the app and its Analytics screen; 120, 123 and 124 are now V (local). Counts: V 131, U 8, P 3, M 2, B 41.

**PDF and Word documents** (2026-12-04, [evidence](evidence/local-programme/docling-documents-20261204.md)): a local Docling (your approval). Found and fixed: the app gave up on Docling after about a second, so every PDF "timed out". 30, 31, 56 and 161 are now V (local). Counts: V 135, U 8, P 1, M 2, B 39.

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

**Security and money fixes** (2026-12-01, from a fresh code audit; defects D-49 to D-56 in [30 §2](30-production-audit.md)): brand limits could be lifted by a limited admin or sidestepped with an API key; keys outlived their creator's membership; a credit-pack request could be replayed to get a bigger pack than was invoiced; seasonal events leaked across tenants through API keys; a specialist could delete other customers' files; media storage ignored brand limits; trial credits could be farmed. All fixed with tests, each new test checked to fail on the old code. Typecheck 9/9; 1,024 tests passed, 1 skipped; all 35 migrations, row-level security and grants pass on the throwaway database.
  - Migration `0035` is in the repository only: **not applied** to the local demo stack, staging or anything hosted. Needs your approval, like `0022`–`0034`.
  - Not run: the new storage policies on a real Supabase stack (the throwaway database has no storage schema; the path rule they call is tested).
  - Still open from the same audit, not fixed here: `/jobs/generations` can write a draft of another brand; push endpoints accept any HTTPS address; 500 errors return database messages; WordPress, Mautic and Matomo connections can't resolve host names; credit holds expire after 2 hours while some jobs run longer; one task queue for everything; no workflow versioning.

**Full UI redesign, "festive doorstep"** (2026-12-01; you approved the direction from a concept screen, light and dark both). Design rules and tokens: [29](29-design-system.md).
  - New look everywhere: warm paper neutrals with one saffron-vermilion accent; Bricolage Grotesque headings, Figtree text, Anek Telugu for Telugu; a night version of every illustration in the dark theme.
  - Art, all drawn in code (no image files or licences): the doorstep scene (toran, diyas that flicker, a muggu that draws itself, sun by day, moon and stars by night) on Home, sign-in and onboarding; 28 spot illustrations for empty states and page headers; the muggu as logo, loader and progress line; marigold petals when something is approved, scheduled or published.
  - Shell rebuilt: grouped sidebar (Make / Grow), brand picker, credits, an account menu with **sign-out** (missing before), workspace switching and day/night choice; phone bottom bar with a Create button and a More sheet.
  - Every page restyled (48 routes), with skeletons instead of "Loading…", illustrated empty states, and the browser's confirm() replaced by the app's own dialog. Behaviour unchanged except: an expired sign-in link now says so; plan changes, cancelling a plan and buying credits ask before acting; job cancel and the system check report failures; `/m` with no workspace is no longer a dead end.
  - Added: `motion` 12.43.0 (MIT) for transitions; new PWA icons.
  - Checked: typecheck 9/9 and 1,024 tests; production web build; `node scripts/ui/smoke.mjs` — 46 routes × desktop/phone × light/dark, 0 hard failures (the one note left, workspace onboarding with a failing or slow server, was there before); `node scripts/ui/journeys.mjs` 16/16 (one step now clicks the app's own confirm dialog). Every page also looked at in a browser at 1440 wide against the fixture backend (an empty workspace), phone width and dark theme on a sample. Screenshots: `docs/evidence/ui/`. **Not checked:** populated screens on the real database, real phones, Safari/Firefox, screen readers. The Brand Kit page could not be seen with content: the fixture has no kit for its brand (it shows "couldn't be opened", as before).
  - **Real-database check (2026-12-03).** With your approval, the local test stack (`../.verify-stack`) was backed up (`../backups/2026-12-01-verify-stack/before-0031-0035.sql`) and migrations 0033–0035 were applied there (0031–0032 were already applied; staging untouched). `pnpm demo:verify`: all OK. Looked at with the demo data, signed in as the owner: Home, Brand Kit (with content), Knowledge, Content list and editor, Review, Calendar, Planner, Campaigns and a campaign, Strategy, Analytics, Community, Services, Media library, Team; phone and dark theme on Review and Calendar. Two fixes from it: Strategy hides failed attempts behind a "N failed attempts" link (the demo had 9 cluttering the list); Calendar opens in Agenda on phone widths (the month grid is 822px wide). Not seen on the real stack: the service desk as staff (its API reads pass), and the journeys were not re-run after these two fixes.

**UI restyle, "ink and paper"** (2026-12-04; you found the festive look too artistic and cluttered and approved a comic + minimal + premium concept). Design rules: [29](29-design-system.md) v3.
  - Paper and ink with one orange-red accent; one comic panel (ink outline, hard shadow) per page; a speech-bubble mascot and logo; empty states speak in a speech bubble. Festival art (toran, diyas, muggu, doorstep scene, petals) removed; component names kept so callers didn't change.
  - Less clutter everywhere: no header art or context lines, notices cut to one line (facts kept), coloured icon tiles removed, lists as rows. Home: one to-do panel, reviews, last 30 days, the week, the lead campaign, and a one-line set-up strip. Phones: the top Create button is hidden (the bottom bar has one).
  - Checked: typecheck 9/9; all tests pass; `node scripts/ui/smoke.mjs` 46 routes × desktop/phone × light/dark, 0 hard failures; `node scripts/ui/journeys.mjs` 16/16 (one sentence a journey reads had been reworded and was restored). Looked at with the demo data on the local test stack: Home (light, dark, phone), sign-in, Calendar, Brand Kit, Create, Analytics, Billing, Review (dark), the content editor. **Not checked:** every page by eye on the real stack, real phones, Safari/Firefox, screen readers.

**Deeper onboarding and the daily brief** (2026-12-04; first two items of the product-versus-vision audit). Details: [42](42-onboarding-depth-and-daily-brief.md).
  - Onboarding asks by business size (solo, small, medium, large): team, budget, locations, differentiators, customer groups, departments; competitors with a web address land on the SEO page.
  - Daily brief page, nightly workflow (7:00 am IST), in-app notice to owners and admins, Home link. Built from our own data, no model, no credits.
  - Migration `0036` applied to the local test stack only (backup `../backups/arcatic-verify-before-0036-20261204-1028.dump`); staging untouched, nothing pushed.
