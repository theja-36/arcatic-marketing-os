# Checks before publishing the code (2026-11-27, local)

## Done
- `.gitignore` now also covers `*.pem`, `*.key`, `*.p12`, `*.pfx`, `secrets.*`, `*service-account*.json` and `.vercel`. `.env` and `.env.*` were already covered; the two example files are still tracked.
- Every object in the local git database was scanned, 153 commits including amended and dropped ones: known key shapes (OpenRouter, Anthropic, OpenAI, Supabase, Google, AWS, GitHub, Stripe, Resend and others), JWTs, passwords inside addresses, and the actual values from the local env files.
- No OpenRouter key, Supabase key, JWT or other real credential was found.
- Two matches were not credentials: a made-up private-key placeholder in a dropped commit (local only), and the default password in `infrastructure/env/langfuse.env.example`. Other env-file matches were template placeholders.
- `pnpm secrets:scan` passed.
- Screenshots: the 8 staging captures and a sample of 16 of the 228 interface captures show only made-up test data.
- Created the empty public repository `arcatic-marketing-os` with secret scanning and push protection enabled. Nothing was pushed and no remote was added.

## Removed from history, with the owner's approval
- A server address, staging hostnames and a local folder path were replaced by placeholders in every commit of `main` and `production-completion` (two documents). Authors, dates and messages are unchanged; commit ids are new, so these branches no longer continue from the older repository's `main`.
- Afterwards no commit or object reachable from either branch contains those details or a personal email address.
- The unredacted tips are kept locally under `refs/recovery/before-publish-redaction-20261127/`.

## Pushed
- With the owner's approval, `production-completion` at `b47e092` was pushed as `main`; the remote tip matched, one branch and no tags, no secret-scanning alerts at the time of the check.

## Still open
- An older public repository already holds an earlier version of the code, with secret scanning off.
- There is no licence file.
- Local `refs/recovery/*` refs keep history from before an earlier redaction. Push named branches only, never with `--mirror`.
