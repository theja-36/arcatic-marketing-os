# Timed generation and scheduled runs on a real Temporal server — 2026-12-04

With your approval, the Temporal dev server image (`temporalio/temporal:latest`, 40 MB download, 169 MB on disk) was run in Docker on this Mac only (`server start-dev`, namespace `default`, storage in memory). It replaced the in-memory **test** server, which cannot run schedules. API and worker against the local test stack (`arcatic-verify`). The container was removed afterwards; the image is kept.

## Scheduled runs

| Schedule | Result |
|---|---|
| Created by the worker on start | `billing-maintenance` (every 15 minutes), `daily-brief` (01:30 UTC), `analytics-daily` (every 2 hours). On the test server these failed with "Could not create the billing schedule" |
| `billing-maintenance` | Fired by itself at 13:30:00 UTC and completed. It sent the reminders that were due on the demo data (review window, awaiting approval, overdue requests: 3 each, in-app) |
| `daily-brief` (triggered on demand) | Completed; wrote today's brief for the throwaway brand ("A quiet day. Nothing needs you.") with one in-app notice. The demo brand already had today's brief, so none was added |
| `analytics-daily` (triggered on demand) | Completed; no workspace has a connected source, so it had nothing to sync |

## 68 Timed generation

Throwaway brand "[CHECK] Monsoon Tea", removed afterwards (trial brand limit raised to 2 and put back to 1). Campaign in **scheduled** mode, 1 day ahead. Real free model (`baidu/ernie-5.5-flash-preview:free`); 4 model requests.

| Step | Result |
|---|---|
| Topic dated 5 December (within 1 day) and one dated 7 December, both approved; campaign started | The 5 December topic was drafted at once; the 7 December topic stayed approved. The runner recorded "waiting until 2026-12-06T03:30:00Z" (09:00 IST the day before) |
| The 7 December topic moved to 5 December | The runner was woken and drafted it |
| Both drafts | Real model, brand check passed |
| Cancelled | Campaign and runner cancelled |

Not waited for: the runner's wait running out on its own at 09:00 IST on 6 December (it is a durable Temporal timer, the same kind that fired the billing schedule above). Not covered: a persistent Temporal database, Temporal Cloud, more than one worker.
