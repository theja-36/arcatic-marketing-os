# 31 — Integration readiness

Researched **2026-11-26** from the vendors' own pages. Companions: [32 — approvals checklist](32-external-approvals-checklist.md), [33 — cost model](33-production-cost-model.md).

## How to read this

- Facts carry a source link. Vendor pages were read through an automated page reader that paraphrases; **check the page before acting on any number that matters**, especially prices, quotas and legal clauses.
- **"Not stated"** means the page read did not say it. Nothing was filled from memory.
- **Unverified** marks pages that failed to load or were not read.
- "Arcatic today" describes the code in this repository. **No integration below has been connected to a real account**: every one is externally blocked or untested.

## Changes since the code was written (act on these)

| Finding | Effect on Arcatic | Source |
|---|---|---|
| **Stripe is invite-only for Indian businesses.** Individuals are not eligible | Plans are priced in INR, so billing cannot assume Stripe | [Stripe India](https://docs.stripe.com/india-accept-international-payments) |
| Lago's native gateways are Stripe, Adyen and GoCardless; **Razorpay is not listed** | Lago + Razorpay needs a custom adapter, or Razorpay Subscriptions without Lago | [Lago pricing FAQ](https://www.getlago.com/pricing) |
| **Google Ads developer tokens were retired on 2026-09-09**; access now attaches to the Google Cloud project | `services/ads-sync` still *requires* `GOOGLE_ADS_DEVELOPER_TOKEN`; new projects cannot obtain one. Needs a code change, to be verified against the official SDK | [Google Ads](https://developers.google.com/google-ads/api/docs/get-started/dev-token) |
| **Self-hosting Postiz does not remove platform approvals** | You register and get reviewed on every OAuth platform yourself | [Postiz providers](https://docs.postiz.com/providers/overview) |
| Postiz public API: create-post limited to **90/hour per instance**, shared by all tenants (self-host can raise it with `API_LIMIT`) | Must be raised and queued before several customers publish | [Postiz public API](https://docs.postiz.com/public-api) |
| Google Custom Search JSON API is **closed to new customers** | Not used by Arcatic; do not plan on it for competitor research | [Google](https://developers.google.com/custom-search/v1/overview) |
| LinkedIn limits how long member data may be kept: **24 h** (member profile), **48 h** (member comments/posts) | The community inbox must purge LinkedIn comment data on a timer before LinkedIn sync is switched on. No such timer exists | [LinkedIn storage rules](https://learn.microsoft.com/en-us/linkedin/marketing/data-storage-requirements) |
| X requires stored content to be deleted/updated **within 24 h** of removal on X | Same: needs a re-check/purge job before X sync | [X policy](https://docs.x.com/developer-terms/policy) |
| X charges **$0.20 per post containing a link** (vs $0.015 without) | Publishing cost depends on links; credits do not account for it | [X pricing](https://docs.x.com/x-api/getting-started/pricing) |

---

## 1. Instagram and Facebook Pages

| | |
|---|---|
| Official docs | [Content publishing](https://developers.facebook.com/docs/instagram-platform/content-publishing) · [Overview](https://developers.facebook.com/docs/instagram-platform/overview) · [Pages posts](https://developers.facebook.com/docs/pages-api/posts) · [App Review](https://developers.facebook.com/docs/app-review) · [Rate limits](https://developers.facebook.com/docs/graph-api/overview/rate-limiting) |
| Access | Meta developer app. Accounts you do not own need **Advanced Access** → **App Review** + **Business Verification** (only a business admin can do it). Screencast per permission; annual data-use checkup may apply |
| Account types | Instagram professional (business or creator). Facebook-Login setup needs the account linked to a Page. Pages with "Page Publishing Authorization" cannot publish until it is complete |
| Permissions | Publishing: `instagram_basic`, `instagram_content_publish`, `pages_read_engagement` (Instagram-Login variants: `instagram_business_basic`, `instagram_business_content_publish`). Comments: `instagram_manage_comments`. Insights: `instagram_manage_insights`, `read_insights`. Pages: `pages_show_list`, `pages_manage_posts`, `pages_manage_engagement`, `pages_read_user_content` |
| Rate limits | 100 API-published Instagram posts / 24 h (the same page also says 50 — treat 50 as safe). Instagram platform: 4800 × impressions per 24 h per app–user pair. App level: 200 × users per hour |
| Price | Not stated |
| Retention / deletion | A data-deletion callback or instructions URL is mandatory; non-compliance can disable the app |
| Events | Webhooks (`comments`, `mentions`, …) recommended over polling; signed, may be delivered twice, no replay history |
| Formats | Images **JPEG only**; carousel up to 20; Reels; Stories. Media must be at a public URL Meta can fetch. Page scheduled posts 10 min–30 days ahead. Video size/duration limits: not stated on the pages read |
| Failure modes | Long-lived tokens last 60 days; permissions unused 90 days must be re-granted; media containers expire after 24 h; throttle codes 4, 17, 32, 613, 80001, 80002 |
| Approval time | **Not stated** |
| Arcatic today | Through **Postiz** (adapter, fixture-tested). Publish queue and a per-channel table of limits exist; non-JPEG images for Instagram are refused before queueing. Visual posts export JPEG, and an Instagram draft can make a JPEG copy of a still PNG or WebP in the browser (a new library file, so the reviewer approves what is sent). Nothing is converted at publish time. No direct Graph integration, no webhooks, no data-deletion callback |
| Approach | Keep Postiz for publishing. Build: data-deletion callback endpoint; JPEG conversion at publish time for posts that don't come through the editor (needs an image library in the worker); comment webhooks → community inbox (direct, Postiz does not provide this); token-expiry alerts |

## 2. LinkedIn

| | |
|---|---|
| Official docs | [Community Management](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/community-management-overview) · [App review](https://learn.microsoft.com/en-us/linkedin/marketing/community-management-app-review) · [Posts API](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/posts-api) · [Share on LinkedIn](https://learn.microsoft.com/en-us/linkedin/consumer/integrations/self-serve/share-on-linkedin) |
| Access | Member posting: self-serve "Share on LinkedIn" product. Company pages and analytics: Community Management, **Development** then **Standard** tier. Registered legal organisations only; business email; legal name, address, website, privacy policy; Page super-admin verifies the app. Standard needs a narrated screen recording and test credentials. A rejected app cannot re-apply (create a new one) |
| Scopes | `w_member_social`; `w_organization_social`, `r_organization_social` (page admin roles). `r_member_social` is closed to new requests. Postiz additionally asks for Advertising API access to obtain refresh tokens ([Postiz LinkedIn](https://docs.postiz.com/providers/linkedin)) |
| Rate limits | Development tier: 500 calls/app/day, 100/member/day. Standard limits unpublished. Daily reset UTC; 429 |
| Price | Not stated |
| Retention | Member profile data 24 h; member social activity 48 h; organisation social activity 6 weeks (6 months if the org authenticated your app); page admin/reporting data 1 year |
| Events | No general webhook model stated; plan on polling |
| Formats | Text, image, multi-image, video, document, article, poll. No organic carousel. No link scraping for articles (set title/description/thumbnail). Size limits not stated |
| Failures | 401 token, 403 role/scope, 422, 429; async `PUBLISH_FAILED` needs an edit. Versioned header `Linkedin-Version: YYYYMM`; version 202601 is retired 2027-01-15 |
| Approval time | Not stated |
| Arcatic today | Through Postiz. No analytics or comment sync of our own |
| Approach | Launch with member posting (self-serve). Apply for Community Management Development tier early. Add the retention purge before storing any comment |

## 3. X

| | |
|---|---|
| Official docs | [Pricing](https://docs.x.com/x-api/getting-started/pricing) · [Create post](https://docs.x.com/x-api/posts/create-post) · [Rate limits](https://docs.x.com/x-api/fundamentals/rate-limits) · [OAuth 2.0](https://docs.x.com/fundamentals/authentication/oauth-2-0/authorization-code) · [Developer policy](https://docs.x.com/developer-terms/policy). Pages undated |
| Access | Developer account with a written use-case; max 3 apps. Pay-per-use is described for prototyping and limited end users — **beyond that an Enterprise plan is required**; white-label needs separate approval |
| Scopes | `tweet.read`, `tweet.write`, `users.read`, `media.write`, `offline.access` (otherwise tokens die after 2 h) |
| Price | Prepaid credits: post $0.015; post with URL $0.200; post read $0.005; media metadata $0.005. Requests stop at a zero balance |
| Rate limits | Create post 100/15 min per user, 10,000/24 h per app |
| Retention | Delete or update stored content within 24 h of removal; express consent before posting; no identical posts across accounts; show exactly what will be published |
| Events | Activity webhooks billed per event; polling billed per resource |
| Formats | 280 characters (longer with Premium); 4 images, or 1 GIF, or 1 video (20 min / 8 GB without Premium). Quote posts need Enterprise |
| Failures | 429 code 88; problem objects for authorisation and validation; 403 for over-long video |
| Approval time | Not stated |
| Arcatic today | Through Postiz. Thread content type exists. The Postiz X setup page returned 404 (**unverified**) |
| Approach | Treat X as an optional paid channel: meter it, warn on links, block identical cross-account posts |

## 4. TikTok

| | |
|---|---|
| Official docs | [Content Posting API](https://developers.tiktok.com/doc/content-posting-api-get-started) · [Sharing guidelines](https://developers.tiktok.com/doc/content-sharing-guidelines) · [Media transfer](https://developers.tiktok.com/doc/content-posting-api-media-transfer-guide) · [App review](https://developers.tiktok.com/doc/app-review-guidelines) |
| Access | Registered app, public product website with privacy policy and terms (not a login page), demo video, sandbox first. Then a separate **audit**. Apps for internal/private use, or still in development, are rejected |
| Unaudited limits | Private (`SELF_ONLY`) posts only; accounts must be private; 5 users per 24 h |
| Scopes | `video.publish` (direct), `video.upload` (draft), `video.list`, `user.info.*`. No comment-reading scope found |
| Rate limits | 600/min on the read endpoints listed; about 15 posts/creator/day shared across all apps |
| Price / retention | Not stated |
| Required UX | Show creator name; privacy chosen by the user with **no default**; interaction boxes unchecked; commercial-content disclosure; music-usage consent line; preview; **no added watermarks or promotional text** |
| Events | Poll publish status, or webhooks |
| Formats | MP4/WebM/MOV (H.264 recommended), 360–4096 px, up to 4 GB; photos WebP/JPEG up to 20 MB. `PULL_FROM_URL` needs a verified domain |
| Failures | 403 expired upload URL / unverified URL; 429; per-creator posting refusal |
| Approval time | Not stated |
| Arcatic today | Through Postiz. Visibility has no default, interaction boxes start unchecked and the music-usage line is shown. **Still missing from TikTok's required posting screen:** creator name and per-creator options, commercial-content disclosure wording, media preview — the audit would fail |
| Approach | Build the TikTok-specific publish panel before applying |

## 5. YouTube

| | |
|---|---|
| Official docs | [Getting started](https://developers.google.com/youtube/v3/getting-started) · [Quota costs](https://developers.google.com/youtube/v3/determine_quota_cost) · [videos.insert](https://developers.google.com/youtube/v3/docs/videos/insert) · [Audits](https://developers.google.com/youtube/v3/guides/quota_and_compliance_audits) · [Policies](https://developers.google.com/youtube/terms/developer-policies) |
| Access | Google Cloud project + OAuth. Sensitive scopes need OAuth verification (brand verification, justification, demo video; "up to 10 days") ([Google](https://developers.google.com/identity/protocols/oauth2/production-readiness/sensitive-scope-verification)). More quota needs a compliance audit |
| Scopes | `youtube.upload`, `youtube.force-ssl` (comments), `youtube` |
| Quota | 100 uploads/day, 100 searches/day, 10,000 units/day for the rest; comment insert 50 units |
| Price | Not stated |
| Retention | Delete authorised data within 7 days of revocation; other authorised data kept at most 30 days without refresh (summarised portion of the page — **verify**) |
| Formats | Up to 256 GB; default privacy is **public** — Arcatic must always set it explicitly. The page read says unverified projects are *not* restricted to private uploads (**verify**) |
| Events / failures | Push model not stated; `uploadLimitExceeded`, invalid title/tags |
| Approval time | OAuth verification up to 10 days; audit not stated |
| Arcatic today | Through Postiz |
| Approach | Explicit visibility and made-for-kids choices are now required (no defaults). Start verification once the public site and privacy policy exist |

## 6. Google Business Profile

| | |
|---|---|
| Official docs | [Prerequisites](https://developers.google.com/my-business/content/prereqs) · [Setup](https://developers.google.com/my-business/content/basic-setup) · [Posts](https://developers.google.com/my-business/content/posts-data) · [Limits](https://developers.google.com/my-business/content/limits) |
| Access | You need a **verified Business Profile active 60+ days** and its website, then the "Basic API Access" application. Quota 0 = not approved, 300/min = approved. No sandbox |
| Scope | `business.manage` |
| Rate limits | 300/min per API; 10 edits/min per profile |
| Price / retention | Not stated |
| Formats | Standard/event/offer posts with call to action; photo by URL. Product posts not supported |
| Events | Pub/Sub notifications available (reviews details not on pages read) |
| Approval time | Not stated |
| Arcatic today | Through Postiz (`gbp` channel). No review sync |
| Approach | **Start the 60-day clock now** if no profile exists |

## 7. WordPress

| | |
|---|---|
| Official docs | [Authentication](https://developer.wordpress.org/rest-api/using-the-rest-api/authentication/) · [Application Passwords](https://developer.wordpress.org/advanced-administration/security/application-passwords/) · [Posts](https://developer.wordpress.org/rest-api/reference/posts/) · [Media](https://developer.wordpress.org/rest-api/reference/media/) |
| Access | No vendor approval. The customer's site (WordPress 5.6+, HTTPS) and a per-user application password |
| Limits / price | Not stated (host-dependent). WordPress.com differences: not stated (**unverified**) |
| Formats | Posts with status draft/publish/future, categories, tags, featured media |
| Failures | 401/403: security plugins, proxies stripping `Authorization`, application passwords disabled |
| Arcatic today | **Direct adapter** (`packages/integrations/src/wordpress.ts`) with SSRF check; fixture-tested only |
| Approach | The first publishing integration to verify end to end: it only needs a test site |

## 8. Google Analytics 4 and Search Console

| | |
|---|---|
| Official docs | [GA4 Data API](https://developers.google.com/analytics/devguides/reporting/data/v1) · [GA4 quotas](https://developers.google.com/analytics/devguides/reporting/data/v1/quotas) · [Search Console auth](https://developers.google.com/webmaster-tools/v1/how-tos/authorizing) · [Search Console limits](https://developers.google.com/webmaster-tools/limits) |
| Access | Cloud project + OAuth; sensitive-scope verification may apply (classification not stated) |
| Scopes | Search Console `webmasters.readonly`; GA4 scope string not stated on pages read |
| Quotas | GA4 standard property: 200,000 tokens/day, 40,000/hour, 10 concurrent. Search Console: 1,200/min per site and per user |
| Price / retention | Not stated |
| Events | Polling only |
| Arcatic today | **Not implemented at all** (no adapter) |
| Approach | New read-only adapter, nightly pull with token-quota awareness; then a "not connected" state until OAuth is verified |

## 9. Google Ads and Meta Ads

| | Google Ads | Meta Ads |
|---|---|---|
| Docs | [Access levels](https://developers.google.com/google-ads/api/docs/api-policy/access-levels) · [Sunset dates](https://developers.google.com/google-ads/api/docs/sunset-dates) | [Authorization](https://developers.facebook.com/docs/marketing-api/overview/authorization) |
| Access | Enable API → Test; apply Explorer; **Basic** needs brand verification (reviewed "within minutes" after it); **Standard** is a manual audit (10 business days) | Your own ad account: standard access. Others': **Full Access** via App Review, needing 500+ calls in 15 days with <15% errors |
| Scopes | OAuth `adwords` (not stated on pages read) | `ads_read`, `ads_management`, `business_management` |
| Limits | Explorer 2,880 ops/day; Basic 15,000/day | Standard 300 + 40 × active ads per hour |
| Versions | v26 latest (v23 sunsets Feb 2027) | Graph v27.0 appears in examples |
| Arcatic today | Python sidecar wrapping the official SDKs; Google SDK pinned to v26; **developer-token requirement is out of date** | Same sidecar; SDK 26.0.4 (**check against v27**) |
| Approach | Drafts and research only; spending stays disabled by policy until you approve test accounts | Same |

## 10. Payments and billing

| | Stripe | Razorpay | Lago |
|---|---|---|---|
| Docs | [India](https://docs.stripe.com/india-accept-international-payments) · [Recurring](https://docs.stripe.com/india-recurring-payments) · [Webhooks](https://docs.stripe.com/webhooks) | [Pricing](https://razorpay.com/pricing/) · [Subscriptions](https://razorpay.com/docs/payments/subscriptions/) · [Webhooks](https://razorpay.com/docs/webhooks/) | [Stripe integration](https://getlago.com/docs/integrations/payments/stripe-integration) · [Pricing](https://www.getlago.com/pricing) |
| Access | **Invite only**; registered Indian business; export purpose code | Self-serve (KYC and activation time not stated on pages read) | Self-host (AGPL-3.0) or Cloud (team-assisted) |
| Fees | Domestic cards 2%; international 3% (+2% conversion); Billing 0.7% | 2% + GST domestic; up to 3% international; subscription cards +0.9% | Cloud: first $100k free then 0.7%; self-host free |
| Rules | RBI: 24 h pre-debit notice; extra authentication above ₹15,000; use Subscriptions for mandates | UPI AutoPay, e-mandate, tokenised cards | Creates a payment intent per invoice |
| Webhooks | Signed (HMAC), retried up to 3 days, unordered, duplicates | Ports 80/443; signature/retry not stated | `invoice.payment_failure`, `payment.requires_action` |
| Arcatic today | none | none | Lago adapter + signed webhook handling, idempotent credit grants; never run against a live Lago |

**Decision needed (see 32):** (a) obtain a Stripe India invite and keep Lago; (b) use Razorpay and write a billing adapter (replacing or bypassing Lago); (c) bill from a non-Indian entity. Recommendation: **(b)** if your company is Indian — it is the self-serve path found.

## 11. Email

| | |
|---|---|
| Official docs | [Resend pricing](https://resend.com/pricing) · [Domains](https://resend.com/docs/dashboard/domains/introduction) · [Rate limit](https://resend.com/docs/api-reference/rate-limit) · [Webhooks](https://resend.com/docs/dashboard/webhooks/introduction) · [Gmail sender rules](https://support.google.com/a/answer/81126) |
| Access | Account + verified sending domain (subdomain recommended). SPF/DKIM; DMARC for bulk senders |
| Price / limits | Free 3,000/month, 100/day; Pro $20 for 50,000. 10 requests/s per team. Data retained 30 days |
| Rules | >5,000/day to Gmail: SPF+DKIM+DMARC, spam rate <0.30% (aim <0.10%), one-click unsubscribe for marketing mail |
| Events | Signed webhooks (delivered, bounced, …); full event list and retry policy not read |
| Arcatic today | SMTP adapter with a recipient allow-list guard (works with Resend's SMTP). No bounce/complaint handling; invitations are links, not emails; Resend domain setup was paused. |
| Approach | Transactional only at launch. Add bounce webhook → suppression list. Marketing email stays out until unsubscribe handling exists |

## 12. AI providers

| | |
|---|---|
| Text — Anthropic | [Pricing](https://platform.claude.com/docs/en/about-claude/pricing) · [Rate limits](https://platform.claude.com/docs/en/api/rate-limits) · [Retention](https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data). Per million tokens: Opus 5.5 $4 in / $20 out; Sonnet 5.5 $2 / $10; Haiku 5.5 $0.10 / $0.50 (prompts ≤100k). Batch −50%; cache reads 0.05–0.1×. Start tier 4,000 requests/min, $500/month spend cap. Inputs/outputs deleted within 30 days (longer for policy violations). **Arcatic today:** implemented provider with structured output; every tier defaults to Opus 5.5 |
| Text — OpenRouter (first gateway, [40](40-ai-integration.md)) | [Limits](https://openrouter.ai/docs/api-reference/limits) · [Models](https://openrouter.ai/models). Read 2026-11-27: free models 20 requests/min and 50/day (1,000/day once $10 of credits has ever been bought). Free models often need companies that may keep prompts. **Arcatic today:** adapter, caps, per-task model table, customers' own accounts (OAuth PKCE) and an evaluation harness built; real calls made with a free model on 2026-11-27, local test stack only; four tasks routed to one free preview model. No paid call; customers' own accounts never exercised against the real service |
| Embeddings | [Voyage pricing](https://docs.voyageai.com/docs/pricing): voyage-4 $0.06/M tokens (200M free), voyage-3.5 $0.06. **Arcatic today:** self-hosted TEI (bge-m3) or Voyage (`voyage-3.5`), 1024 dimensions. Changing model means re-embedding |
| Images | [Gemini pricing](https://aistudio.google.com/docs/pricing): per 1K image, $0.067 (Gemini 3.1 Flash Image) or $0.0336 (the Lite model); [fal](https://fal.ai/pricing) from $0.003 per megapixel (FLUX.1 schnell) to $0.15 per image (Nano Banana Pro). **Arcatic today:** ComfyUI adapter only (needs your own GPU; ComfyUI is GPL-3.0 and each model has its own licence). No hosted image adapter |
| Video | [fal](https://fal.ai/pricing), per second: Kling 2.5 Turbo Pro $0.07, Veo 3.1 Fast $0.15; cheaper models exist. **Arcatic today:** FFmpeg assembly only; no generative video |
| Transcription | [OpenAI pricing](https://developers.openai.com/api/docs/pricing): Whisper $0.006/min. **Arcatic today:** OpenAI-compatible client pointed at a self-hosted Whisper server |
| Failure modes | 429 (rate or ramp limits), spend cap, refusals, timeouts — job layer retries and releases credits |

## 13. Crawling and web search

| | |
|---|---|
| Firecrawl | [Pricing](https://www.firecrawl.dev/pricing) (free 1,000 credits; Hobby $19 for 5,000) · [Limits](https://docs.firecrawl.dev/rate-limits) · [Self-host](https://docs.firecrawl.dev/contributing/self-host). AGPL-3.0 (local licence file). The default self-host is explicitly "not a production architecture" and lacks screenshots and the anti-bot engine. **Arcatic today:** adapter used for brand/website ingestion; no key configured |
| Search | [Brave](https://brave.com/search/api/): about $5 per 1,000 requests; storing results needs a plan with storage rights (summarised portion — **verify**). **Arcatic today:** no search adapter |
| Rules | Respect robots.txt and site terms; SSRF protection applies to every user-supplied URL (D-01 fixed; DNS rebinding remains) |

## 14. Database, storage, CDN, backups

| | |
|---|---|
| Supabase | [Pricing](https://supabase.com/pricing) · [Backups](https://supabase.com/docs/guides/platform/backups) · [File limits](https://supabase.com/docs/guides/storage/uploads/file-limits). Free: pauses when idle, **no backups**, 50 MB files. Pro $25: 8 GB database, 100 GB storage, 7 daily backups. PITR about $100/month. **Database backups do not include stored files** |
| Cloudflare R2 (optional) | [Pricing](https://developers.cloudflare.com/r2/pricing/): $0.015/GB-month, no egress fee |
| Arcatic today | Supabase Free project for staging. No backup job, restore drill or storage-object backup |
| Approach | Pro before any customer data; a scheduled copy of storage buckets to a second location; quarterly restore drill |

## 15. Workflows, observability, error tracking

| | |
|---|---|
| Temporal Cloud | [Pricing](https://temporal.io/pricing): $50 per million actions, no base fee on Developer (support 10%); Business from $500/month. [API keys](https://docs.temporal.io/cloud/api-keys) expire (max 2 years). Self-hosting is the alternative (compose file included) |
| Sentry | [Pricing](https://sentry.io/pricing/): free 5k errors, 1 user; Team $26–29. **Arcatic today: no error tracking** |
| Langfuse | [Pricing](https://langfuse.com/pricing): free 50k units; Core $29. MIT core, `ee/` folders commercial. Adapter exists |
| Arcatic today | Structured logs, access log, health endpoints. No metrics or alerting |

## 16. Web push

| | |
|---|---|
| Docs | [web.dev overview](https://web.dev/articles/push-notifications-overview). Apple's page returned no readable text (**iOS requirements unverified**) |
| Requirements | HTTPS, service worker, permission asked from a user gesture, VAPID keys, encrypted payloads, store subscriptions; no silent pushes |
| Price / approval | No vendor approval for web push. Native apps would need FCM/APNs accounts |
| Arcatic today | Implemented with receipts; macOS desktop delivery was verified earlier, closed-app click and Android remain **BLOCKED/UNVERIFIED** |

## 17. Reused repositories — licence and commercial impact

Read from the LICENSE files in the project folder on 2026-11-26 (GitHub returned 503 for the online copies).

| Project | Licence | Impact as used (separate service over HTTP, unmodified) |
|---|---|---|
| Postiz, Firecrawl, Lago | AGPL-3.0 | Running them unmodified as services is the intended pattern. **Any modification made available to users over a network must be published.** Get legal confirmation |
| ComfyUI, Matomo, Mautic | GPL-3.0 (or later) | Same separation; do not copy code into Arcatic |
| FFmpeg | LGPL/GPL by build; the worker image installs Debian's GPL build | Fine for SaaS; **do not distribute that image** to customers |
| Langfuse | MIT outside `ee/` folders | Do not use `ee/` features without a licence |
| Langflow, Docling, Payload, Fabric.js, Temporal SDK | MIT | Keep notices |
| google-ads-python | Apache-2.0 | Keep notices |
| Meta Business SDK | Meta's own licence | Use only with Facebook APIs; Platform Policy applies |

Model weights (ComfyUI) and hosted-API terms are separate from these code licences.

### Editor and video libraries (checked 2026-11-27)

Tiptap 3.35.0 was installed on 2026-11-27 with approval: 51 new packages, all MIT, 10.6 MB unpacked, as estimated. Nothing else in this table is installed.

Licences and sizes from the npm registry; terms from [Remotion pricing](https://www.remotion.dev/docs/license/pricing), [Remotion LICENSE](https://raw.githubusercontent.com/remotion-dev/remotion/HEAD/LICENSE.md) and [BlockNote pricing](https://www.blocknotejs.org/pricing). Sizes are unpacked, counting only packages not already in the project, resolved without downloading them. Not legal advice.

| Option | Licence | Adds | Verdict |
|---|---|---|---|
| Tiptap 3.35 (`@tiptap/react`, `@tiptap/pm`, `@tiptap/starter-kit`) | MIT, all 51 new packages | about 10.6 MB | **Recommended.** Use only these; Tiptap's paid extensions and cloud are not needed |
| Lexical 0.53 | MIT, 35 packages | about 16.5 MB | Workable; still pre-1.0 |
| BlockNote 0.57 with Mantine | Core MPL-2.0 (changes to its files must be published); `xl-*` packages GPL-3.0 or paid, about $195/month billed yearly | about 30.9 MB | Not recommended: heavier, and the extras are GPL or paid |
| Remotion | Own licence: free for individuals and companies of up to 3; otherwise automated rendering is $0.01 a render with a $100/month minimum. Version 5 will change the terms | not measured | **Do not adopt.** Video rendering already uses FFmpeg |
