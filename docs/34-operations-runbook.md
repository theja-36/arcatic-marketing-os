# 34 — Operations runbook

**Status: written, never exercised.** There is no hosted environment, monitor or on-call arrangement yet. Treat every procedure as untested until a drill has run it.

## 1. What to watch

| Signal | Where | Healthy | Check every |
|---|---|---|---|
| API alive | `GET /health` | 200 | 1 min |
| API dependencies | `GET /health/ready` | 200 (database and Temporal) | 1 min |
| Worker polling | worker `GET /health` (`WORKER_HEALTH_PORT`; not public) | 200 | 1 min |
| Background work | `GET /admin/queue-health` with `Authorization: Bearer <ADMIN_API_TOKEN>` | `healthy: true` | 5 min |
| AI spend | `GET /admin/ai-usage?days=30` | below your limit | daily |
| Temporal schedules | Temporal UI: `billing-maintenance` (15 min), `analytics-daily` (2 h) | running, not paused | daily |
| Logs | API access log and worker logs (JSON lines, with request id) | no repeated errors | on alert |

**Not built:** an external uptime monitor, alert delivery, metrics, error tracking (`SENTRY_DSN` appears in the example file but nothing reads it). Until a monitor calls the endpoints above, **nobody is told when something breaks.** Choose a monitor before any customer uses the product.

## 2. Queue-health alerts

The response carries ids, kinds and error codes only. Start from the job id and search the logs for it.

| Alert | Likely cause | Do | Do not |
|---|---|---|---|
| Jobs have not moved for 30 minutes | Worker down or not polling the task queue; Temporal unreachable | Check worker health, then Temporal. Restart the worker. The maintenance run closes jobs whose workflow no longer exists and releases their credit holds | Edit job rows by hand |
| 10 or more jobs failed in 24 h | Provider outage, bad key, spend limit reached | Group by `errorCode` and `kind`; check the provider status page and `/admin/ai-usage` | Raise a spend limit without knowing why it was hit |
| Publishes failed | Expired connection, platform rejection, rate limit | Check the channel connection; ask the customer to reconnect | Re-send blindly: a post may already be live. Check the platform first |
| Deletions more than a day overdue | `DATA_PURGE_MODE` not `live`, maintenance schedule stopped, or storage error | Read `reason`; check the schedule | Delete rows by hand: files must go first |

There is **no retry button** for a failed job. The customer starts it again; failed jobs are not charged.

## 3. Incidents

| Severity | Meaning | Respond |
|---|---|---|
| 1 | Data exposed across tenants; secret leaked; content published or money spent without approval | Immediately |
| 2 | Sign-in, generation or publishing down for everyone | Within 1 hour |
| 3 | One feature or one customer affected | Next working day |

Steps: **contain → preserve evidence → fix → tell affected people → write it up.**

Contain with the switches that already exist:

| Problem | Switch (then restart API and worker) |
|---|---|
| Unwanted publishing | `PUBLISH_MODE=dry_run` |
| Unwanted ad spend | `ADS_MODE=dry_run`, **and pause the campaigns in the ad account itself**: the switch does not stop ads already running |
| Unwanted email | `EMAIL_MODE=off` |
| Runaway AI cost | `AI_MONTHLY_SPEND_LIMIT_USD=0`, and set the limit on the provider account |
| Unwanted data removal | `DATA_PURGE_MODE=dry_run` |
| Leaked API key (customer) | Revoke it in Settings → API keys |
| Leaked provider or server key | Rotate it at the provider, update the secret store, restart |

`ENCRYPTION_KEY` protects stored channel credentials. **Rotating it is not designed**: a new key makes existing connections unreadable, so customers would have to reconnect. Keep an offline copy.

Breach notification has legal deadlines that depend on where you and your customers are ([37](37-privacy-legal-checklist.md)). Decide who tells whom before launch.

## 4. Backups and restore drill

| Item | State | Plan |
|---|---|---|
| Database | Supabase Free has **no backups** | Pro before any customer data (7 daily backups; point-in-time recovery costs extra) |
| Stored files | Not included in database backups; **no copy exists** | Scheduled copy of `media` and `service-files` to a second location. Not built |
| Secrets | In env files | Offline encrypted copy, including `ENCRYPTION_KEY` |
| Postiz, Lago, Matomo, Mautic (if run) | Own databases | Daily dumps. Not built |
| Temporal | Cloud keeps history | Nothing to back up; schedules are recreated by the worker |

**Targets (proposed, for you to accept):** lose at most 24 hours of data; restore within 4 hours.

**Drill — quarterly, and once before launch. Needs approval: it creates a billable project.**

1. Note the row counts of `workspaces`, `brands`, `content_items`, `content_versions`, `credit_transactions`, and the number of stored files.
2. Restore the latest backup into a **new** project. Never restore over the original.
3. Copy the files back from the second location.
4. Point a local API at the restored project; run `pnpm staging:preflight`.
5. Sign in with a test user; open a draft and its attached file.
6. Compare counts; record start time, end time, data lost and every manual step.
7. Delete the drill project.

Pass: counts match the backup point, files open, within the targets.

## 5. Privacy requests

| Request | How |
|---|---|
| Export a workspace | Owner or admin: Settings → Team → Export workspace |
| Export own data | Settings → Team → Export my data |
| Delete a workspace | Owner: Settings → Team → Delete workspace (7-day grace). **Removes nothing until `DATA_PURGE_MODE=live`** |
| Delete an account | The person: same page. Refused for a sole owner |

Limits of deletion are listed in [30 §2.1](30-production-audit.md).
