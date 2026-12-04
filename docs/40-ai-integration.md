# 40 — AI integration (OpenRouter)

Built 2026-11-27. **State: local verified with a real free model** on the local test stack ([evidence](evidence/local-ai-real/20261127.md)); mode B and paid models are not verified. Hosted staging: not verified. Launch ready: no.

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

The counters live in the database, so several workers share them. A 429 is retried up to three times (using `Retry-After` when given), and the job's progress says why it is waiting. A free model whose answer is cut off at the token limit is asked once more, which counts as a request; a paid one is not asked again. Spend limits use recorded cost and a worst-case estimate for the next request. Jobs running at the same moment can pass a spend limit by the requests already in flight; set a credit limit on the key at OpenRouter as the hard stop.

## 4. Which model does what

Task types: reading and extraction, strategy and planning, drafting, rewriting and translation, search embeddings.

Order of choice for a text task: the workspace's own choice (Settings → AI; on Arcatic's account only free models count), then the installation's table (`PUT /admin/ai/routes` on the API, with `ADMIN_API_TOKEN`; no `/v1`; body `{"task":"drafting","model":"…","effort":"low"}`; `effort` is optional and only accepted for a reasoning model), then `OPENROUTER_MODEL`. With none, the job says no model is chosen. There is no operator screen for the installation table yet, only the endpoint.

Embeddings: the installation table (`task: "embeddings"`, free models only) takes over from `EMBEDDINGS_*`. Read at start-up. After changing it, restart the API and worker and refresh each knowledge source. The library stores 1024 numbers per passage; a model that returns another size is refused and search stays on keywords. Embedding calls use the installation's key in both modes and count toward the daily request limit.

**Chosen on 2026-11-27, on the local test stack only:**

| Task | Model | Effort | Why |
|---|---|---|---|
| extraction, strategy, drafting, rewrite | `baidu/ernie-5.5-flash-preview:free` | low | The only candidate that answers when companies that keep prompts are refused (the app's default) |
| embeddings | none (keyword search) | — | The one free model that answered found the right passage 4 times in 6 |

The table lives in the database, so staging and the demo need the same `PUT` calls once they have migration `0031`. A workspace's own model choice can't set the effort; only this table can. Risks: a "preview" model can be withdrawn without notice; it sometimes returns a rewrite unchanged or runs past the token cap.

Two things the app now does because real models showed they were needed:

- The prompt names the language in words and asks for it in every field a person reads, and, when the brand has a required disclaimer, says to copy it exactly and never translate it.
- A rewrite that comes back unchanged, or a translation with no text in the target script, fails with a message. Nothing is saved or charged.

## 5. Evaluating models

```bash
pnpm eval:ai
```

Runs the app's own prompts on a made-up `[CHECK]` brand: brand extraction (with an instruction planted in a web page), a four-week strategy, English and Telugu posts, an email in Telugu, a request to use banned words, translation to Telugu, a change of tone, and shortening in both languages. Code checks structured output, banned words, the required disclaimer, Telugu script, kept price, latency, tokens and cost, plus a small English/Telugu retrieval test for embeddings. Every output is saved with the report; a run resumes where it stopped.

Options: `--models a,b`, `--cases x,y`, `--repeat n` (up to 5), `--max-requests n` (default 40), `--effort low|medium|high`, `--deny-data-collection`, `--out folder`, `--list`. It takes free models only, has a spend cap of $0 and stops at the first charge, and will not start unless the key has a spend limit and an expiry.

### Results, 2026-11-27

All runs cost $0. Pass = every code check passed. Original prompts, three runs per case, companies that may keep prompts allowed ([report](evidence/ai-eval-2026-11-27/report.md)):

| Model | Passed | Unusable | Median seconds | Extract | Strategy | English posts | Telugu drafting | Rewrite |
|---|---|---|---|---|---|---|---|---|
| ERNIE 5.5 Flash preview | 20/30 | 3 | 7.9 | 2/3 | 1/3 | 5/6 | 0/6 | 12/12 |
| Nemotron 3.5 Super VL | 17/30 | 0 | 15.4 | 3/3 | 1/3 | 3/6 | 0/6 | 10/12 |
| Particle-1 | 19/26 | 0 | 3.7 | 3/3 | 3/3 | 3/5 | 0/4 | 10/11 |

Gemma 4 31B and 26B never answered (429). Cost per task was $0 for all, so "cost" separates nothing yet.

Telugu drafting failed everywhere mainly because the prompt never mentioned the disclaimer. After the two prompt fixes (reports: [disclaimer](evidence/ai-eval-2026-11-27-after-prompt-fix/report.md), [language names](evidence/ai-eval-2026-11-27-language-names/report.md)) the posts and Telugu email re-run passed: Nemotron 8/9, Particle 4/5, ERNIE 5/7 (one cut off).

The setting now wired, ERNIE at low effort with prompt-keeping companies refused ([report](evidence/ai-eval-2026-11-27-ernie-low-effort/report.md)): **26/28**; extract 3/3, strategy 3/3, English posts 5/5, Telugu 5/6, rewrite 10/11; disclaimer present 11/11; no banned word 25/25; median 4–24 s by task.

**Data collection.** With `AI_DATA_COLLECTION=deny` only ERNIE answers; Particle and Nemotron are refused ([report](evidence/ai-eval-2026-11-27-no-data-collection/report.md)). Particle did better on strategy, speed and, in an AI's reading, Telugu, but using it means `allow`, which must not be used with real customer data. **Decided 2026-11-27: keep refusing, for test data too.** On 2026-12-04, with prompt-keeping companies refused ([report](evidence/ai-eval-2026-12-04-vision-deny/report.md)): Nemotron 3.5 Super VL was refused again; Gemma 4 (31B and 26B, which read pictures) were not refused on that rule but answered "too busy" (429), as on 2026-11-27, so whether they can serve picture captions (57, 74) is still unknown.

**Telugu quality is not verified.** Code checks script and required words, not language. An AI's reading, not a native speaker's: Particle read most naturally; ERNIE was mostly good with some misspellings and possibly a wrong verb (కలుస్తాము for "we blend"); Nemotron was poor (mixed scripts, invented opening hours, citation ids left in the text). ERNIE sometimes copies the brand's tone words into the copy. A Telugu reader should read the reports before Telugu is offered to customers. The samples are small.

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

Verified on the local real stack with the real free model ([evidence](evidence/local-ai-real/20261127.md)): drafts in English and Telugu, strategy, bulk rewrite (IDs 26, 71, 88), improve, tone, simplify, shorten, translate and regenerate with a direction; credits held and charged on success, released on failure and cancel; 429 backoff; the audit log; model and prompt version stored on every version; most other writing formats, strategy plans, knowledge summaries and repurposing through the API; the 50-a-day limit stopping jobs without a charge. A picture is only sent to a model that reads pictures, so captions need such a model (none is routed). Model lists stored before this was added have no record of it: save the route again to record it. Earlier, with a test double ([evidence](evidence/local-ai-offline/20261127.md)): rejected key, the price cap and data setting on every request, connect (PKCE), encrypted storage, disconnect.

Not verified: the real OAuth return (mode B), paid models and the spend limits against real prices, real embeddings in the library (not wired), brand extraction through the crawler job (the model step is covered by the evaluation only), a model that reads pictures, Telugu quality by a native reader, and anything hosted.
