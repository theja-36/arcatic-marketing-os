# 33 — Production cost model

Prices read **2026-11-26** ([31](31-integration-readiness.md) has the links). Everything labelled *assumed* is a planning guess that has **not been measured** — no paid AI call has been made.

## Headline

**At current settings some plans can lose money.** Every model tier runs Claude Opus 5.5. If a customer spends all their credits on social posts, the estimated AI bill is:

| Plan | Price / month | Net of card fee | Worst-case AI cost, Opus 5.5 | Same on Sonnet 5.5 |
|---|---|---|---|---|
| Starter (300 credits) | ₹1,499 ≈ $16.66 | $16.26 | **$16.80** | $8.40 |
| Growth (1,500) | ₹4,999 ≈ $55.54 | $54.23 | **$84.00** | $42.00 |
| Agency (6,000) | ₹14,999 ≈ $166.66 | $162.72 | **$336.00** | $168.00 |

Before any fixed cost, GST or support. *Assumed:* ₹90 per US$ (not a quoted rate), domestic card fee 2% + 18% GST on the fee, 4,000 input and 2,000 output tokens per social post, no prompt-cache or batch discount.

**Do before charging anyone:**

1. Measure real token usage on a small, approved set of generations.
2. Record provider tokens **and dollar cost** for every job. Today token usage is saved only with generated content versions; other job types do not store it, and no money figure is computed.
3. Route work by tier. Today "economy" charges **half** the credits but still uses Opus (at lower effort).
4. Set the monthly spending limits (`AI_MONTHLY_SPEND_LIMIT_USD`, `AI_WORKSPACE_MONTHLY_SPEND_LIMIT_USD`; built, empty by default) **and** a limit on the provider account.
5. Then reprice credits from measured numbers.

## Unit prices

| Item | Price |
|---|---|
| Claude Opus 5.5 | $4 / $20 per million input/output tokens |
| Claude Sonnet 5.5 | $2 / $10 |
| Claude Haiku 5.5 | $0.10 / $0.50 (prompts up to 100k) |
| Batch processing | −50% |
| Image, Gemini 3.1 Flash Image | $0.067 per 1K image (Lite $0.0336) |
| Video, per second | Kling 2.5 Turbo Pro $0.07 · Veo 3.1 Fast $0.15 |
| Transcription | $0.006 per minute |
| Embeddings, voyage-4 | $0.06 per million tokens (first 200M free) |
| Crawl, Firecrawl | 1 credit per page; $19 for 5,000 |
| Web search, Brave | about $5 per 1,000 |
| X post | $0.015, or **$0.20 with a link** |

## Estimated cost per job (assumed token counts)

| Job | Tokens in / out | Credits | Opus 5.5 | Sonnet 5.5 | Haiku 5.5 | Opus $ per credit |
|---|---|---|---|---|---|---|
| Social post | 4k / 2k | 1 | $0.056 | $0.028 | $0.0014 | $0.056 |
| Caption | 3k / 0.8k | 1 | $0.028 | $0.014 | $0.0007 | $0.028 |
| Rewrite | 3k / 1.5k | 0.5 | $0.042 | $0.021 | $0.0010 | **$0.084** |
| Blog article | 6k / 8k | 8 | $0.184 | $0.092 | $0.0046 | $0.023 |
| Weekly plan | 8k / 4k | 1 | $0.112 | $0.056 | $0.0028 | **$0.112** |
| Brand extraction | 40k / 6k | 5 | $0.280 | $0.140 | $0.0070 | $0.056 |
| Strategy | 10k / 10k | 10 | $0.240 | $0.120 | $0.0060 | $0.024 |

Revenue per credit for comparison: Starter $0.054, Growth $0.036, Agency $0.027 (net of fee). Rewrites and weekly plans are the most under-priced. Retries add cost: settlement is capped at 1.5× the estimate, but the provider still bills every attempt.

Credits for video are 1 per second; at $0.07–0.15 per second that is **above revenue per credit on every plan**. Do not sell generative video at the current rate.

Cheaper models are an option, not a drop-in: quality must pass the evaluation set first (`docs/04`, `docs/07`).

## A typical workspace month (assumed mix)

60 social posts, 4 blogs, 4 weekly plans, 1 brand extraction, 1 strategy, 20 images = **191 credits**.

| Text model | AI text | With images |
|---|---|---|
| Opus 5.5 | $5.06 | **$6.40** |
| Sonnet 5.5 | $2.53 | **$3.87** |
| Haiku 5.5 | $0.13 | **$1.47** |

## Fixed monthly costs

"Placeholder" means no price was researched; get a quote.

| Item | Private beta | ~100 workspaces |
|---|---|---|
| Supabase | $25 (Pro) | $25 + larger compute (placeholder $60) + point-in-time recovery $100 |
| App, API, worker, Postiz, embeddings server | placeholder $40 | placeholder $150 |
| Temporal Cloud (usage) | about $5 | about $25 |
| Email | $0 (free tier) | $20 |
| Crawling | $19 | $99 |
| Error tracking | $0 | $29 |
| LLM tracing | $0 | $29 |
| File storage beyond plan | $0 | placeholder $20 |
| **Fixed total** | **about $90** | **about $560** |
| AI usage (Opus 5.5) | 10 workspaces: $64 | $640 |
| AI usage (Sonnet 5.5) | $39 | $387 |

Domain names, legal advice, accounting, security testing and staff time are **not** included.

## Limits you will hit as you grow

- **Anthropic spend cap:** the entry tier allows $500 a month; about 80 typical workspaces on Opus. Move to the next tier before that.
- **Email:** the free tier stops at 100 a day.
- **Supabase Free:** 1 GB storage, 50 MB files, pauses when idle, no backups — unsuitable for customers.
- **YouTube:** 100 uploads a day across all customers without a quota audit.
- **Postiz:** 90 post-creations an hour per instance until raised.
- **X:** 100 linked posts cost $20, more than a Starter subscription. Price it separately or leave it off.

## Payment and billing fees

| Provider | Domestic | International | Billing fee |
|---|---|---|---|
| Razorpay | 2% + GST | up to 3% | subscription cards +0.9% |
| Stripe India (invite only) | 2% | 3% (+2% conversion) | 0.7% |
| Lago Cloud | — | — | free to $100k billed, then 0.7%; self-host free |

Indian card mandates need a notice 24 hours before each debit and extra authentication above ₹15,000, so the Agency plan (₹14,999) is just under that limit and goes over it if GST is added on top.
