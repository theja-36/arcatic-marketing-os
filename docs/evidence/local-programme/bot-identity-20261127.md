# ArcaticBot: identity, robots.txt, pacing and the /bot page (2026-11-27, local)

## Changed
- One place for how Arcatic reads other sites: `packages/core/src/web` (`bot.ts`, `safe-fetch.ts`, `robots.ts`, `guard.ts`).
- User agent: `ArcaticBot/1.0 (+https://arcatic.vercel.app/bot)`. `PUBLIC_SITE_URL` replaces the address; set it when there is a real domain.
- `robots.txt` is read before every page or file, on every redirect hop. A 4xx means no restriction; a server error, 429 or no answer means nothing is read.
- At least 1 s between requests to one host; `Crawl-delay` up to 10 s is followed, a longer one means nothing is read.
- Image import by address now obeys `robots.txt` (it did not before).
- Crawler jobs (page and site import, brand analysis, competitor research): `robots.txt` is checked before Firecrawl is asked. Firecrawl gets our user agent, and a site crawl also gets our closed paths and the delay.
- `/bot` page in the web app: public, no session or database.

## Checked
- Tests with fake sites and a fake clock: pacing, `Crawl-delay`, robots refusal, 429/503, the user agent on requests, the Firecrawl request bodies, a job refused before the crawler is called. Typecheck, all tests and the secrets scan passed.
- Local dev server, in the browser: `/bot` renders; no sideways page scroll at 375 px. Without a session `/bot` answers 200, while `/botany`, `/bot/x` and `/w/x` still redirect to sign-in.

## Not checked or not done
- Not deployed. `https://arcatic.vercel.app` answered 404 `DEPLOYMENT_NOT_FOUND` on 2026-11-27.
- No contact address is set; the page says so until `BOT_CONTACT_EMAIL` is filled in. Do not publish it like that.
- No request to a real website was made with the new code.
- No Firecrawl instance is running, so what it actually sends to a site is unverified. Its own `robots.txt` fetch may use its own name.
- Pacing is per process: the API and the worker could read the same site at the same moment.
- The production web build (`next build`) was not run.
