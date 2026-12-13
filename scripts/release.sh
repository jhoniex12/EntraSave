#!/usr/bin/env bash
# EntraSave production release. Runs ON the server, fed over SSH from a checkout:
#
#   ssh bbrrelay 'bash -s' < scripts/release.sh               # release origin/main
#   ssh bbrrelay 'FORCE=1 bash -s' < scripts/release.sh       # rebuild even if up to date
#   ssh bbrrelay 'bash -s -- rollback' < scripts/release.sh   # undo the last release
#
# Production layout (see docs/PRODUCTION.md):
#   /var/www/entrasave          git checkout of main
#   client/dist                 served by nginx (deploy/nginx/entrasave.conf)
#   pm2 app "entrasave"         the API on 127.0.0.1:4001
#
# The client is built into client/dist-next and swapped in at the end, so the
# live site never serves a half-written build; the previous build is kept as
# client/dist-prev for rollback.
set -euo pipefail

APP_DIR=/var/www/entrasave
PM2_APP=entrasave
API_HEALTH=http://127.0.0.1:4001/health
SITE=entrasave.com
HISTORY="$APP_DIR/.release-history"   # "<utc time> <from sha> <to sha>" per release

log() { printf '\n==> %s\n' "$*"; }
fail() { printf '\nRELEASE FAILED: %s\n' "$*" >&2; exit 1; }

restart_api() {
  log "Restarting API ($PM2_APP)"
  pm2 restart "$PM2_APP" --update-env >/dev/null
  for _ in $(seq 1 30); do
    if curl -fsS "$API_HEALTH" >/dev/null 2>&1; then echo "API healthy"; return 0; fi
    sleep 1
  done
  pm2 logs "$PM2_APP" --lines 40 --nostream || true
  fail "API did not become healthy at $API_HEALTH"
}

smoke_test() {
  log "Smoke test (local nginx, real certificate)"
  local bad=0
  check() { # path, expected text
    local body code
    body=$(curl -s --max-time 15 --resolve "$SITE:443:127.0.0.1" -w '\n%{http_code}' "https://$SITE$1") || true
    code=${body##*$'\n'}
    if [ "$code" = 200 ] && grep -qF -- "$2" <<<"$body"; then
      printf '  ok    %-16s %s\n' "$1" "$2"
    else
      printf '  FAIL  %-16s HTTP %s, expected "%s"\n' "$1" "$code" "$2"; bad=1
    fi
  }
  check /                 '<title>EntraSave: Free Personal Finance'
  check /privacy          '<title>Privacy Policy | EntraSave</title>'
  check /terms            '<title>Terms of Service | EntraSave</title>'
  check /cookies          '<title>Cookie Policy | EntraSave</title>'
  check /data-deletion    '<title>Delete Your Account and Data'
  check /dashboard        '<meta name="robots" content="noindex" />'
  check /sitemap.xml      '<loc>https://entrasave.com/privacy</loc>'
  check /robots.txt       'Sitemap: https://entrasave.com/sitemap.xml'
  check /api/auth/providers '"ok":true'
  [ "$bad" = 0 ] || fail "smoke test failed (the new build is live; roll back with: bash -s -- rollback)"
}

cd "$APP_DIR"

# ---------------------------------------------------------------- rollback
if [ "${1:-}" = rollback ]; then
  [ -f "$HISTORY" ] || fail "no release history to roll back"
  read -r _ FROM TO < <(tail -n 1 "$HISTORY")
  [ -d client/dist-prev ] || fail "client/dist-prev is missing; nothing to restore"
  log "Rolling back $TO -> $FROM"
  git checkout -q --detach "$FROM"
  rm -rf client/dist-failed
  mv client/dist client/dist-failed
  mv client/dist-prev client/dist
  if ! git diff --quiet "$FROM" "$TO" -- server; then restart_api; fi
  sed -i '$d' "$HISTORY"
  echo "Rolled back to $FROM (detached HEAD; the next release fast-forwards main again)."
  echo "Database migrations are NOT reversed. Failed build kept at client/dist-failed."
  code=$(curl -s -o /dev/null -w '%{http_code}' --resolve "$SITE:443:127.0.0.1" "https://$SITE/")
  echo "Home page now returns HTTP $code"
  exit 0
fi

# ----------------------------------------------------------------- release
log "Fetching origin/main"
git fetch --quiet origin main
FROM=$(git rev-parse --short HEAD)
TO=$(git rev-parse --short origin/main)
if [ "$FROM" = "$TO" ] && [ "${FORCE:-0}" != 1 ]; then
  echo "Server is already at $TO. Nothing to release (set FORCE=1 to rebuild anyway)."
  exit 0
fi
git log --oneline "HEAD..origin/main" || true

# npm on the server rewrites package-lock.json files; any other local edit is unexpected.
DIRTY=$(git status --porcelain --untracked-files=no | grep -v 'package-lock\.json$' || true)
[ -z "$DIRTY" ] || fail "tracked files are modified on the server:
$DIRTY"
git checkout -q -- .

CHANGED=$(git diff --name-only HEAD origin/main)
if git symbolic-ref -q HEAD >/dev/null; then
  git merge --ff-only --quiet origin/main
else
  git checkout -q main && git merge --ff-only --quiet origin/main   # after a rollback
fi
echo "Code now at $(git rev-parse --short HEAD)"

if [ "${FORCE:-0}" = 1 ] || grep -qE '(^|/)package(-lock)?\.json$' <<<"$CHANGED"; then
  log "Installing dependencies"
  npm run install:all --silent
  git checkout -q -- .   # discard npm's lockfile rewrites again
fi

if grep -q '^server/prisma/' <<<"$CHANGED"; then
  log "Applying database migrations"
  (cd server && npx prisma migrate deploy && npx prisma generate)
fi

log "Building client"
cd client
rm -rf dist-next dist-ssr
npx tsc -b
npx vite build --outDir dist-next --emptyOutDir --logLevel warn
npx vite build --ssr src/prerender-entry.tsx --outDir dist-ssr --logLevel warn
node scripts/prerender.mjs dist-next
[ -f dist-next/index.html ] && [ -f dist-next/app.html ] || fail "build output is incomplete"

log "Publishing client build"
rm -rf dist-prev
[ -d dist ] && mv dist dist-prev
mv dist-next dist
cd ..

if [ "${FORCE:-0}" = 1 ] || grep -q '^server/' <<<"$CHANGED"; then
  restart_api
else
  log "No server changes; API left running"
fi

echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) $FROM $(git rev-parse --short HEAD)" >>"$HISTORY"
smoke_test
log "Released $FROM -> $(git rev-parse --short HEAD)"
