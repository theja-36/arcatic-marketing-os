#!/usr/bin/env bash
# APPLIES the pending migrations to the linked hosted STAGING Supabase project. One-way.
# Requires explicit approval: APPROVED_APPLY=yes bash scripts/staging/migration-apply.sh
# Refuses unless the folder is linked to the expected staging project ref. No seed data is pushed.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../.."

REF="${STAGING_PROJECT_REF:-$(sed -nE 's#^SUPABASE_URL=\"?https://([a-z0-9]+)\.supabase\.co.*#\1#p' .env.staging | head -1)}"
if [ -z "$REF" ]; then echo "Set STAGING_PROJECT_REF or SUPABASE_URL in .env.staging" >&2; exit 1; fi
SB=(npx --yes supabase@2.122.1)

if [ "${APPROVED_APPLY:-}" != "yes" ]; then echo "Refusing: set APPROVED_APPLY=yes after explicit approval." >&2; exit 1; fi
if [ "$(cat supabase/.temp/project-ref 2>/dev/null)" != "$REF" ]; then echo "Refusing: folder is not linked to $REF (run migration-dry-run.sh first)." >&2; exit 1; fi

SUPABASE_DB_PASSWORD="$(node -e 'const {parseEnv}=require("node:util");process.stdout.write(parseEnv(require("fs").readFileSync(".env.staging","utf8")).SUPABASE_DB_PASSWORD??"")')"
if [ -z "$SUPABASE_DB_PASSWORD" ]; then echo "SUPABASE_DB_PASSWORD is empty in .env.staging" >&2; exit 1; fi
export SUPABASE_DB_PASSWORD

echo "== applying migrations to $REF =="
"${SB[@]}" db push --linked --yes
echo
echo "== migration list (local vs remote) =="
"${SB[@]}" migration list --linked
echo
echo "APPLY COMPLETE."
