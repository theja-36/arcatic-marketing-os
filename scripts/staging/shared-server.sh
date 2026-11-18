#!/usr/bin/env bash
# Staging on a SHARED VPS (a Coolify/Traefik host that already runs other containers).
#
#   scripts/staging/shared-server.sh precheck     read-only: memory, swap, disk, Traefik network, name clashes, DNS
#   scripts/staging/shared-server.sh deploy       NEEDS owner approval: APPROVED_DEPLOY=yes ... deploy
#   scripts/staging/shared-server.sh status       read-only: our containers, memory, health
#   scripts/staging/shared-server.sh stop         stops ONLY the arcatic-os-staging project
#   scripts/staging/shared-server.sh rollback     ROLLBACK_CONFIRM=yes: previous images back, or remove ONLY the staging project
#   scripts/staging/shared-server.sh down         DOWN_CONFIRM=yes: remove ONLY the staging containers/network (no volumes, no orphans)
#
# Uses the SSH host alias given in SSH_HOST (required). Never touches other containers,
# the firewall, DNS or Traefik's configuration. Secrets travel over SSH to a mode-600 file and are never printed.
set -euo pipefail
SSH_HOST="${SSH_HOST:?set SSH_HOST to the SSH config alias of the staging server}"
DIR="${STAGING_DIR:-/srv/arcatic-os-staging}"   # fixed path; STAGING_DIR is only for local rehearsals
PROJECT=arcatic-os-staging
ENV_FILE="${ENV_FILE:-.env.staging}"
MIN_AVAIL_MB="${MIN_AVAIL_MB:-3000}"      # refuse to build/start if the server has less memory available than this
MIN_DISK_GB="${MIN_DISK_GB:-20}"
cmd="${1:-}"
remote() { ssh -o BatchMode=yes -o ConnectTimeout=15 "$SSH_HOST" "$@"; }
COMPOSE_FILE=infrastructure/docker-compose.staging-shared.yml
dc() { echo "docker compose -p $PROJECT -f $COMPOSE_FILE --env-file .env.staging"; }
# Every state-changing command below goes through `dc` (project-scoped). Before any of them, prove that the
# compose file defines exactly our three services and that the only external network is Traefik's (never created/removed).
guard() {
  local svcs ext
  svcs="$(remote "cd $DIR && WEB_HOST=x API_HOST=x $(dc) config --services" | sort | tr '\n' ' ')"
  [ "$svcs" = "api web worker " ] || { echo "Refusing: compose defines unexpected services: $svcs"; exit 3; }
  ext="$(remote "cd $DIR && WEB_HOST=x API_HOST=x $(dc) config" | awk '/^networks:/ {n=1} n && /external: true/ {c++} END {print c+0}')"
  [ "$ext" = "1" ] || { echo "Refusing: unexpected number of external networks ($ext)"; exit 3; }
}
val() { grep -E "^$1=" "$ENV_FILE" | head -1 | cut -d= -f2- | sed -E "s/[[:space:]]+#.*$//" | tr -d "\""; }

precheck() {
  local fail=0 web api ip
  web="$(val APP_URL | sed -E 's#^https?://##; s#/.*##')"; api="$(val API_PUBLIC_URL | sed -E 's#^https?://##; s#/.*##')"
  echo "== server (read-only)"
  remote 'bash -s' <<'REMOTE' || fail=1
set -e
avail=$(awk '/MemAvailable/ {print int($2/1024)}' /proc/meminfo)
swapused=$(awk '/SwapTotal/ {t=$2} /SwapFree/ {f=$2} END {print int((t-f)/1024)}' /proc/meminfo)
disk=$(df -BG --output=avail / | tail -1 | tr -dc 0-9)
echo "MemAvailable_MB=$avail SwapUsed_MB=$swapused DiskFree_GB=$disk Load=$(cut -d' ' -f1-3 /proc/loadavg)"
docker network inspect coolify >/dev/null 2>&1 && echo "network coolify: present" || echo "network coolify: MISSING"
docker ps --format '{{.Names}}' | grep -q '^coolify-proxy$' && echo "traefik (coolify-proxy): running" || echo "traefik: NOT running"
n=$(docker ps -a --format '{{.Names}}' | grep -c '^arcatic-os-staging-' || true); echo "existing arcatic-os-staging containers: $n"
[ -d /srv/arcatic-os-staging ] && echo "/srv/arcatic-os-staging: exists" || echo "/srv/arcatic-os-staging: absent"
REMOTE
  read -r avail disk < <(remote "awk '/MemAvailable/ {printf \"%d \", \$2/1024}' /proc/meminfo; df -BG --output=avail / | tail -1 | tr -dc 0-9") || true
  [ "${avail:-0}" -ge "$MIN_AVAIL_MB" ] && echo "PASS memory available ${avail} MB ≥ ${MIN_AVAIL_MB}" || { echo "FAIL memory available ${avail:-?} MB < ${MIN_AVAIL_MB}"; fail=1; }
  [ "${disk:-0}" -ge "$MIN_DISK_GB" ] && echo "PASS disk free ${disk} GB ≥ ${MIN_DISK_GB}" || { echo "FAIL disk free ${disk:-?} GB < ${MIN_DISK_GB}"; fail=1; }
  echo "== DNS (from here)"
  ip="$(remote "curl -fsS -m 5 https://api.ipify.org" 2>/dev/null || true)"
  for h in "$web" "$api"; do
    [ -z "$h" ] && { echo "FAIL hostname not set in $ENV_FILE (APP_URL / API_PUBLIC_URL)"; fail=1; continue; }
    got="$(dig +short "$h" A | head -1)"
    [ -n "$got" ] && [ "$got" = "$ip" ] && echo "PASS $h → $got" || { echo "FAIL $h resolves to '${got:-nothing}', server is '${ip:-?}'"; fail=1; }
  done
  return $fail
}

