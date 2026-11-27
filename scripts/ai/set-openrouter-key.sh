#!/usr/bin/env bash
# Puts your OpenRouter key into an env file without showing it.
#   bash scripts/ai/set-openrouter-key.sh               # .env
#   bash scripts/ai/set-openrouter-key.sh .env.staging
# The key is typed (or pasted) at a hidden prompt. It never goes on a command line, so it
# stays out of shell history and the process list, and this script never prints it.
set -euo pipefail
set +x   # never trace: tracing would print the key
cd "$(dirname "$0")/../.."
file="${1:-.env}"

[ -f "$file" ] || { echo "$file doesn't exist. Create it first (see ${file}.example or .env.example)."; exit 1; }
if git rev-parse --is-inside-work-tree >/dev/null 2>&1 && git ls-files --error-unmatch "$file" >/dev/null 2>&1; then
  echo "$file is tracked by git, so a key must not go in it."; exit 1
fi

printf 'Paste your OpenRouter key (input is hidden), then press Return: ' >&2
IFS= read -r -s key || true
echo >&2
key="${key//[$'\r\t ']/}"
[[ "$key" =~ ^sk-or-[A-Za-z0-9_-]{16,}$ ]] || { echo "That doesn't look like an OpenRouter key (they start with sk-or-). Nothing changed."; exit 1; }

umask 077
tmp="$(mktemp "${file}.XXXXXX")"
trap 'rm -f "$tmp"' EXIT
seen_key=0; seen_provider=0; replaced_provider=""
while IFS= read -r line || [ -n "$line" ]; do
  case "$line" in
    OPENROUTER_API_KEY=*) printf 'OPENROUTER_API_KEY=%s\n' "$key"; seen_key=1 ;;
    AI_PROVIDER=*)
      old="${line#AI_PROVIDER=}"
      [ -n "$old" ] && [ "$old" != "openrouter" ] && replaced_provider="$old"
      printf 'AI_PROVIDER=openrouter\n'; seen_provider=1 ;;
    *) printf '%s\n' "$line" ;;
  esac
done < "$file" > "$tmp"
[ "$seen_provider" = 1 ] || printf 'AI_PROVIDER=openrouter\n' >> "$tmp"
[ "$seen_key" = 1 ] || printf 'OPENROUTER_API_KEY=%s\n' "$key" >> "$tmp"
chmod 600 "$tmp"
mv "$tmp" "$file"
trap - EXIT
echo "Saved to $file (readable only by you). AI_PROVIDER is now openrouter.${replaced_provider:+ It was \"$replaced_provider\" before.}"
git check-ignore -q "$file" 2>/dev/null || echo "Warning: git doesn't ignore $file. Don't commit it."

if [ -t 0 ]; then
  printf 'Check the key with OpenRouter now? It reads your limits only and costs nothing. [y/N] '
  IFS= read -r answer || true
  if [[ "$answer" =~ ^[Yy] ]]; then
    # the header goes in on standard input, not as an argument
    printf 'Authorization: Bearer %s\n' "$key" \
      | curl -sS --max-time 20 -H @- https://openrouter.ai/api/v1/key \
      | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{const d=JSON.parse(s).data;if(!d)throw 0;const f=d.free_model_daily_requests;console.log("Key accepted. Free tier: "+(d.is_free_tier?"yes":"no")+(f?". Free requests left today: "+f.remaining+" of "+f.limit:"")+".")}catch{console.log("OpenRouter did not accept the key.")}})'
  fi
fi
unset key
echo "Restart the API and worker so they pick it up."
