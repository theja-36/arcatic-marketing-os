# 35 — Release, migration and rollback plan

**Status: prepared, not executed.** Every step that changes a remote system needs your explicit approval. This supersedes the line in [08](08-deployment.md) saying CI applies migrations on merge: **CI applies nothing.** Server detail is kept in the internal staging plan and [26](26-predeploy-checklist.md).

## 1. Release unit

One git commit. `scripts/staging/shared-server.sh deploy` refuses uncommitted changes and ships `git archive HEAD`, so what runs is what was committed. API, worker and web are built from the same commit.

Before any release:

```bash
pnpm typecheck
```

```bash
pnpm test
```

```bash
sh scripts/local/db-check.sh
```

```bash
node scripts/ui/smoke.mjs && node scripts/ui/journeys.mjs
```

```bash
pnpm audit --prod
```

`pnpm audit --audit-level=high` must exit 0; CI fails otherwise. One moderate advisory is known (audit §5).

## 2. Migrations

**Pending for hosted staging:** it was last at `0020`. Files `0021`–`0029` are not applied to the hosted, local demo or any other real database.

| # | Adds | Changes existing behaviour | Reversal if needed |
|---|---|---|---|
| 0021 | Community tables | No | Drop the three tables (loses their data) |
| 0022 | Trigger stopping a lower role changing a higher one | Yes: some member changes are now refused | Drop the trigger |
| 0023 | 500 MB limit on `service-files` if none is set | Larger uploads refused | Clear the limit |
| 0024 | Dry-run status on schedules and publishing jobs | Widens two check constraints | Leave in place; old code ignores it |
| 0025 | `ai_usage` | No | Drop the table |
| 0026 | `deletion_requests` | No | Drop the table (forgets scheduled deletions) |
| 0027 | `ai_spend_micros` function | No | Drop the function |
| 0028 | `campaigns.reference_media_ids` | No (new column with a default) | Drop the column |
| 0029 | Removes visitor table privileges and `TRUNCATE` from client roles (D-19) | Only where the older default privileges exist | Grant them again (not advised) |

**Procedure**

1. Back up (see [34 §4](34-operations-runbook.md)). On a Free project there is no backup: only apply to data you can lose.
2. Preview, applying nothing: `bash scripts/staging/migration-dry-run.sh`.
3. You compare the printed list with the table above and approve, or not.
4. Apply: `APPROVED_APPLY=yes bash scripts/staging/migration-apply.sh`.
5. Verify: `pnpm staging:preflight`.

**Rules.** Apply migrations **before** deploying the code that needs them. Migrations are forward-only; to undo, write a new migration. Make changes in two releases when old and new code must both work: add first, remove later. The reversal column above is a design note: **no down script has been written or tested.**

**Order for this release:** `0021`–`0029`, then code. The new code needs `0025` and `0027` for any AI call once a spend limit is set, and `0028` for campaign screens and campaign drafting; it fails without them.

## 3. Deploy

1. Environment complete ([36](36-environment-inventory.md)); `pnpm staging:preflight --offline` passes.
2. All send switches safe: `PUBLISH_MODE=dry_run`, `ADS_MODE=dry_run`, `DATA_PURGE_MODE=dry_run`, `EMAIL_MODE` not `all`.
3. Migrations applied and verified (§2).
4. `scripts/staging/shared-server.sh precheck` (read-only).
5. `APPROVED_DEPLOY=yes scripts/staging/shared-server.sh deploy`.
6. `pnpm staging:preflight` (live); queue health `healthy: true`.
7. Record commit, time and results in `docs/evidence/staging/`.

## 4. Rollback

| Situation | Action |
|---|---|
| New build misbehaves | `ROLLBACK_CONFIRM=yes scripts/staging/shared-server.sh rollback` (previous images) |
| Bad configuration | Restore `.env.staging.prev` on the server, restart |
| Bad migration | Forward-fix with a new migration. Restore a backup only if data is damaged, and accept losing what was written since |
| Workflow code changed | Running workflows replay old history. New steps are guarded with `patched()`; keep the guard until old runs have finished |

Rollback has **never been rehearsed** on a server. Rehearse once on staging before launch.

## 5. Staged rollout

| Stage | Who | Providers on | Move on when |
|---|---|---|---|
| 0 Local | You | None | You accept the local preview |
| 1 Hosted staging | You | Test accounts, one at a time | Preflight passes; hosted journeys recorded; restore drill and rollback rehearsal done |
| 2 Private beta | 3–5 invited businesses | AI with a spend limit; email; publishing only through routes approved for them | Two weeks with no severity-1 or -2 incident; cost per workspace measured |
| 3 Paid beta | Up to 20 | Payments live | Billing reconciles for one full cycle |
| 4 General availability | Public | As approved | All gates in [38](38-launch-gates.md) pass |

**Stop and roll back** on: any cross-tenant data exposure; publishing or spending without approval; credits charged for failed work; AI spend above the limit.

Turn on one provider at a time. There is no per-customer feature flag: a provider key applies to the whole installation, so stage 2 is limited by who is invited (disable open sign-up in Supabase Auth).
