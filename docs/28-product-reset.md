# 28 — Product reset: baseline, competitor evidence, repo decisions

Written 2026-11-19. Scope: the "premium product" programme. This file is the single checkpoint for evidence and decisions; implementation progress is in §7.

## 0. Two things to know first
1. **There is no 185-item list.** `docs/22-capability-matrix.md` already says so: no file in the repo or the parent folder contains a numbered 185-item scope (searched 2026-11-19). The only scope on record is the phase scopes in `docs/09-build-plan.md` and acceptance criteria in docs 10–21. I have **not invented** a 185 list. Until one is supplied, the matrix in doc 22 stays the baseline and competitive gaps below are numbered **G1…** as separate requirements, so nothing is renumbered when the real list arrives.
2. **Competitor evidence is documented-only.** I read public marketing pages, help-centre articles and Buffer's own blog/changelog. I did **not** use any authenticated Blaze or Buffer account, so nothing below is "observed in the product". Third-party reviews are marked as such and not relied on for parity claims.

## 1. Baseline of the current app (rendered in the built-in browser, desktop 1440×900, 2026-11-19)
Screens reviewed: sign-in, Home, Brand Kit, Content list, Calendar, Analytics (screenshots taken); every other route only loaded over HTTP (200) and is **not** visually reviewed.

| Area | Finding | Evidence |
|---|---|---|
| Shell/navigation | Workspace sidebar (13 text links) **plus** a 17-tab horizontal strip per brand. Same concept appears twice (e.g. Calendar and Review in the strip, Channels/Billing in the sidebar). No brand switcher; brand context is only in the URL. | Home, Brand Kit screenshots |
| Visual identity | Generic dark admin template: near-black surfaces, one teal accent, 11–12 px text, no display type, no iconography, uniform card chrome. | all screenshots |
| Home | Three stat cards and a raw job list ("ingest.text succeeded"). No upcoming work, approvals, campaign progress or next action. | Home screenshot |
| Brand Kit | Dense list of fact cards with Edit/Clear text buttons. No visual identity preview (colours, type), no voice-trait view, no source citation display at a glance. Strong data model, weak presentation. | Kit screenshot |
| Content | Plain table; status chips tiny. No preview, no channel context. | Content screenshot |
| Calendar | Functional month grid with status filters and a "not scheduled" rail; items are truncated 9 px text; **no drag-to-reschedule** (no drag handlers outside the video stage), no queue/list view, timezone not visible. | Calendar screenshot, grep |
| Analytics | Real charts and breakdown table exist, readable; small type, little hierarchy. | Analytics screenshot |
| States | Mixed: some skeleton-less "…" placeholders, errors as bare red text. | code review |
| Mobile/a11y | Not assessed visually in this pass. Existing: PWA shell, `/m` hub. Focus rings, contrast, keyboard paths unverified. | — |
| Placeholders | Community, comment replies, platform previews, queue slots, suggested times do not exist. | grep, route list |

## 2. Information architecture decision
Proposed: Home, Brand, Knowledge, Campaigns, Studio, Calendar, Community, Insights, Services, Settings.
Validated against real workflows and code:

| Item | Decision | Why |
|---|---|---|
| Home, Brand, Knowledge, Campaigns, Studio, Calendar, Insights, Services, Settings | **Keep** | Each maps to existing backend (kit, sources, strategy+campaigns+planner, create/content/review/repurpose/videos, calendar+schedules, analytics+insights+SEO+ads, services, channels/team/billing). Per-brand tab strip collapses into these sections as secondary tabs. |
| **Community** | **Added in Milestone 4** (was withheld in Milestone 1) | It now has real storage, a reply workflow and a capability matrix. It still reads **no** comments from any network (G3 remains open for provider ingestion). |
| Workspace + Brand | Top bar workspace/brand switcher | Brand context was only implicit. |

## 3. Competitor evidence matrix
Legend: **D** = documented by the vendor, **R** = third-party report (not relied on). "Observed" is always *not observed* (no authenticated access).

