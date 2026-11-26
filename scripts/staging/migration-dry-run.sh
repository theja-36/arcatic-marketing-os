#!/usr/bin/env bash
# READ-ONLY migration preview for the hosted staging Supabase project. Applies NOTHING.
#   1. lists the projects visible to your CLI login (confirms arcatic-staging is the target)
#   2. links this folder to the staging project (writes only supabase/.temp locally)
#   3. `supabase db push --dry-run` -> prints which migrations WOULD be applied
# The DB password is read from .env.staging into an environment variable (never printed, never in argv).
# Run from a terminal where you ran `npx supabase@2.122.1 login`:  bash scripts/staging/migration-dry-run.sh
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../.."

REF="${STAGING_PROJECT_REF:-$(sed -nE 's#^SUPABASE_URL=\"?https://([a-z0-9]+)\.supabase\.co.*#\1#p' .env.staging | head -1)}"
if [ -z "$REF" ]; then echo "Set STAGING_PROJECT_REF or SUPABASE_URL in .env.staging" >&2; exit 1; fi
SB=(npx --yes supabase@2.122.1)

SUPABASE_DB_PASSWORD="$(node -e 'const {parseEnv}=require("node:util");process.stdout.write(parseEnv(require("fs").readFileSync(".env.staging","utf8")).SUPABASE_DB_PASSWORD??"")')"
if [ -z "$SUPABASE_DB_PASSWORD" ]; then echo "SUPABASE_DB_PASSWORD is empty in .env.staging" >&2; exit 1; fi
export SUPABASE_DB_PASSWORD

echo "== 1/3 projects visible to this login =="
"${SB[@]}" projects list
echo
echo "== 2/3 link to staging project ref $REF =="
"${SB[@]}" link --project-ref "$REF"
echo
echo "== 3/3 DRY RUN (nothing is applied) =="
"${SB[@]}" db push --linked --dry-run
echo
echo "DRY RUN COMPLETE. No migration was applied."
