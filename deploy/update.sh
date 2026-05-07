#!/usr/bin/env bash
# =============================================================================
#  Dhanam FI · Fast redeploy (after first-time deploy.sh has run)
#
#  Does:  git pull → npm ci → prisma migrate → npm run build → pm2 reload
#  Does NOT touch nginx, certs, or any other PM2 app.
# =============================================================================
set -euo pipefail

APP_NAME="${APP_NAME:-dhanam-fi}"
APP_DIR="${APP_DIR:-$HOME/dhanam-fi}"
GIT_BRANCH="${GIT_BRANCH:-main}"

C_RST=$'\e[0m'; C_OK=$'\e[32m'; C_INFO=$'\e[36m'; C_BOLD=$'\e[1m'
log()  { echo "${C_INFO}▸${C_RST} $*"; }
ok()   { echo "${C_OK}✓${C_RST} $*"; }
hdr()  { echo; echo "${C_BOLD}${C_INFO}=== $* ===${C_RST}"; }

cd "$APP_DIR"

hdr "Pull latest"
git fetch --all --prune
git checkout "$GIT_BRANCH"
git pull --ff-only origin "$GIT_BRANCH"
ok "On $(git rev-parse --short HEAD)"

hdr "Install deps"
npm ci --no-audit --no-fund --loglevel=error
ok "node_modules ready"

hdr "Database migrate"
npx prisma generate
npx prisma db push --skip-generate --accept-data-loss
ok "Schema in sync"

hdr "Build"
NODE_ENV=production npm run build
ok "Built"

hdr "Reload PM2 process"
pm2 reload "$APP_NAME" --update-env
pm2 save
ok "Reloaded — pm2 logs $APP_NAME --lines 50"
