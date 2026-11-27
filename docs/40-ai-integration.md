# 40 — AI integration (OpenRouter)

Built 2026-11-27. **State: local verified with an offline stand-in for OpenRouter. No real model has been called yet** (no key). Hosted staging: not verified. Launch ready: no.

## 1. How it fits

All model work goes through the `LlmProvider` interface. OpenRouter is one implementation (`packages/ai/src/openrouter.ts`); the worker's gateway (`packages/jobs/src/ai-gateway.ts`) chooses the account and model and applies the limits. Direct OpenAI, Anthropic or Google adapters can be added as further implementations without changing the jobs. The existing Anthropic and OpenAI-compatible settings still work; they bypass the OpenRouter limits (the monthly spending limits still apply to them).

## 2. Customer modes

| | A. Arcatic-managed (default) | B. Connect your OpenRouter account | C. Own provider keys |
|---|---|---|---|
| Whose key | The installation's `OPENROUTER_API_KEY` | The customer's, obtained by OAuth PKCE | Not built |
| Who pays the model company | Arcatic | The customer, at OpenRouter | The customer |
| Arcatic credits | The price shown on the button; held, then charged on success, released on failure or cancel | **None** by default. Set `AI_BYO_PLATFORM_FEE_PERCENT` (for example 20) to charge that share of the credit price as a platform fee | Same as B |
| Who connects | Operator | Workspace owner or admin | — |

**Credits in mode B.** The default is no platform fee. A fee is a pricing decision to make before launch; the setting exists so it needs no code change. With a fee of 0 nothing is held. A paused or cancelled plan still blocks new work. The website-analysis job counts as AI work as a whole, so its page-reading part is also free in mode B although the crawler is Arcatic's.

**Connection.** The key is stored encrypted (AES-256-GCM with `ENCRYPTION_KEY`, bound to the workspace), in a table no signed-in user can read. It is never returned by the API. Disconnect deletes our copy at once. OpenRouter documents no way for an app to revoke the key, so the customer deletes it at openrouter.ai → Keys; the screen says so.

**Mode C (design).** Same table with a `provider` column, one adapter per provider, a pasted key through a write-only form, the same credit rule as B. Not started.

**What the screens show.** Settings → AI and a line next to each AI button: "AI is not connected", "connected via Arcatic AI (through OpenRouter)" or "connected via your OpenRouter account". Credit prices on buttons follow the mode.

## 3. Limits

| Setting | Default | Meaning |
|---|---|---|
| `AI_ALLOW_PAID` | off | Anything but `true`: only `:free` models, and OpenRouter is told to charge nothing |
| `AI_DATA_COLLECTION` | deny | `allow` lets companies that may keep or train on prompts serve requests |
| `AI_MAX_INPUT_TOKENS` | 40000 | Per request (estimated before sending) |
| `AI_MAX_OUTPUT_TOKENS` | 12000 | Per request |
| `AI_RUN_REQUEST_LIMIT` | 8 | Model requests per job |
| `AI_RUN_SPEND_LIMIT_USD` | 0.05 | Per job (paid models) |
| `AI_DAILY_SPEND_LIMIT_USD` | 0.5 | Per UTC day (paid models) |
| `AI_REQUESTS_PER_MINUTE` | 20 | Free models; extra requests wait |
| `AI_DAILY_REQUEST_LIMIT` | 50 | Per UTC day; matches OpenRouter's free allowance with under $10 ever bought |
| `AI_MAX_WAIT_SECONDS` | 90 | Longest queueing and backoff before giving up |

The counters live in the database, so several workers share them. A 429 is retried up to three times (using `Retry-After` when given), and the job's progress says why it is waiting. Spend limits use recorded cost and a worst-case estimate for the next request. Jobs running at the same moment can pass a spend limit by the requests already in flight; set a credit limit on the key at OpenRouter as the hard stop.

## 4. Which model does what

Task types: reading and extraction, strategy and planning, drafting, rewriting and translation, search embeddings.

Order of choice for a text task: the workspace's own choice (Settings → AI; on Arcatic's account only free models count), then the installation's table (`PUT /v1/admin/ai/routes` with `ADMIN_API_TOKEN`, body `{"task":"drafting","model":"…"}`), then `OPENROUTER_MODEL`. With none, the job says no model is chosen. There is no operator screen for the installation table yet, only the endpoint.

Embeddings: the installation table (`task: "embeddings"`, free models only) takes over from `EMBEDDINGS_*`. Read at start-up. After changing it, restart the API and worker and refresh each knowledge source. The library stores 1024 numbers per passage; a model that returns another size is refused and search stays on keywords. Embedding calls use the installation's key in both modes and count toward the daily request limit.

**No models are chosen yet.** Choose after the evaluation below.

## 5. Evaluating models

```bash
pnpm eval:ai
```

Runs the app's own prompts on a made-up `[CHECK]` brand against four free candidates: brand extraction (with an instruction planted in a web page), a four-week strategy, English and Telugu drafts, an email in Telugu, a request to use banned words, translation to Telugu and shortening. Code checks structured output, banned words, the required disclaimer, Telugu script, kept price, latency, tokens and cost, plus a small English/Telugu retrieval test for embeddings. Results and every output land in `docs/evidence/ai-eval-<date>/`. About 32 text requests plus 2 for embeddings, inside the 50-a-day allowance; it resumes where it stopped.

What code cannot judge: whether the Telugu reads naturally and whether the tone is right. A Telugu reader needs to read the outputs in the report before a model is chosen for Telugu work. One run per case is a small sample.

The harness allows companies that may keep prompts, because everything it sends is made up. `--deny-data-collection` shows which models are usable under the app's default.

## 6. Setting up your key

```bash
bash scripts/ai/set-openrouter-key.sh .env
```

Add `.env.staging` as the argument for staging. Then restart the API and worker. The app needs migration `20261212000031_ai_gateway.sql` before OpenRouter jobs run: without it every request is refused because the limits can't be checked. It is applied only to the local test stack. The evaluation needs no database.

## 7. Security and privacy

- Keys: only in env files and, for mode B, encrypted in the database. Errors never carry the service's own message or the request. `pnpm secrets:scan` checks publishable files and git history for key shapes and for the values in your env files.
- Links in prompts: the request goes only to the fixed OpenRouter address, redirects are refused, and no plugins, web search, tools or remote image addresses are sent, so a URL typed into a brief is just text. Fetching a website is a separate step with its own address checks.
- Personal information: prompts include brand details, library passages and instructions. The screen asks people to leave personal data out; nothing detects or removes it. See [37](37-privacy-legal-checklist.md).
- Each draft stores the model, the prompt and its version, token counts, and which company served it. Each AI job is written to the audit log.

## 8. Verified, and not

Verified on the local real stack (database, API, worker, Temporal) with a test double answering in place of OpenRouter: generate, translate, tone, shorten; credits charged on success; rejected key → clear failure, nothing charged; 429 → wait message then success; cancel → nothing charged; every request carried the zero price cap, `data_collection: deny` and the token cap; connect (PKCE), encrypted storage, no read access for users, no credits on the own account, disconnect. In the browser: not-connected and both connected states, model choice, disconnect, a phone width, and the three bulk-rewrite screens (IDs 26, 71, 88). Details: [evidence](evidence/local-ai-offline/20261127.md).

Not verified: any real OpenRouter call, including the real OAuth return, structured output from real models, real rate-limit headers, real embeddings, and Telugu quality. Items 26, 71 and 88 and the rewrite, translate and tone tools run through this path but stay unverified until a real model has answered.
