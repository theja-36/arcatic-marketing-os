#!/bin/sh
# Apply every migration to a throwaway Postgres and run the SQL smoke tests.
#
#   sh scripts/local/db-check.sh                     # uses pgvector if the image is present
#   PG_IMAGE=postgres:16-alpine sh scripts/local/db-check.sh
#
# Without a pgvector image it falls back to a plain Postgres image and, in a temporary COPY of the SQL only,
# replaces the vector type with real[] plus a cosine operator. That checks schema, row-level security and
# grants; it does NOT check pgvector or its index. Nothing is downloaded (--pull=never) and no existing
# container or volume is touched.
set -eu
cd "$(dirname "$0")/../.."
NAME="arcatic-db-check-$$"
W="$(mktemp -d)"
trap 'docker rm -f "$NAME" >/dev/null 2>&1 || true; rm -rf "$W"' EXIT INT TERM

have() { docker image inspect "$1" >/dev/null 2>&1; }
IMAGE="${PG_IMAGE:-}"
if [ -z "$IMAGE" ]; then
  for i in pgvector/pgvector:pg17 postgres:16-alpine postgres:18; do if have "$i"; then IMAGE="$i"; break; fi; done
fi
[ -n "$IMAGE" ] || { echo "No Postgres image available locally."; exit 2; }

mkdir "$W/migrations" "$W/tests"
cp supabase/migrations/*.sql "$W/migrations/"
cp supabase/tests/smoke/*.sql "$W/tests/"
case "$IMAGE" in
  *pgvector*) echo "image: $IMAGE (real pgvector)" ;;
  *)
    echo "image: $IMAGE (pgvector REPLACED by a placeholder: vector behaviour is not checked)"
    for f in "$W"/migrations/*.sql "$W"/tests/*.sql; do
      perl -0pi -e 's/create extension if not exists vector with schema extensions;/create function extensions.cos_dist(a real[], b real[]) returns float8 language sql immutable as \$\$ select 1 - sum(x*y)\/nullif(sqrt(sum(x*x))*sqrt(sum(y*y)),0) from unnest(a,b) t(x,y) \$\$;\ncreate operator extensions.<=> (leftarg = real[], rightarg = real[], function = extensions.cos_dist);/g; s/create index embeddings_hnsw[^;]*;//g; s/extensions\.vector\(1024\)/real[]/g; s/extensions\.vector\b(?!_)/real[]/g' "$f"
    done
    ;;
esac

docker run --pull=never --rm -d --name "$NAME" -e POSTGRES_HOST_AUTH_METHOD=trust "$IMAGE" >/dev/null
n=0
until docker exec "$NAME" psql -U postgres -h 127.0.0.1 -qc "select 1" >/dev/null 2>&1; do
  n=$((n + 1)); [ "$n" -le 100 ] || { echo "Postgres did not start."; exit 2; }
  perl -e 'select(undef,undef,undef,0.3)'
done

run() { docker exec -i "$NAME" psql -U postgres -h 127.0.0.1 -d "$1" -v ON_ERROR_STOP=1 -q -f - < "$2"; }
step() { if ! out=$(run "$1" "$2" 2>&1); then echo "FAIL ($1): $(basename "$2")"; echo "$out" | tail -8; exit 1; fi; }
build() { # database, then any extra setup files to run before the migrations
  db="$1"; shift
  docker exec "$NAME" createdb -U postgres -h 127.0.0.1 "$db"
  step "$db" "$W/tests/00_supabase_stub.sql"
  for f in "$@"; do step "$db" "$f"; done
  for f in "$W"/migrations/*.sql; do step "$db" "$f"; done
}

build smoke
echo "PASS all $(ls "$W"/migrations | wc -l | tr -d ' ') migrations apply to an empty database"
step smoke "$W/tests/10_rls_smoke.sql"
echo "PASS row-level security smoke test"
step smoke "$W/tests/20_grants_check.sql"
echo "PASS grants on a database with Supabase's older default privileges"
case "$IMAGE" in *pgvector*) step smoke supabase/tests/real/30_vector_search.sql; echo "PASS vector search with real pgvector" ;; esac
# optional: more SQL to run against the migrated database (e.g. query checks)
if [ -n "${EXTRA_SQL:-}" ]; then step smoke "$EXTRA_SQL"; echo "PASS $(basename "$EXTRA_SQL")"; fi
# roles are cluster-wide, so the hosted-style database is built second
build hosted "$W/tests/05_hosted_no_default_privileges.sql"
step hosted "$W/tests/20_grants_check.sql"
echo "PASS grants on a hosted-style database (no default privileges)"
