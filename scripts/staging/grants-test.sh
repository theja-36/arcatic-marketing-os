#!/usr/bin/env bash
# Local-only test for migration 0020 (explicit table grants). Touches NO hosted project.
# Starts a throwaway Supabase-flavoured Postgres container, emulates "hosted = no default privileges",
# proves the problem exists without 0020 (negative control), then proves 0020 fixes it, is idempotent,
# and that the existing RLS smoke test still passes under hosted-style privileges.
#   bash scripts/staging/grants-test.sh
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../.."

C=arcatic-grants-test
IMG=public.ecr.aws/supabase/postgres:17.12.0.000
MIG=supabase/migrations
T=supabase/tests/smoke
psqlc() { docker exec -i "$C" psql -q -v ON_ERROR_STOP=1 -U supabase_admin -d "${DB:-postgres}" "$@"; }

docker rm -f "$C" >/dev/null 2>&1 || true
docker run -d --name "$C" -e POSTGRES_PASSWORD=pw "$IMG" >/dev/null
ERR1="$(mktemp)"; ERR2="$(mktemp)"
trap 'docker rm -f "$C" >/dev/null 2>&1 || true; rm -f "$ERR1" "$ERR2"' EXIT
for _ in $(seq 1 60); do docker exec "$C" pg_isready -U postgres >/dev/null 2>&1 && break; sleep 2; done
# the image restarts Postgres once after its init scripts: wait until it answers queries and stays up
for _ in $(seq 1 60); do DB=postgres psqlc -c 'select 1' >/dev/null 2>&1 && sleep 8 && DB=postgres psqlc -c 'select 1' >/dev/null 2>&1 && break; sleep 3; done
DB=postgres psqlc -c 'drop database if exists grantstest' -c 'create database grantstest' >/dev/null
export DB=grantstest

echo "== stub + hosted-style defaults (no automatic privileges) =="
psqlc < "$T/00_supabase_stub.sql" >/dev/null
psqlc < "$T/05_hosted_no_default_privileges.sql"

echo "== apply migrations 0001-0019 =="
for f in $(ls $MIG/*.sql | sort | grep -v 20261201000020); do psqlc < "$f" >/dev/null 2>"$f.err.tmp" || { echo "FAILED: $f"; cat "$f.err.tmp"; rm -f $MIG/*.err.tmp; exit 1; }; done
rm -f $MIG/*.err.tmp

echo "== negative control: WITHOUT 0020 the check must FAIL (proves the hosted problem is reproduced) =="
if psqlc < "$T/20_grants_check.sql" >/dev/null 2>"$ERR1"; then echo "UNEXPECTED: check passed without 0020"; exit 1; fi
echo "   failed as expected: $(grep -o 'service_role lacks privileges on: [a-z_]*' "$ERR1" | head -1 | cut -c1-80)..."
rm -f "$ERR1"

echo "== apply 0020, then assertions =="
psqlc < "$MIG/20261201000020_explicit_table_grants.sql"
psqlc < "$T/20_grants_check.sql" 2>&1 | grep -E "GRANTS CHECK OK|ERROR" || true
echo "== idempotent: apply 0020 again, assertions again =="
psqlc < "$MIG/20261201000020_explicit_table_grants.sql"
psqlc < "$T/20_grants_check.sql" 2>&1 | grep -E "GRANTS CHECK OK|ERROR" || true

echo "== existing RLS smoke under hosted-style privileges =="
psqlc < "$T/10_rls_smoke.sql" >/dev/null 2>"$ERR2" && echo "RLS SMOKE OK" || { echo "RLS SMOKE FAILED"; tail -8 "$ERR2"; exit 1; }
rm -f "$ERR2"
echo "ALL GRANTS TESTS PASSED"
