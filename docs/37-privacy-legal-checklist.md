# 37 — Privacy, legal and data-processing checklist

**Not legal advice.** This lists what the software holds and sends, and what a lawyer needs to decide. Nothing here has been reviewed by one.

## 1. Data held

| Data | Where | Sensitivity |
|---|---|---|
| Name, email, sign-in records | Supabase Auth, `users` | Personal |
| Brand facts, sources, uploaded files, drafts | Database, storage | Customer confidential; may contain personal data |
| Comments and replies imported from social accounts | Community tables | **Personal data of third parties** |
| Connected-account credentials | Database, encrypted | Secret |
| Analytics figures | Database | Business |
| Billing, credits, invoices | Database, billing service | Financial |
| Audit log (including network address) | Database | Personal |
| Push subscriptions | Database | Personal |

## 2. Sub-processors (only once switched on)

| Provider | Receives | Agreement needed |
|---|---|---|
| Supabase | Everything stored | DPA; choose region |
| Hosting provider | Everything in transit | DPA |
| Temporal Cloud | Job inputs (may include drafts and brand text) | DPA; check what is in payloads |
| AI model, embeddings | Brand context, knowledge passages, drafts | DPA; retention and training terms |
| Website reader | URLs and page content | Terms |
| Email provider | Recipient addresses, message text | DPA |
| Publishing service and each social platform | Posts, media, account tokens | Platform developer terms |
| Payment and billing | Billing identity, amounts | DPA |
| Tracing and error tracking | Prompts and outputs if enabled | DPA, or leave off |

## 3. Checklist

| # | Item | Owner | State |
|---|---|---|---|
| 1 | Legal entity and registered address | You | Open |
| 2 | Privacy policy | You + lawyer; draft can be prepared | Open |
| 3 | Terms of service and acceptable use (including who is responsible for published content) | You + lawyer | Open |
| 4 | Data processing agreement offered to customers; published sub-processor list | You + lawyer | Open |
| 5 | Signed DPAs with providers in §2 | You | Open |
| 6 | Which laws apply (India DPDP Act; GDPR/UK GDPR if serving those users; others) | Lawyer | Open |
| 7 | Lawful basis and notice for importing third-party comments | Lawyer | Open |
| 8 | Retention periods: invoices, audit log, provider cost records, backups | You + accountant/lawyer | **Open — blocks `DATA_PURGE_MODE=live`** |
| 9 | Cross-border transfer position (data region and AI providers) | Lawyer | Open |
| 10 | Breach notification process and deadlines | You + lawyer | Open |
| 11 | Contact address for privacy requests; response deadlines | You | Open |
| 12 | AI-generated content disclosure and advertising claims rules | You + lawyer | Open |
| 13 | Minimum age and children's data position | Lawyer | Open |
| 14 | Cookies: the app sets sign-in session cookies; any analytics added later needs consent review | Lawyer | Open |
| 15 | Licence review of AGPL/GPL services and model weights ([30 §5](30-production-audit.md)) | Lawyer | Open |
| 16 | Platform review requirements: privacy policy URL, data-deletion instructions ([32](32-external-approvals-checklist.md)) | You; pages can be built | Open |
| 17 | Tax registration and invoicing rules (GST) | Accountant | Open |

## 4. Built, and not built

Built (fixture or unit tests only, except where [30](30-production-audit.md) says otherwise): workspace and personal export; scheduled workspace deletion and account deletion (removal switched off); row-level security; encrypted channel credentials; audit log.

Not built: correction or restriction workflow; consent records; deleting copies held by providers; malware scanning of uploads; automatic retention expiry; a way to notify customers.