case "$cmd" in
  precheck) precheck && echo "precheck OK" || { echo "precheck found problems"; exit 1; } ;;
  status)
    remote "docker ps -a --filter name=${PROJECT}- --format '{{.Names}}\t{{.Status}}'; docker stats --no-stream --format '{{.Name}}\t{{.MemUsage}}\t{{.CPUPerc}}' \$(docker ps -q --filter name=${PROJECT}-) 2>/dev/null; free -m | sed -n 1,3p" ;;
  stop) guard; remote "cd $DIR && $(dc) stop" ;;
  down)
    [ "${DOWN_CONFIRM:-}" = "yes" ] || { echo "Refusing: set DOWN_CONFIRM=yes. This removes only the $PROJECT containers and its private network."; exit 2; }
    guard; remote "cd $DIR && $(dc) down" ;;       # no -v (we have no volumes) and no --remove-orphans: nothing outside the project can be touched
  rollback)
    [ "${ROLLBACK_CONFIRM:-}" = "yes" ] || { echo "Refusing: set ROLLBACK_CONFIRM=yes."; exit 2; }
    guard
    if remote "docker image inspect arcatic-os-api:previous arcatic-os-web:previous arcatic-os-worker:previous >/dev/null 2>&1"; then
      echo "== restore the previous images, recreate ONLY the three staging services"
      for svc in api web worker; do remote "docker tag arcatic-os-$svc:previous arcatic-os-$svc:staging"; done
      remote "cd $DIR && $(dc) up -d --no-build --force-recreate"
    else
      echo "== no previous images (first deploy): removing the staging project instead"
      remote "cd $DIR && $(dc) down"
    fi
    "$0" status ;;
  deploy)
    [ "${APPROVED_DEPLOY:-}" = "yes" ] || { echo "Refusing: the owner has not approved a deploy (set APPROVED_DEPLOY=yes)."; exit 2; }
    [ "$(val STAGING_TARGET)" = "staging" ] || { echo "Refusing: STAGING_TARGET must be staging in $ENV_FILE"; exit 2; }
    precheck || { echo "Refusing to deploy: precheck failed."; exit 1; }
    commit="$(git rev-parse --short HEAD)"; git diff --quiet && git diff --cached --quiet || { echo "Refusing: uncommitted changes (deploy a commit)."; exit 2; }
    echo "== ship commit $commit (git archive; no secrets in it)"
    remote "mkdir -p $DIR && chmod 700 $DIR && find $DIR -mindepth 1 -maxdepth 1 ! -name '.env.staging*' -exec rm -rf {} +"
    git archive --format=tar HEAD | remote "tar -x -C $DIR"
    echo "== ship $ENV_FILE (mode 600, not printed)"
    remote "[ -f $DIR/.env.staging ] && cp -p $DIR/.env.staging $DIR/.env.staging.prev || true"      # config rollback copy (mode 600)
    ssh -o BatchMode=yes "$SSH_HOST" "umask 177 && cat > $DIR/.env.staging" < "$ENV_FILE"
    WEB_HOST="$(val APP_URL | sed -E 's#^https?://##; s#/.*##')"; API_HOST="$(val API_PUBLIC_URL | sed -E 's#^https?://##; s#/.*##')"
    guard
    echo "== keep the currently running images as :previous (for rollback)"
    for svc in api web worker; do remote "docker image inspect arcatic-os-$svc:staging >/dev/null 2>&1 && docker tag arcatic-os-$svc:staging arcatic-os-$svc:previous || true"; done
    echo "== build one image at a time, lowest priority, memory-checked"
    for svc in api web worker; do
      avail="$(remote "awk '/MemAvailable/ {printf \"%d\", \$2/1024}' /proc/meminfo")"
      [ "$avail" -ge "$MIN_AVAIL_MB" ] || { echo "Stopping: only ${avail} MB available before building $svc."; exit 1; }
      remote "cd $DIR && WEB_HOST=$WEB_HOST API_HOST=$API_HOST nice -n 19 ionice -c3 docker compose -p $PROJECT -f $COMPOSE_FILE --env-file .env.staging build $svc"
    done
    echo "== verify the web image really contains THIS environment's public values (NEXT_PUBLIC_* are baked in at build time)"
    NEXT_API="$(val NEXT_PUBLIC_API_URL)"; NEXT_SB="$(val NEXT_PUBLIC_SUPABASE_URL)"
    for want in "$NEXT_API" "$NEXT_SB"; do
      [ -n "$want" ] || { echo "Refusing: a NEXT_PUBLIC_ value is empty in $ENV_FILE"; exit 1; }
      remote "docker run --rm --entrypoint sh arcatic-os-web:staging -c \"grep -rqF '$want' /app/apps/web/.next/static\"" || { echo "Refusing to start: the web image does not contain $want — rebuild after changing NEXT_PUBLIC_* values."; exit 1; }
    done
    echo "== start"
    remote "cd $DIR && WEB_HOST=$WEB_HOST API_HOST=$API_HOST $(dc) up -d"
    echo "deployed commit $commit"; "$0" status ;;
  *) sed -n 2,12p "$0"; exit 1 ;;
esac
