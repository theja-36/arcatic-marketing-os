# 32 — External approvals checklist

As of **2026-11-26**. Nothing below has been applied for. Sources and detail: [31](31-integration-readiness.md).

**Columns:** *You apply* = only you can do it (identity, legal entity, payment, accepting terms). *Claude can prepare* = drafts and code in this repository. *Evidence needed* = what the reviewer asks for. **Never paste secrets into chat** — put them in the ignored env file or the host's secret store.

## Start here (long lead times or prerequisites for others)

| # | You do | Why first |
|---|---|---|
| 1 | Confirm the **legal entity** (registered company name, address, country) | LinkedIn accepts only registered organisations; Meta Business Verification; payment KYC |
| 2 | Choose the **product domain**, and a business email on it | Every review needs a website and matching email |
| 3 | Publish a **public product website with privacy policy, terms and a data-deletion page** | Required by Meta, LinkedIn, TikTok and Google. TikTok rejects a login-only page |
| 4 | Create a **Google Business Profile** if you have none | Its API needs a profile active for 60+ days |
| 5 | Decide the **payment provider** (D-1 below) | Blocks billing work |

## Decisions only you can make

| ID | Decision | Options | Recommendation |
|---|---|---|---|
| D-1 | Billing provider (Stripe India is invite-only; Lago has no Razorpay gateway) | Stripe invite + Lago · Razorpay with a new adapter · non-Indian entity | Razorpay, if the company is Indian |
| D-2 | Hosting for the app, worker and Temporal | Temporal Cloud + VPS · self-hosted Temporal | Temporal Cloud (usage pricing, no base fee) |
| D-3 | Run Postiz self-hosted or use direct platform APIs | Postiz keeps current code; you still do every review | Keep Postiz |
| D-4 | Offer X at all | Every post costs money; larger scale needs Enterprise | Leave off at launch |
| D-5 | Image generation | Hosted API (new adapter) · own GPU with ComfyUI | Hosted API |
| D-6 | Default AI model tier | Today everything uses Opus 5.5 | Route economy work to a cheaper model after a quality check (see 33) |

## Approvals

### Publishing platforms

| Platform | You apply | Claude can prepare | Evidence needed | Blocks launch? |
|---|---|---|---|---|
| **Meta (Instagram + Facebook)** | Developer app; Business Verification; App Review with Advanced Access; accept terms | Permission-by-permission justifications, screencast script, data-deletion callback code, privacy-policy draft | Screencast per permission, working app, privacy policy, data-deletion URL, business documents | **Yes**, for publishing to customers' IG/Facebook. Your own accounts work without review for testing |
| **LinkedIn (member posts)** | Add "Share on LinkedIn" to a developer app | Setup guide, configuration | Page association | No (self-serve) |
| **LinkedIn (company pages)** | Community Management: Development tier, then Standard | Use-case text, screen-recording script, test-user steps, retention purge job | Registered organisation, business email, legal name and address, website, privacy policy, Page super-admin verification, narrated recording, test credentials | Yes, if page publishing is in the launch scope |
| **TikTok** | Developer app, then audit | The required TikTok posting screen, justifications, demo script, sandbox setup | Public website, privacy and terms, demo video, finished (not test) product | Yes, for public posts. Unaudited posts are private only |
| **YouTube** | Google Cloud project; OAuth verification; quota audit only if more than 100 uploads/day | Scope justifications, demo script, explicit privacy selector | Verified domain, home page, privacy policy, unlisted demo video | Yes, for customers' channels (verification) |
| **Google Business Profile** | "Basic API Access" request | Request wording | Verified profile 60+ days old, website | Only if GBP is in launch scope |
| **X** | Developer account, use-case description, buy credits | Use-case text, spend limits and warnings in the product | Use-case description | Only if offered |
| **WordPress** | Nothing — each customer creates an application password | In-product instructions | A test site | No |

### Analytics and ads

| Service | You apply | Claude can prepare | Evidence needed | Blocks launch? |
|---|---|---|---|---|
| GA4 / Search Console | Cloud project; OAuth verification | The adapter (not built), justifications | As for YouTube | No — ship as "not connected" |
| Google Ads | Cloud project access level (Explorer → Basic) | Remove the developer-token requirement; test setup | Brand verification | No — ads stay disabled |
| Meta Ads | `ads_read`/`ads_management` Full Access | Justification | 500+ successful calls in 15 days | No — ads stay disabled |

### Money, messages, infrastructure

| Service | You apply / buy | Claude can prepare | Evidence needed | Blocks launch? |
|---|---|---|---|---|
| Payment provider | Account, KYC, bank account, live keys, tax settings | Adapter, test-mode flows, webhook handling | Company and bank documents | **Yes**, for paid plans |
| Lago (if kept) | Self-host or Cloud request | Compose file, plan configuration | — | With billing |
| Email (Resend or other) | Account, domain, DNS records, plan | DNS record list, templates, bounce handling | Domain ownership | **Yes** — sign-up confirmation and password reset |
| AI text (Anthropic) | API key with billing and a spend limit | Cost limits, model routing, evaluation set | Payment method | **Yes** — core product |
| Embeddings | Voyage key, or host TEI | Either | Payment method (Voyage) | Yes for knowledge search |
| Images / video | Provider key and budget | Hosted adapter | — | Only if sold at launch |
| Crawling | Firecrawl plan or self-host | Configuration | — | Yes for website ingestion |
| Supabase | Pro plan (backups, no pausing) | Migration dry-run, backup and restore runbook | — | **Yes** |
| Temporal Cloud / hosting / DNS | Accounts, purchases, DNS | Compose files, environment inventory, rollout plan | — | **Yes** |
| Error tracking | Sentry (or similar) account | Integration | — | Strongly advised |
| Push (native apps later) | Apple and Google developer accounts | — | — | No |

## Legal (not engineering — get advice)

| Item | You do | Claude can prepare | Blocks launch? |
|---|---|---|---|
| Privacy policy, terms of service, acceptable use | Approve and publish | First drafts from the real data inventory | **Yes** |
| Data processing agreement and sub-processor list | Sign with providers; offer to customers | Sub-processor table | Yes for business customers |
| Data-protection duties (India DPDP; GDPR if you serve the EU) | Legal review | Gap list; export and deletion flows (built; deletion is off until you decide invoice and audit retention) | Yes |
| AGPL obligations (Postiz, Firecrawl, Lago) | Legal opinion | Licence inventory (31 §17) | Yes — confirm before commercial use |
| AI-generated content disclosure and rights | Policy decision | Product labels | Advised |
| GST invoicing | Accountant | Invoice fields | Yes for paid plans |

## Blocking summary — a paid public launch cannot happen without

1. Legal entity, domain, public website, privacy policy, terms.
2. Hosted database on a paid plan, hosting, DNS, email sending domain.
3. An AI text key with a spend limit.
4. A payment provider that accepts your business.
5. At least one publishing route approved for customers' accounts — otherwise sell it as drafting and planning with export only.

A **private beta with your own accounts** needs only items 2 (smaller scale) and 3, plus each platform's test or development mode.

## When you have something ready

Tell me which item is done and where the value is stored (variable name only). I will wire it, run it against a test account, and record the evidence. I will ask before anything publishes, sends, charges or deploys.
