# 26 — Pre-deploy checklist, rollback, and verification record

Written 2026-11-18. **Nothing has been deployed, migrated, purchased or emailed.** "Local" means the Mac's Docker; "server" means the shared Hostinger VPS (only read-only commands have run there).

## A. Local verification (done)

| # | Check | Result | Evidence |
|---|---|---|---|
| A1 | Web image rebuilt after the Dockerfile edit (pnpm baked in) and smoke-tested | **PASS** | `/offline`, `/manifest.webmanifest`, `/sw.js` (application/javascript), both icons, `/sign-in` → 200; `/auth/callback`, `/m/x`, `/w/x` → 307 (sign-in redirect); healthy under Docker's own health check; ≈221 MiB resident |
| A2 | Full test suite on Node 22 (node:22-bookworm-slim, linux/arm64 container, fresh `pnpm install --frozen-lockfile`) | **PASS** | **521 passed, 1 skipped** (database 10, web 15, ai 38, integrations 37, core 203, api 142, jobs 76; the skipped one is the Docker/FFmpeg test) |
| A3 | Compose validates; caps, restart, health, logs, isolation (rehearsed on local Docker with a stand-in Traefik network and a decoy container) | **PASS** (worker caveat below) | api/web: 512 MiB, swap = memory (no swapping), 1 CPU, 512 pids, `restart: unless-stopped`, `no-new-privileges`, `init`, 30 s stop grace, json-file logs 10 MB × 5, **no published ports**, image health checks healthy. worker: 1.5 GiB, swap = memory, 1.5 CPU, 1024 pids, same restart/log settings. Project resources: exactly 3 containers + 1 private network, 0 volumes. Measured: api ≈ 180 MiB, web ≈ 220–240 MiB |
| A4 | The deployment cannot stop, recreate or alter other services, Coolify or Traefik | **PASS** (rehearsed) | Every state-changing command is `docker compose -p arcatic-os-staging -f …`; a `guard` refuses unless the compose file defines exactly `api web worker` and exactly one external network (Traefik's, which compose never creates or removes); a tampered compose with an extra service was refused (exit 3). After `rollback` and `down`, a decoy container and the stand-in Traefik network were byte-for-byte unchanged (IDs and start times compared, plus all other containers/networks). No `-v`, no `--remove-orphans`, no prune, no `docker rm` by name pattern |
| A5 | Rollback procedure verified to target only Arcatic staging | **PASS locally**, not run on the server | §C below |
| A6 | Next.js public variables | **PASS** | They **must be supplied at image build time** (they are inlined into the browser bundle and the middleware). Verified with a marker build: the values appear in 43 client chunks and 10 server files, no server-only variable names appear in client chunks. The compose file passes them as build args from `.env.staging`, and the deploy script now **refuses to start** unless the built image actually contains the configured API and Supabase URLs. Changing any `NEXT_PUBLIC_*` value requires a rebuild |
| A7 | No secret values in images, logs, build context, committed files, evidence | **PASS** | Searched with the five generated staging secrets: 0 hits in all git revisions, working tree, `docs/evidence`, and inside each of the 3 images; 0 `.env` files in images; 0 secret-looking variables or words in image config/history; container logs of api and worker did not contain a (dummy) secret passed by env; credential patterns (`sb_secret_`, private-key blocks, `sk-ant-`, `re_…`, `ghp_…`, AWS keys) and JWT-looking strings: 0 in tracked files. `.env*` is git-ignored except the two `*.example` templates; `.dockerignore` excludes `.env*`, `.git`, `docs` |
| A8 | Temporal Cloud connection: API key + TLS, client and worker | **PASS** (unit level) | One shared function `temporalConnectionOptions` feeds both `Connection.connect` (API) and `NativeConnection.connect` (worker): TLS on + `apiKey`; a Cloud endpoint without a key is refused at start-up; 4 tests. Matches Temporal's documented TypeScript pattern. **Not yet tried against a real Cloud namespace** |
| A9 | RLS | **PASS** (local DB) | 71 of 71 public tables have RLS enabled; 0 views without `security_invoker`; smoke sections 1–24 earlier |

**Known limitation:** the worker has no health check (it exposes no port). Its liveness is the process itself plus Docker's restart policy; confirm its poller in the Temporal UI after deploy.
**Coolify note:** Coolify runs scheduled Docker clean-ups. Images belonging to *running* containers are safe; if staging is stopped for a long time its images may be pruned and need a rebuild.

## B. Pre-deploy gate (what must be PASS before anything is applied or started)

| # | Gate | Status |
|---|---|---|
| B1 | Supabase project created; publishable + secret keys, URL, project ref in hand | **FAIL — not done** |
| B2 | Supabase settings applied (ES256 current — checked, not rotated unnecessarily; exact redirect URL; sign-ups off; anonymous off; token expiry ≤ 3600 s) | **FAIL — not done** |
| B2a | Free-project allowance verified for the target organization (after `supabase login`: `orgs list`, `projects list`) | **FAIL — not done** |
| B2b | First accounts created with sign-ups off (`staging:users`, dry-run reviewed) and buckets aligned to 50 MB (`staging:limits`) | **FAIL — after migrations** |
| B3 | Email provider account, sending domain verified (DNS in Cloudflare), SMTP credentials | **FAIL — not done** |
| B4 | Temporal Cloud namespace + API key; exact Namespace ID and endpoint copied from the console | **FAIL — not done** |
| B5 | `.env.staging` complete; `pnpm staging:preflight --offline` shows 0 FAIL | **FAIL — blanks remain** |
| B6 | DNS for `staging.example.com` and `api-staging.example.com` | **PASS — no change needed** (wildcard at Cloudflare answers <server-ip>; verified at both authoritative nameservers) |
| B7 | Server pre-check (memory ≥ 3 GB available, disk ≥ 20 GB, `coolify` network and Traefik present, no name clashes) | **PASS today** (8.0 GB available, 76 GB free; re-run right before deploying); DNS rows pass once `.env.staging` has the hostnames |
| B8 | `supabase link` + `db push --dry-run` reviewed by the owner → **owner says "apply"** | **FAIL — waiting** |
| B9 | Live `pnpm staging:preflight`, `staging:keys`, `staging:auth` green | **FAIL — project does not exist yet** |
| B10 | Owner approval to deploy (`APPROVED_DEPLOY=yes`) | **FAIL — not given** |
| B11 | Working tree committed (the deploy ships a commit, never uncommitted code) | **PASS** at the time of writing |

## C. Rollback procedure (all of it is project-scoped)

Run from the repo on your Mac; the script talks to the server over the existing SSH host and touches only the Compose project `arcatic-os-staging` in `/srv/arcatic-os-staging`.

| Situation | Command | What it does / never does |
|---|---|---|
| New build misbehaves | `ROLLBACK_CONFIRM=yes scripts/staging/shared-server.sh rollback` | Re-tags the saved `:previous` images as `:staging` and recreates **only** `api`, `web`, `worker` (`--no-build --force-recreate`). On a first deploy (no `:previous`), it removes the staging project instead |
| Bad configuration | on the server: `cp -p /srv/arcatic-os-staging/.env.staging.prev /srv/arcatic-os-staging/.env.staging`, then rollback or `up -d` (a `.prev` copy is kept at every deploy, mode 600) | local file only |
| Pause staging | `scripts/staging/shared-server.sh stop` | stops the three containers; leaves everything else |
| Remove staging | `DOWN_CONFIRM=yes scripts/staging/shared-server.sh down` | removes the three containers and the private network `arcatic-os-staging_internal`. **Never**: `-v`, `--remove-orphans`, image/volume prune, other containers, `coolify`, Traefik |
| Database | migrations are forward-only. Staging data is disposable: restore from a Supabase backup (Pro plan) or recreate the staging project and re-apply. **Never run any of this against a production project** | |

Every command first runs the guard (compose must define exactly `api web worker` and exactly one external network, otherwise it refuses with exit 3).

## D. Providers — the order and what each needs

1. **Supabase** (steps in chat and in [25 §10B](25-staging-plan.md)).
2. **Email (Resend)** — DNS records go in **Cloudflare** (authoritative), not Hostinger.
3. **Temporal Cloud** — confirm pricing on the screen before adding a card: pay-as-you-go has no monthly minimum, first 5 M Actions are $50 per million, new accounts get $150 of credit expiring after 90 days, a card is required at signup and is not charged while credit remains, support is 10 % of usage (all per Temporal's pricing page on 2026-11-18; the page does not define an "Essentials" plan, so ignore any plan offering a monthly minimum).
