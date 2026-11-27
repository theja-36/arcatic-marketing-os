#!/usr/bin/env bash
# pnpm secrets:scan
# Looks for secrets in everything git would publish (tracked and not-ignored files) and in the
# history: known key shapes, and the actual values from your local env files.
# It prints file names and which kind or setting matched, never the matching text.
set -uo pipefail
set +x
cd "$(dirname "$0")/../.."
found=0
# a value being searched for goes in a private temporary file, not on a command line
umask 077
pattern="$(mktemp "${TMPDIR:-/tmp}/secret-scan.XXXXXX")" || exit 2
trap 'rm -f "$pattern"' EXIT

files() { git ls-files -z --cached --others --exclude-standard; }
report() { echo "FOUND $1 in: $2"; found=1; }

scan() {  # name, then grep options that supply the pattern
  local name="$1"; shift
  local hits
  hits="$(files | xargs -0 grep -I -l "$@" -- 2>/dev/null | head -20 | tr '\n' ' ')"
  [ -n "$hits" ] && report "$name" "$hits"
  git log --all -p --no-color --no-textconv 2>/dev/null | grep -a "$@" >/dev/null && report "$name" "git history"
}

scan "OpenRouter key" -E -e 'sk-or-v1-[0-9a-f]{40,}'
scan "Anthropic key" -E -e 'sk-ant-[A-Za-z0-9_-]{24,}'
scan "OpenAI-style key" -E -e 'sk-(proj-)?[A-Za-z0-9]{40,}'
scan "Supabase secret key" -E -e 'sb_secret_[A-Za-z0-9_-]{24,}'
scan "Google API key" -E -e 'AIza[0-9A-Za-z_-]{35}'
scan "AWS access key" -E -e 'AKIA[0-9A-Z]{16}'
scan "private key block" -E -e '-----BEGIN [A-Z ]*PRIVATE KEY-----'

# the real values on this machine, matched as plain text
for env in .env .env.staging .env.local apps/web/.env.local; do
  [ -f "$env" ] || continue
  while IFS= read -r line || [ -n "$line" ]; do
    [[ "$line" =~ ^[[:space:]]*([A-Z0-9_]+)=(.*)$ ]] || continue
    name="${BASH_REMATCH[1]}"; value="${BASH_REMATCH[2]}"
    [[ "$name" =~ (KEY|SECRET|TOKEN|PASSWORD|DATABASE_URL|DB_URL) ]] || continue
    [[ "$name" =~ (PUBLIC|ANON|PUBLISHABLE) ]] && continue
    value="${value#"${value%%[![:space:]]*}"}"   # leading spaces
    [[ "$value" == \#* ]] && continue            # nothing set, only a comment
    value="${value%%[[:space:]]#*}"              # trailing comment
    value="${value%"${value##*[![:space:]]}"}"
    value="${value%\"}"; value="${value#\"}"; value="${value%\'}"; value="${value#\'}"
    [ "${#value}" -ge 12 ] || continue
    printf '%s\n' "$value" > "$pattern"
    scan "value of $name (from $env)" -F -f "$pattern"
  done < "$env"
done

if [ "$found" = 0 ]; then echo "No secrets found in publishable files or history."; fi
exit "$found"
