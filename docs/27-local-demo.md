# Local demo walkthrough

A clearly labelled sample workspace ("[DEMO] Northwind Coffee (sample data)") on this machine, for evaluating the product before any hosted staging.
Nothing here uses a real customer, social account, ad platform, payment provider or inbox.

## Run it
Everything uses the existing local Supabase stack (`supabase start`, project `arcatic-os`).

| Piece | How | URL |
|---|---|---|
| Temporal | `temporal-test-server-sdk-typescript-1.26.0 7233` (the binary the test-suite already cached; in memory, no Docker) | 127.0.0.1:7233 |
| API | `cd apps/api && pnpm exec tsx --env-file=../../.env src/server.ts` | http://localhost:4000 |
| Worker | `cd apps/worker && pnpm exec tsx --env-file=../../.env src/main.ts` | — |
| Web | `cd apps/web && pnpm exec next dev -p 3000` (reads `apps/web/.env.local` → `../../.env`) | http://localhost:3000 |
| Mail catcher | Supabase Mailpit, already running | http://127.0.0.1:54324 |

`.env` (git-ignored, mode 600) holds local-only values. `pnpm demo:seed` creates the demo workspace (idempotent; `--reset-demo` removes only that organisation and recreates it); `pnpm demo:verify` checks every page and API read.

## Separate test stack (2026-11-26)

The original containers and images were gone, so a second project, `arcatic-verify`, was created **outside the repository** in `../.verify-stack`, with the CLI in `../.tools`. It uses the same ports and local keys, holds all 31 migrations and the demo data, and is not linked to any hosted project. The old `arcatic-os` volumes are untouched and still need `0022`–`0031` approved before use; copies are in `../backups/2026-11-26-local-supabase/`.

Start it from `../.verify-stack` (stop it the same way with `stop`; data is kept):

```bash
../.tools/supabase-2.122.1/node_modules/.bin/supabase start -x edge-runtime,studio,postgres-meta,vector,logflare,imgproxy,supavisor
```

New migrations must be copied into `../.verify-stack/supabase/migrations`, then applied there with `supabase migration up --local` (keeps the data).

`pnpm demo:journey` and `pnpm demo:programme` are the real-stack checks. The second needs the API and worker started with `POSTIZ_URL=http://127.0.0.1:4099` (a stand-in it runs itself). It adds sample drafts, a stand-in channel and audit entries to the demo workspace.

## Sign in
Open http://localhost:3000/sign-in. The **Local demo sign-in** card (only shown when `NEXT_PUBLIC_LOCAL_DEMO=1`) signs you in as: customer owner, editor, reviewer, service-desk manager or specialist. No email is needed.

## What is real vs sample
Real: sign-in, workspaces/roles/RLS, Brand Kit editing + approval, validators (banned words, claims, required disclaimer), knowledge text ingestion through Temporal + worker (keyword search), media upload to local Storage, campaigns/topics/planner, content versions, review/approvals, credit holds and the ledger, the whole service-desk flow (request → assign → work → QA → delivery → revisions), notifications records, mail to the local catcher.
Sample (labelled): the strategy plan text and the draft copy (written by hand, not an AI), the four placeholder images, the eight "published" posts with their metrics and the disabled "[DEMO] Sample Instagram history" account behind them, one example insight.
Not configured (the app says so; see Settings → Integrations): AI model, Firecrawl, embeddings, Docling, Whisper, ComfyUI, Postiz (publishing), Matomo/ads, Lago (billing/payments), Web Push, Langfuse. Jobs that need a missing provider are refused up front with a 503 `not_configured` and no credits are held. Video and audio processing and video rendering need FFmpeg (installed on this Mac with `brew install ffmpeg` on 2026-11-26). Restart the API and worker after installing it. Without it, an uploaded video or audio file is stored but ends as failed (“This server can't process video or audio yet”); images work. Homebrew's standard build has no `drawtext` filter; the editor draws text overlays in the browser. A final render is not included in the Trial plan; previews are. To check the render pipeline against the installed FFmpeg: `ARCATIC_FFMPEG_LOCAL=1 pnpm exec tsx scripts/verify-render.ts`.
Temporal here is the lightweight local server: it works for jobs and workflows but not for Temporal *schedules*, so the periodic analytics/billing jobs do not run.

Community sample data: `pnpm demo:community` (idempotent; imports five clearly marked sample comments, three saved replies and aligns the Instagram sample metrics with what that adapter really provides). Migration 0021 (community tables) was applied to the local database only.
