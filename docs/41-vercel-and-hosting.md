# 41 — Vercel (web app) and hosting for the rest

Written 2026-11-27, updated 2026-11-28. **Nothing here was deployed, provisioned or bought by me.** On 2026-11-28 your project `web` deployed `8982bca` to production (§3.2). Prices are from the providers' own pages on that date unless marked otherwise; check them again before paying.

## 1. What goes to Vercel

**Only `apps/web`.**

| Vercel detects | What it is | Vercel? |
|---|---|---|
| `apps/web` (Next.js) | The web app, including the public `/bot` page | **Yes** |
| `apps/api` (Hono) | The API. Keeps rate limits and request pacing in memory and serves the public landing pages | No: run it as one long-running process (§5) |
| `services/ads-sync` (Python) | Private helper that talks to Google Ads and Meta | No: private network only |
| "app" (Vite) | **Not an app.** There is no `vite.config`, no `index.html` and no `app` folder. The repository root lists `vite` as a development dependency (a security pin for the test runner), and by elimination that is what Vercel is picking up | No |
| `apps/worker` (not listed) | Background jobs: a Temporal worker that also runs FFmpeg | No: it must run all the time |

Do **not** choose the "Services" preset, and do not add a `vercel.json` at the repository root.

## 2. Before you touch the import screen

- **A production deployment already exists** (§3.2, `web-nine-pink-63.vercel.app`, since 2026-11-28). Without environment variables its app pages answer 500; only `/offline` loads. Either add the §4 variables and redeploy, or take that deployment down in the dashboard.
- `/bot` stays unpublished until `BOT_CONTACT_EMAIL` holds an address: the code answers 404 there until then (on GitHub `main` since `4e4f90a`, and checked on the live deployment on 2026-11-28).
- The dashboard's import screen has a Deploy button, so it is not a way to create a project without deploying.
- `apps/web/vercel.json` turns automatic Git deployments off (`git.deploymentEnabled: false`), so that a push does not publish by itself. It is on GitHub. It applies to a Vercel project whose Root Directory is `apps/web`; a project set up with another root would still deploy on every push.
- When you do want automatic deployments, remove that setting.

## 3. Project settings

| Setting | Value |
|---|---|
| Framework preset | Next.js |
| Root Directory | `apps/web` |
| Include source files outside the Root Directory | **On** (the app imports `packages/core` and `packages/ui`) |
| Install command | leave the default (pnpm, from the root lockfile) |
| Build command | `pnpm run build` (set by `apps/web/vercel.json`; calling Turbo instead may hide `PUBLIC_SITE_URL` and `BOT_CONTACT_EMAIL` from the build) |
| Output directory | leave the default |
| Node.js version | **22.x**, as CI uses |
| pnpm | 10.6.1, from `packageManager`; set `ENABLE_EXPERIMENTAL_COREPACK=1` so Vercel uses it |
| Function region | the one nearest your Supabase project |

CI builds the web app on every push to `main`. The first successful build on Vercel was of `8982bca`, on 2026-11-28.

### 3.1 Creating the project without deploying

On 2026-11-28 the Vercel connection was refused (403, "You don't have permission to create the project"), by both of its ways of creating one. The same settings are in [vercel-project.json](../infrastructure/vercel-project.json) (name, root, framework, repository, placeholder variables) and [vercel-settings.json](../infrastructure/vercel-settings.json) (Node version). With the Vercel CLI, signed in by you, from the repository folder (these commands have not been run):

```bash
npx vercel@latest login
```
```bash
npx vercel@latest api "/v11/projects?slug=<team-slug>" --method POST --input infrastructure/vercel-project.json
```
```bash
npx vercel@latest api "/v9/projects/arcatic?slug=<team-slug>" --method PATCH --input infrastructure/vercel-settings.json
```

Creating a project this way starts no deployment. Check the Deployments tab is empty afterwards. The production branch follows the repository's default branch, `main`.

### 3.2 What exists on Vercel (2026-11-28)

Read from the dashboard with your sign-in. The Vercel connection still returns "not found" for this team's projects.

One project, `web`, public at `web-nine-pink-63.vercel.app`, with one production deployment (`8982bca`). The earlier project `arcatic-marketing-os`, which failed a build on every push since 2026-11-27, is no longer listed; its logs went with it.

