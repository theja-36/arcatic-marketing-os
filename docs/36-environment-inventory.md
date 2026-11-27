# 36 — Production environment inventory

Names only. **Never put values in chat or git.** `.env.staging.example` is the template for hosted use; `.env.example` for local. "Secret" = server secret store only, never in a `NEXT_PUBLIC_` variable.

## Required to run at all

| Names | Used by | Secret |
|---|---|---|
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` (or legacy `SUPABASE_ANON_KEY`) | API, worker | No |
| `SUPABASE_SECRET_KEY` (or legacy `SUPABASE_SERVICE_ROLE_KEY`) | API, worker | **Yes** |
| `SUPABASE_JWT_ISSUER`; `SUPABASE_JWT_SECRET` only for HS256 projects | API | Secret one: **yes** |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_API_URL` | Web, fixed at build time | No |
| `APP_URL`, `API_PUBLIC_URL`, `API_CORS_ORIGINS`, `API_PORT` | API, worker | No |
| `TEMPORAL_ADDRESS`, `TEMPORAL_NAMESPACE`, `TEMPORAL_API_KEY` | API, worker | Key: **yes** |
| `ENCRYPTION_KEY` | API, worker | **Yes**; keep an offline copy |
| `ADMIN_API_TOKEN` (32+ characters, or `/admin` stays hidden) | API | **Yes** |

## Safety switches (leave at the safe value until approved)

| Name | Safe value | Effect when changed |
|---|---|---|
| `PUBLISH_MODE` | `dry_run` | `live` posts to connected accounts |
| `ADS_MODE` | `dry_run` | `live` can spend money |
| `DATA_PURGE_MODE` | `dry_run` | `live` permanently removes data |
| `EMAIL_MODE`, `EMAIL_ALLOWLIST` | `off`, or allowlist | `all` emails anyone |
| `AI_MONTHLY_SPEND_LIMIT_USD`, `AI_WORKSPACE_MONTHLY_SPEND_LIMIT_USD` | Set a number; `0` pauses | Empty = **no limit**. Covers text generation only, not embeddings or image APIs. With a limit set, a configured model without a stated price is refused |

## Operational

| Name | Note |
|---|---|
| `TRUST_PROXY_HOPS` | Number of proxies in front of the API. Without it, per-address limits see only the proxy |
| `WORKER_HEALTH_PORT`, `WORKER_MAX_ACTIVITIES` | Worker health check and concurrency |
| `RATE_LIMIT_REQUESTS`, `_WRITES`, `_JOB_STARTS`, `_AUTH_FAILURES`, `_PUBLIC` | Empty = built-in defaults. Counters are per API process |
| `ARCATIC_TASK_QUEUE`, `ARCATIC_RENDER_TASK_QUEUE`, `ARCATIC_GPU_TASK_QUEUE` | Queue names |
| `UPLOAD_MAX_MB`, `NEXT_PUBLIC_UPLOAD_MAX_MB` | Must match the storage plan limit |

## Providers (each empty one switches its feature off)

| Feature | Names |
|---|---|
| AI through OpenRouter ([40](40-ai-integration.md)) | `AI_PROVIDER=openrouter`, `OPENROUTER_API_KEY`; optional `OPENROUTER_MODEL`. Safe values: leave `AI_ALLOW_PAID` empty (free models only) and `AI_DATA_COLLECTION` empty (deny). Caps: `AI_MAX_INPUT_TOKENS`, `AI_MAX_OUTPUT_TOKENS`, `AI_RUN_REQUEST_LIMIT`, `AI_RUN_SPEND_LIMIT_USD`, `AI_DAILY_SPEND_LIMIT_USD`, `AI_REQUESTS_PER_MINUTE`, `AI_DAILY_REQUEST_LIMIT`, `AI_MAX_WAIT_SECONDS`; fee for customers' own accounts: `AI_BYO_PLATFORM_FEE_PERCENT`. Needs migration 0031 |
| AI text | `ANTHROPIC_API_KEY`; or `AI_PROVIDER=openai_compatible` with `AI_BASE_URL`, `AI_MODEL`, `AI_API_KEY`, `AI_PRICE_INPUT_USD_PER_M`, `AI_PRICE_OUTPUT_USD_PER_M`. Optional: `ARCATIC_MODEL_ECONOMY`, `_STANDARD`, `_PREMIUM` |
| Embeddings | `EMBEDDINGS_PROVIDER`, `EMBEDDINGS_MODEL`, `VOYAGE_API_KEY` or `EMBEDDINGS_URL`, `EMBEDDINGS_API_KEY`. `EMBEDDINGS_PROVIDER=openai_compatible` must return 1024 numbers |
| Website reading | `FIRECRAWL_URL`, `FIRECRAWL_API_KEY` |
| Documents, transcription | `DOCLING_SERVICE_URL`, `DOCLING_API_KEY`, `WHISPER_URL`, `WHISPER_MODEL`, `WHISPER_API_KEY` |
| Images, video | `COMFYUI_URL`, `COMFYUI_SHARED_SECRET`, or `IMAGE_API_BASE_URL`, `IMAGE_API_KEY` (plus an `ai_models` row with provider `other`); `FFMPEG_PATH`, `FFPROBE_PATH`, `RENDER_FONT_FILE` |
| Email | `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` |
| Push | `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `PUSH_RECEIPT_SECRET` |
| Publishing, analytics | `POSTIZ_URL`, `MATOMO_URL` |
| Billing | `LAGO_API_URL`, `LAGO_API_KEY`, `LAGO_WEBHOOK_SECRET`, `LAGO_PAYMENT_PROVIDER`, `LAGO_PAYMENT_PROVIDER_CODE` |
| Ads | `ADS_SYNC_URL`, `ADS_SYNC_SECRET`; sidecar: `GOOGLE_ADS_DEVELOPER_TOKEN`, `GOOGLE_ADS_CLIENT_ID`, `GOOGLE_ADS_CLIENT_SECRET` |
| Drive import | `NEXT_PUBLIC_GOOGLE_CLIENT_ID`, `_API_KEY`, `_APP_ID` (public by design; restrict them in Google Cloud) |
| Tracing | `LANGFUSE_HOST`, `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY`, `LANGFUSE_ENVIRONMENT` |

**In the example file but not read by application code:** `SENTRY_DSN`, `POSTIZ_ADMIN_KEY`, `MATOMO_TOKEN`, `MAUTIC_URL`, `MAUTIC_CLIENT_ID`, `MAUTIC_CLIENT_SECRET`. Setting them changes nothing.

**Tooling only, not for servers:** `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`, `STAGING_TARGET`, `STAGING_SUPABASE_PLAN`. `NEXT_PUBLIC_LOCAL_DEMO` and `NEXT_PUBLIC_DEMO_PASSWORD` must be empty on any hosted build.