| ID | Capability | Source | Documented behaviour | Arcatic today | Gap | Proposed implementation | Verification criteria |
|---|---|---|---|---|---|---|---|
| G1 | Website → brand onboarding | [Blaze: create a brand kit](https://help.blaze.ai/en/articles/11386914-how-to-create-a-brand-kit) (D) | Paste URL → scan → confirm logos/colours/fonts → review voice traits (add/remove) → add source materials (sites, social, text, PDF/Word) → update kit | Onboarding wizard + Firecrawl/AI extraction (U, needs AI creds); kit editor | No guided confirm-assets step; no voice-trait chips; no visual preview | New Brand workspace: Profile / Voice traits / Visual identity (live swatch + type specimen) / Sources, each fact showing citation | With AI creds: analyse a public site end-to-end; without: manual path completes and kit approves; a11y pass |
| G2 | Content plan with scheduled generation | [Blaze FAQ/help](https://help.blaze.ai/en/articles/9545333-navigating-your-workspace) (D); production-schedule claim (R) | Content Plan lists campaigns, editable upcoming topics; generation triggers on a schedule or on demand | Strategy → campaigns → topics → campaign runner (V in DB, U on Temporal schedules) | Campaign page is split across Strategy, Campaigns, Planner, Calendar | Single Campaign workspace: brief, audience, channels, cadence, topics, allocation, progress | Create campaign → topics → generate (AI) → drafts land in review; blocked-AI state clear |
| G3 | Community inbox | [Buffer Community](https://buffer.com/resources/introducing-community/), [support](https://support.buffer.com/article/921-engaging-with-community-comments-in-buffer) (D) | Unified comment inbox over 10 channels; reply, like, saved replies (1,000 chars, org-wide), filter by post, AI draft replies, hourly unreplied email; X/Bluesky limits documented | **Missing** | Entire feature | Provider capability matrix first (what each API allows); inbox + saved replies over Postiz/Graph where permitted; AI drafts need AI creds | Per-provider: fetch comments, reply, permission-missing vs zero-results distinct states |
| G4 | Per-channel customisation in composer | [Buffer scheduling help](https://support.buffer.com/article/644-how-do-i-schedule-posts-for-multiple-social-channels-at-the-same-time) (D) | One post, many channels; per-channel caption/hashtags/link/time; each becomes its own post in that channel's queue | Per-channel `channel_settings` + validation (V in DB); no UI for variants | No variant editor, no live preview | Studio composer with channel tabs, shared draft + per-channel overrides, platform previews (original design), validators inline | Edit variant → validation report changes → schedule persists per channel |
| G5 | Queue + scheduling modes | [Buffer scheduling posts](https://support.buffer.com/article/642-scheduling-posts) (D) | Next Available, Prioritize, Set date/time with suggested slots, Now; calendar is a view of the queue; List and Board views | Absolute-time schedules only | No queue slots, no list/board view | Calendar workspace with Calendar/List/Queue views; queue slots per channel (internal); suggestions only from real metrics (else off) | Reschedule persists; queue order stable; timezone shown |
| G6 | Drag to reschedule | Buffer calendar (D, general) | Calendar view of scheduled posts | None | No drag | dnd with keyboard alternative; optimistic update + server validation | Drag changes `publish_at`; keyboard move works; failure reverts |
| G7 | Approvals | [Blaze navigation](https://help.blaze.ai/en/articles/9545333-navigating-your-workspace) (D: optional, Growth plan) | Optional human checkpoint | Approval queue, decisions, comments (V) | Presentation | Review inbox inside Studio with diff and checklist | Approve/changes round-trip with roles |
| G8 | Brand assets as first-class | Blaze brand kit (D) | Logos, colours, fonts, images/videos usable in content | Media library; kit visual facts | Assets not surfaced in editor/previews | Media panel in Studio filtered by brand; kit colours/fonts drive previews | Preview uses kit colours/fonts |
| G9 | Home shows performance + generated content | Blaze Home (D) | Recent performance metrics and generated content | Three stat cards | Everything | Command centre (this programme, M1) | Labels sample metrics when workspace is demo |
| G10 | Analytics + learning loop | Blaze "Learning Loop" (D, thin) | Performance insights refine the plan | Insights table, accept/dismiss (V); automatic learning not proven | No evidence of automatic learning | Keep human-approved insights; never claim automatic learning | n/a |
| G11 | Paid ads management | Blaze (D; "unclear if standard") | Google/Meta ad creation | Approval-gated ads scaffolding (U/B) | External-blocked | Keep gated; show blocked state | n/a |
| G12 | Mobile composing/scheduling | [Buffer mobile scheduling](https://support.buffer.com/article/632-scheduling-posts-on-the-buffer-mobile-app) (D) | Tailored posts per network on mobile | `/m` hub (approvals/services); no compose | Composer on small screens | Responsive composer; no native app | Phone-width walkthrough |
| G13 | Channel groups, suggested times | Buffer (D) | Groups (paid), time suggestions | None | Both | Groups = saved channel sets (internal); suggestions only when ≥N real posts exist | Hidden when no data |

**No parity claim is made.** Blaze/Buffer features that Arcatic lacks are listed above; features Arcatic has are verified only to the level in doc 22.

## 4. Open-source decisions (evaluated via GitHub API 2026-11-19; licence text read where the API said NOASSERTION)
Only relevant facts are recorded; "stars" were not used to decide.

| Category | Candidate (repo, release/commit) | Licence | Health (pushed / open issues) | Decision | Notes |
|---|---|---|---|---|---|
| Social publishing | [gitroomhq/postiz-app](https://github.com/gitroomhq/postiz-app) v2.26.0 (also local `postiz-app-main`) | AGPL-3.0 | 2026-11-18 / 204 | **Keep (separate service)** | Run unmodified, HTTP only (already the design). Needs provider app approvals; not installed here. |
| Social publishing | [inovector/mixpost](https://github.com/inovector/mixpost) 2.6.0 | MIT (Lite); Pro is commercial | 2026-03-16 / 36 | **Reject for now** | PHP/Laravel stack, slower cadence, adds a second scheduler. |
| Editor | [ueberdosis/tiptap](https://github.com/ueberdosis/tiptap) v3.34.0 | MIT (core) | 2026-11-19 / 945 | **Integrate later, narrowly** | Our content is a typed block doc validated server-side; TipTap only as the *text surface inside a block* when AI-selection tools land. Pro extensions are paid; avoid. |
| Editor | [facebook/lexical](https://github.com/facebook/lexical) | MIT | 2026-11-19 / 532 | **Reject** | Overlaps TipTap with no gain. |
| Editor | [TypeCellOS/BlockNote](https://github.com/TypeCellOS/BlockNote) | MPL-2.0 core; `xl-*` packages GPL/commercial (LICENSE.txt) | 2026-11-19 / 181 | **Reject** | Licence mix; block model differs from ours. |
| Canvas | [fabricjs/fabric.js](https://github.com/fabricjs/fabric.js) v740 (pinned 7.4.0 in repo) | MIT | 2026-11-17 / 476 | **Keep** | Already used by the visual editor. |
| Canvas | [konvajs/konva](https://github.com/konvajs/konva) | MIT (LICENSE text read) | 2026-11-16 / 3 | **Reject** | No reason to run two canvas libraries. |
| Calendar | [fullcalendar/fullcalendar](https://github.com/fullcalendar/fullcalendar) v7.1.5 | MIT (premium scheduler/resource views are commercial) | 2026-11-12 / 1083 | **Reject for now** | Month/week/list we need is small; custom grid + dnd-kit keeps the design system in control. Revisit if week/day time-grid drag becomes costly. |
| Drag and drop | [clauderic/dnd-kit](https://github.com/clauderic/dnd-kit) | MIT | 2026-10-31 / 162 | **Integrate** (calendar reschedule, queue ordering) | Has keyboard sensors for accessible drag. |
| Drag and drop | [atlassian/pragmatic-drag-and-drop](https://github.com/atlassian/pragmatic-drag-and-drop) | Apache-2.0 | 2026-11-19 / 104 | **Reject** | Weaker keyboard story out of the box. |
| Charts | [recharts/recharts](https://github.com/recharts/recharts) v3.11.0 | MIT | 2026-11-19 / 473 | **Defer** | Existing hand-built SVG `LineChart` works; adopt only if a chart type needs it. |
| Icons/UI primitives | [lucide-icons/lucide](https://github.com/lucide-icons/lucide), [radix-ui/primitives](https://github.com/radix-ui/primitives) | ISC / MIT | active | **Integrate lucide-react** | Consistent icons; no UI kit is imported wholesale. |
| Document ingestion | [docling-project/docling](https://github.com/docling-project/docling) (local v2.150.1) | MIT | 2026-11-19 / 1066 | **Keep** | Already integrated as a service. |
| Document ingestion | [Unstructured-IO/unstructured](https://github.com/Unstructured-IO/unstructured) | Apache-2.0 | 2026-11-17 / 453 | **Reject** | Overlaps Docling. |
| Audio | [SYSTRAN/faster-whisper](https://github.com/SYSTRAN/faster-whisper) | MIT | 2026-11-12 / 19 | **Keep (service)** | Planned service; not run here. Model weights have their own terms. |
| Video render | FFmpeg (local) | LGPL-2.1+/GPL by build | — | **Keep** | Not installed on this Mac → render blocked locally. |
| Video render | [remotion-dev/remotion](https://github.com/remotion-dev/remotion) | Custom: free for individuals/small teams, **company licence for others** (LICENSE.md) | 2026-11-19 / 206 | **Reject pending legal review** | Commercial-use terms need a decision by the owner. |
| Video render | [midrender/revideo](https://github.com/midrender/revideo) | MIT | 2026-07-15 / 63 | **Reject for now** | Overlaps the existing FFmpeg+canvas path. |
| Observability | [langfuse/langfuse](https://github.com/langfuse/langfuse) (local copy) | MIT core, `ee/` commercial | active | **Keep (optional)** | Not running locally. |
| Crawl | [firecrawl/firecrawl](https://github.com/firecrawl/firecrawl) | AGPL-3.0 | active | **Keep (separate service)** | Self-host is heavy (Redis, RabbitMQ, Playwright…); not run here. |

Licence caveat: this table is engineering triage, not legal advice. AGPL/GPL components stay separate processes; Remotion, BlockNote xl-* and FullCalendar premium require owner/legal review before any use.

## 5. Design direction (original)
"Studio-editorial": warm paper/ink neutrals, a deep ink green-black dark theme, one saturated signal colour for action and a second quiet accent for brand-controlled content; display serif for headings (Fraunces), Geist for UI; 4/8 spacing, hairline borders, soft layered elevation; every status has an icon + text, never colour alone; motion ≤200 ms and removed under `prefers-reduced-motion`.

## 6. What "complete" means here
A feature is **verified** only with recorded evidence of an end-to-end run on real local components. Anything that needs AI credentials, social-platform approval, a GPU, ffmpeg, or a paid provider is **externally blocked** and shown as such in the product (Settings → Integrations) — no handwritten text is ever labelled as AI-generated.

## 7. Implementation checkpoint

### Milestone 1 — design system, shell, flagship slices (2026-11-19)
Done and **visually verified in the built-in browser** (desktop 1440×900, dark and light; screenshots taken during the session, not archived in the repo):
- Tokens (`packages/ui/src/tokens.css`): paper/ink light theme, midnight dark theme, type (Fraunces display + Geist UI via next/font), radii, elevation, motion with `prefers-reduced-motion`. Theme toggle (system/light/dark) with no flash on load.
- UI primitives restyled; new `PageHeader`, `Metric` (with a `sample` marker), `Skeleton`; `Badge` always shows a dot + text.
- New shell (`app/w/[workspaceId]/layout.tsx`, `lib/nav.ts`): left rail on desktop, bottom bar on small screens, brand switcher, Create button, section tabs. The old 17-tab strip is gone; `BrandTabs` is a no-op so every existing page inherits the new navigation. Community is **not** in the nav (no backend).
- **Home** command centre: next best actions derived from real state (reviews, changes requested, topics without drafts, AI/channel set-up, Brand Kit completeness), review queue, 14-day agenda, campaign progress, 30-day performance (marked *sample* in the demo workspace; says "no data" rather than zero when there is none), channel + readiness.
- **Brand**: identity preview (voice traits, do/avoid, preferred/blocked words, colour swatches, type, layout preview in the brand's colours) above the existing kit editor.
- **Studio editor**: live platform preview (Instagram/Facebook/LinkedIn/X/Threads/email/blog) with the same character limits the validator enforces and the "…more" fold.
- **Calendar**: month + agenda views, token styling, timezone shown, drag-to-reschedule (HTML5 drag; keyboard/AT path = "Move to" date field in Agenda). The API's rules are surfaced (e.g. "Topic is in production; it can't be edited now"), so only movable items are offered. *Drag with a real pointer was not confirmed in this environment (synthetic drag didn't fire the drag events); the date-field path was exercised end to end.*
- API: `GET /workspaces/:id/providers`, `not_configured` (503) guard for AI/crawler/image/video jobs, `topicId` on calendar content entries.

Not done yet (next, in order): Campaign workspace (brief/goals/cadence/topics/progress as one screen), Studio create flow redesign + per-channel variants, queue slots, Community (needs provider capability matrix first), Insights redesign, mobile and keyboard/axe audit across all pages, the per-capability audit with evidence (doc 22 stays the baseline), light/dark visual pass on every page, role-boundary regression run.
Known demo-data note: the seed no longer *starts* the demo campaign (starting launches a generation runner that needs an AI provider).

### Milestone 2 — the connected journey without AI or social credentials (2026-11-19)
Verified by `pnpm demo:journey` against the real local API + Postgres/RLS (evidence: `docs/evidence/local-journey/20261119132906.md`, 17/17 checks): plan topic → hand-written, brand-checked draft (new `POST /content/draft`, starter blocks per type, no credits) → Brand Kit rules fire on human edits → submission blocked until the checklist passes → submit → reviewer queue → role boundary (reviewer gets 403 creating drafts) → approve → export (`GET /content/:id/export?format=md|txt|json`) → scheduling shown as externally blocked (no real channel) → AI generation refused with 503 `not_configured`.
UI: Create hub has "Write it yourself" and an honest "AI drafting is not set up" state (guides labelled *needs AI model*); campaign topics get *Write by hand* / *Open draft*; the editor has export buttons.
Mobile pass (375×812, Home): fixed a horizontal overflow and a clipped top bar found in the browser; document width now equals viewport width. Other pages' mobile layouts are **not yet reviewed**.
Regression: core 207, api 148, web 18 unit tests pass; `pnpm demo:verify` loads every page and API read (see run log below).
**Still open:** persisted *schedule* in the connected journey (needs a connected channel → externally blocked; internal queue slots not built), Community, AI path (needs credentials), Campaign workspace consolidation, Insights redesign, per-capability audit rows with evidence, full a11y/mobile audit, a real-pointer drag confirmation for the calendar.

### Milestone 3 — Campaign workspace (2026-11-19)
Campaign list = portfolio cards (status, timing, goal, channels, progress). Campaign page = one connected workspace with four tabs:
- **Overview:** pipeline (Planned → Drafting → In review → Approved → Scheduled → Published, derived from real topic and content statuses), headline metrics, *Next up*, *What needs attention* (no draft, AI not set up, no channel, drafts awaiting review, each linking to the fix), channels × weeks **cadence grid** against the weekly targets, and the brief.
- **Topics:** weekly list with topic status plus linked draft status; edit, approve/retry/drop in bulk, *Write by hand*, *Open draft*, *Generate now* (disabled with a reason while no AI model is configured).
- **Content:** every draft in the campaign with review status and checklist result.
- **Brief & settings:** brief, audience, KPIs (labelled as targets, not results), context, channels, posts-per-week cadence per channel, knowledge references, drafting mode, review window. Start/Resume is disabled with an explanation when automatic drafting is on but no AI model exists.
Verified in the built-in browser (desktop; Home-style mobile check at 375 wide, no horizontal overflow): Overview, Topics, Write-by-hand (created a draft and landed in the editor), settings save (a KPI change was saved in the UI and read back from the database, then restored). `pnpm demo:journey` now also checks cadence + knowledge references round-trip (18/18, `docs/evidence/local-journey/20261119133836.md`).
Not done in this slice: the strategy→campaign creation wizard, audience definitions beyond the free-text brief, per-topic media references, and automatic generation (needs an AI model).

### Milestone 4 — Insights availability + Community (2026-11-19)
**Provider facts first** (`packages/core/src/community/capabilities.ts`, from the local `postiz-app-main` provider code, read 2026-11-19; release not pinned):
- Metrics come from each provider's `analytics()`/`postAnalytics()`. Providers with one: Instagram, Facebook, LinkedIn *pages* (not personal profiles), X, Threads, TikTok, YouTube, Pinterest, Google Business Profile. Others (e.g. Bluesky, Mastodon, Reddit, Telegram) provide none. The Facebook adapter's own comment records that Meta retired page impression/reach metrics on 2026-06-15, so "reach" there means unique media views. Instagram gives no impressions or link clicks.
- Postiz's `comment()` **publishes** a reply as the connected account (Instagram, Facebook, LinkedIn, X, Threads and others). **No Postiz method reads incoming comments**, and Arcatic has no direct integration, so *no channel can sync comments*. Direct integrations would need each platform's own app review/permissions — not assumed.
- Buffer documents the same kind of limits (X reply suggestions unavailable; Bluesky comments only on posts published through Buffer) — documented, not observed.
**Metric states** (`metricState`, unit-tested): *value / real zero / no data yet / not provided / reconnect needed / not connected* — an unsupported metric is never rendered as 0.
**Community** (migration `20261202000021_community.sql`, applied to the **local** database only; hosted staging is still at 20 migrations and would need your approval for 21): inbox with filters, comment detail, reply drafts checked against the Brand Kit (blocked words, channel length), "I sent this" (records what a person did; Arcatic does not send replies), saved replies (workspace-wide, 1,000 chars), manual comment import, and a *Channel support* tab showing the matrix with each channel's account state. AI draft replies are shown disabled (no model). Permissions reuse `content.read` / `content.update` (no RBAC change).
**Insights/Analytics:** data-source banner (sample vs connected vs none), per-channel availability table, link-click cells show *Not provided* where the adapter can't give them, sample insights are badged, copy keeps "nothing is applied automatically".
**Evidence:** `pnpm demo:journey` 33/33 (`docs/evidence/local-journey/20261119141435.md`), including: capability matrix claims no comment reading; hand-import + duplicate skip; reviewer can read but not write (403); non-member gets 403/404 at the API and **zero rows from PostgREST (RLS)**; blocked-word and over-length replies; failing replies cannot be recorded as sent; saved replies. Core 217 / api 148 tests pass. Visual: inbox, reply flow (draft saved, failing draft blocked, "I sent this" clicked in the UI), channel-support tab, analytics banner + availability table, and 375-wide no-overflow for both Community tabs.
**Still open:** provider comment ingestion (G3), real metric sync (needs connected accounts), AI reply drafts, comment notifications (Buffer's hourly unreplied email), sentiment (not built; not faked), an automated contrast audit of the new chips.
