#!/usr/bin/env bash
# Hidden-input prompt that writes ONLY SUPABASE_DB_PASSWORD into .env.staging.
#   - the pasted value is never echoed, never printed, never part of a command line or shell history
#   - every other line of the file is preserved; file mode is preserved
#   - validation: non-empty, no whitespace/control characters (so the file cannot be corrupted)
# Run from anywhere:  bash scripts/staging/set-supabase-db-password.sh
set -euo pipefail
umask 077

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
FILE="${ENV_FILE:-$ROOT/.env.staging}"
FIELD="SUPABASE_DB_PASSWORD"

if [ ! -t 0 ] || [ ! -r /dev/tty ]; then
  echo "This needs an interactive terminal (hidden input). Nothing was changed." >&2
  exit 1
fi
if [ ! -f "$FILE" ]; then
  echo "$FILE not found. Nothing was changed." >&2
  exit 1
fi

if grep -q "^${FIELD}=." "$FILE"; then
  printf '%s already has a value in %s. Overwrite it? [y/N] ' "$FIELD" "$(basename "$FILE")" >/dev/tty
  read -r ans </dev/tty
  case "$ans" in y|Y|yes|YES) ;; *) echo "Left unchanged." >&2; exit 0 ;; esac
fi

# turn terminal echo off BEFORE the prompt appears, so nothing typed or pasted is ever shown
trap 'stty echo </dev/tty 2>/dev/null' EXIT
stty -echo </dev/tty
printf 'Paste the Supabase DATABASE PASSWORD (input is hidden), then press Enter: ' >/dev/tty
IFS= read -rs val </dev/tty
stty echo </dev/tty
trap - EXIT
printf '\n' >/dev/tty

# strip surrounding whitespace / CR from the paste
# drop terminal bracketed-paste markers if the terminal sent them
val="${val//$'\e[200~'/}"
val="${val//$'\e[201~'/}"
val="${val#"${val%%[![:space:]]*}"}"
val="${val%"${val##*[![:space:]]}"}"

if [ -z "$val" ]; then
  unset val; echo "Empty input. Nothing was written." >&2; exit 1
fi
case "$val" in
  sb_secret_*|sb_publishable_*) unset val; echo "That looks like an API key, not the database password. Nothing was written." >&2; exit 1 ;;
esac

# printf is a shell builtin: the value goes through a pipe, not argv.
printf '%s' "$val" | node "$ROOT/scripts/staging/set-env-field.mjs" "$FILE" "$FIELD"
unset val
chmod "$(stat -f '%Lp' "$FILE" 2>/dev/null || stat -c '%a' "$FILE")" "$FILE" 2>/dev/null || true
echo "Done. You can close this tab."