| Setting | `web` has | Against §3 and §4 |
|---|---|---|
| Name | `web` | Expected `arcatic` |
| Framework, Root Directory, outside files, build command | Next.js, `apps/web`, on, `pnpm run build` | Match |
| Git repository and production branch | this repository, `main` | Match |
| Node.js | 22.x (was 26.x; changed with your approval) | Matches. The live deployment was built before the change |
| Environment variables | none | **Differs:** all of §4 are missing |
| Deploy block | `apps/web/vercel.json` on `main` | Should stop pushes deploying; not yet observed |

Live, the same day: `/`, `/sign-in` and `/brands` answer 500 (`MIDDLEWARE_INVOCATION_FAILED`, no Supabase values), `/offline` 200, `/bot` 404.

## 4. Environment variables for the web app

`NEXT_PUBLIC_*` values and the two `/bot` values are **written into the build**. Changing one needs a new deployment. Everything starting `NEXT_PUBLIC_` is visible to anyone who opens the site.

| Name | Placeholder | Needed? |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `https://<project-ref>.supabase.co` | Required |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_<value>` (`NEXT_PUBLIC_SUPABASE_ANON_KEY` also works) | Required |
| `NEXT_PUBLIC_API_URL` | `https://<api-host>` (no `/v1`) | Required |
| `ENABLE_EXPERIMENTAL_COREPACK` | `1` | Required for the pinned pnpm |
| `NEXT_PUBLIC_UPLOAD_MAX_MB` | `50` on Supabase Free; must equal the API's `UPLOAD_MAX_MB` | Recommended |
| `PUBLIC_SITE_URL` | `https://<project>.vercel.app` (the app assumes `https://arcatic.vercel.app` when unset; that name is not reserved for you) | Recommended; set the same value on the worker and API |
| `BOT_CONTACT_EMAIL` | `<contact address>` | Required before `/bot` is published (your rule); without an address it answers 404 |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID`, `NEXT_PUBLIC_GOOGLE_API_KEY`, `NEXT_PUBLIC_GOOGLE_APP_ID` | from Google Cloud | Only for Google Drive import |

**Never put on Vercel:** any Supabase secret or service-role key, `ENCRYPTION_KEY`, `ADMIN_API_TOKEN`, AI keys, SMTP credentials, and `NEXT_PUBLIC_LOCAL_DEMO` / `NEXT_PUBLIC_DEMO_PASSWORD`.

Also needed outside Vercel, with the site's exact address: `API_CORS_ORIGINS` and `APP_URL` on the API, and the redirect address `<site>/auth/callback` in Supabase Auth. Vercel preview deployments have different addresses, so they cannot call the API unless added to both.

### What a half-configured site shows

Checked on the development server on this Mac, 2026-11-27, with the local test sign-in service. Not checked on Vercel, whose error page looks different.

| Missing | What a visitor sees |
|---|---|
| Both Supabase values | Server error (500) on every page, including sign-in. Only `/offline` and static files load (and `/bot` once it has a contact) |
| Supabase set, `NEXT_PUBLIC_API_URL` missing | Sign-in works. The start page then says "This site is not connected to its server yet." Pages opened directly show empty screens plus "Some of this page couldn't be loaded". No brands, content, media, publishing or downloads |
| API address set, API not running | The start page says "Arcatic couldn't reach its server." Same notice on other pages |
| API running, worker or Temporal down | Not checked here. Anything done in the background (generation, website reading, scheduled publishing, analytics) cannot run |

Before this change, a missing API address sent a signed-in person back to the sign-in page with no message, and pages opened directly looked like an empty account. That fix is on GitHub.

With the **placeholders** of `vercel-project.json` left in (checked on the development server on this Mac, 2026-11-28): `/` redirects to sign-in, the sign-in page loads, and nobody can sign in because the Supabase address does not exist (the sign-in attempt itself was not tried). `/bot` answers 404.

A production build on this Mac (2026-11-28) behaved the same: without any variable `/` and `/sign-in` answer 500, with the placeholders `/` redirects to sign-in, and `/bot` is 404 in both.

`/bot` needs neither Supabase nor the API. Until `BOT_CONTACT_EMAIL` holds an address it answers 404.

Leave the optional Google variables out until you set them up: any value, even a placeholder, switches the Drive button on. `arcatic.vercel.app` answered "deployment not found" on 2026-11-28; whether Vercel will give it to your project is known only once the project exists, so check the project's Domains and set `PUBLIC_SITE_URL` to what it shows.

## 5. Where everything else runs (hosted staging)

| Part | Needs | Options |
|---|---|---|
| **API** | One always-on Node 22 process, public HTTPS; about 200–350 MB | A server you already own, Fly.io, Render, or any Docker host (`infrastructure/api.Dockerfile`) |
| **Worker** | One always-on process, no public address; 400–700 MB idle, up to about 2 GB while rendering video | The same places (`infrastructure/worker.Dockerfile`) |
| **Temporal** | The job queue and schedules | **Temporal Cloud** (recommended), or self-hosted beside the worker (about 1–1.5 GB more memory, and you run its database) |
| **Database, sign-in, files** | Supabase specifically (Auth, Storage and row-level security are used) | Supabase Free or Pro |
| **ads-sync** | Small Python service on a private network | Leave off until there are Google Ads or Meta test accounts; then beside the API (`services/ads-sync/Dockerfile`, port 8090, no public address) |

Memory figures are estimates, not load tests.

### Prices

| Provider | Price | Notes |
|---|---|---|
| [Vercel](https://vercel.com/pricing) Hobby | $0 | [Terms §4](https://vercel.com/legal/terms): personal or non-commercial use only |
| Vercel Pro | $20/month per developer seat, with $20 usage credit | What a commercial product should plan on |
| [Supabase](https://supabase.com/pricing) Free | $0 | 500 MB database, 1 GB files, 50 MB per upload, **no backups**, pauses after a week idle, 2 active projects |
| Supabase Pro | from $25/month | 8 GB database, 100 GB files, daily backups kept 7 days; a second project adds from $10/month |
| [Temporal Cloud](https://temporal.io/pricing) | no minimum; $50 per million actions; support 10% of usage | $150 credit for 90 days; card required. Staging estimate: 30–60 thousand actions, about $2–4/month |
| [Fly.io](https://docs.fly.io/about/pricing) | 1 GB $6.70/month, 2 GB $13.39/month | Lowest-priced US regions |
| [Render](https://render.com/pricing) | 512 MB $7, 2 GB $25, 4 GB $85 per month | Same prices for web services and workers |
| Hetzner (third-party figures, not checked on their site) | about €9–36/month for 8 GB | Reports say the cheapest size is often sold out |

### Three ways to put it together (monthly, before AI usage)

| | API and worker | Temporal | Supabase | Web | About |
|---|---|---|---|---|---|
| **A. Cheapest** | server you already own | Cloud | Free | the same server (Vercel Pro instead: +$20) | **$2–4** ($22–24 with Vercel Pro) |
| **B. Managed, small** | Fly.io 1 GB + 2 GB (~$20) | Cloud | Free | Vercel Pro ($20) | **~$43** |
| **C. Managed with backups** | Render 512 MB + 2 GB ($32) | Cloud | Pro ($25) | Vercel Pro ($20) | **~$80** |

**Recommendation: A.** It costs least and the compose files for it exist. Putting the web app on Vercel works with it, at the Pro price, since Hobby does not allow commercial use. Its limit is that a shared server cannot take heavy video renders; move the worker to its own 2–4 GB machine when renders matter. Sharing a server with other applications is acceptable for staging, not for production.

AI usage is extra. The current setting (free OpenRouter models only, 50 requests a day) costs nothing.

## 6. Order of bring-up (each step needs your approval)

1. Supabase staging project; review a migration dry run; apply.
2. Temporal namespace and key.
3. API and worker, with `.env.staging` filled on the host ([template](../.env.staging.example)).
4. Web app on Vercel with §3 and §4; add its address to the API and Supabase.
5. Publish `/bot` only after `BOT_CONTACT_EMAIL` is set.

Verification steps and go/no-go gates are in [23-hosted-staging.md](23-hosted-staging.md).
