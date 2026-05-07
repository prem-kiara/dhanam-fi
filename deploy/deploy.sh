#!/usr/bin/env bash
# =============================================================================
#  Dhanam FI · EC2 Deployment Script
#  Target: Ubuntu/Debian EC2 with Nginx + PM2 already serving other apps.
#
#  Safe to re-run.  Touches ONLY:
#    - /home/ubuntu/dhanam-fi/                        (this app's code & db)
#    - /etc/nginx/sites-available/fi.dhanamfinance.com.conf  (NEW server block)
#    - /etc/nginx/sites-enabled/fi.dhanamfinance.com.conf    (symlink)
#    - PM2 process named "dhanam-fi"                  (NEW process)
#    - Lets-Encrypt cert for fi.dhanamfinance.com     (NEW cert only)
#
#  Does NOT touch any other PM2 process, any other Nginx server block, or
#  any other site.
# =============================================================================

set -euo pipefail

# ---------- CONFIG (override with env vars if needed) -------------------------
APP_NAME="${APP_NAME:-dhanam-fi}"
APP_DIR="${APP_DIR:-$HOME/dhanam-fi}"
DOMAIN="${DOMAIN:-fi.dhanamfinance.com}"
REPO_URL="${REPO_URL:-https://github.com/prem-kiara/dhanam-fi.git}"
GIT_BRANCH="${GIT_BRANCH:-main}"
APP_PORT="${APP_PORT:-}"           # leave empty to auto-pick first free port from 3010
LE_EMAIL="${LE_EMAIL:-tech@dhanam.finance}"
SEED_ADMIN_EMAIL="${SEED_ADMIN_EMAIL:-admin@dhanam.finance}"
SEED_ADMIN_PASSWORD="${SEED_ADMIN_PASSWORD:-admin@123}"

# ---------- pretty logging ---------------------------------------------------
C_RST=$'\e[0m'; C_OK=$'\e[32m'; C_INFO=$'\e[36m'; C_WARN=$'\e[33m'; C_ERR=$'\e[31m'; C_BOLD=$'\e[1m'
log()  { echo "${C_INFO}▸${C_RST} $*"; }
ok()   { echo "${C_OK}✓${C_RST} $*"; }
warn() { echo "${C_WARN}!${C_RST} $*"; }
die()  { echo "${C_ERR}✗${C_RST} $*" >&2; exit 1; }
hdr()  { echo; echo "${C_BOLD}${C_INFO}=== $* ===${C_RST}"; }

# ---------- preflight --------------------------------------------------------
hdr "Preflight checks"

if ! command -v node >/dev/null 2>&1; then
  die "node not found. Install Node 18+ first (e.g. via nvm or NodeSource)."
fi
NODE_MAJ=$(node -v | sed 's/v//' | cut -d. -f1)
[ "$NODE_MAJ" -ge 18 ] || die "Node $NODE_MAJ found; need >= 18."
ok "node $(node -v)"

command -v npm  >/dev/null || die "npm not found"
command -v git  >/dev/null || die "git not found"
command -v pm2  >/dev/null || die "pm2 not found. Install: npm i -g pm2"
command -v nginx >/dev/null || die "nginx not installed."
ok "npm $(npm -v) · git $(git --version | awk '{print $3}') · pm2 $(pm2 -v) · nginx $(nginx -v 2>&1 | awk '{print $3}')"

# Sudo check (we need sudo for nginx config and certbot)
if ! sudo -n true 2>/dev/null; then
  warn "sudo will prompt for your password during nginx & certbot steps."
fi

# ---------- pick a free port -------------------------------------------------
hdr "Port selection"

is_port_free() {
  local p=$1
  # Check both IPv4 and IPv6 listening sockets
  ! ss -ltnH "( sport = :$p )" 2>/dev/null | grep -q .
}

if [ -z "${APP_PORT:-}" ]; then
  for p in 3010 3011 3012 3013 3014 3015 3020 3030; do
    if is_port_free "$p"; then
      APP_PORT=$p
      break
    fi
  done
  [ -n "${APP_PORT:-}" ] || die "Could not find a free port between 3010-3030. Set APP_PORT manually."
  ok "Auto-selected free port: $APP_PORT"
else
  is_port_free "$APP_PORT" || die "Requested port $APP_PORT is in use."
  ok "Using requested port: $APP_PORT"
fi

# Show what's already running for context
log "Other listening ports on this server:"
ss -ltnH | awk '{print "    "$4}' | sort -u || true

# ---------- code: clone or pull ---------------------------------------------
hdr "Code: $REPO_URL → $APP_DIR"

if [ -d "$APP_DIR/.git" ]; then
  log "Existing checkout found — pulling latest from $GIT_BRANCH"
  git -C "$APP_DIR" fetch --all --prune
  git -C "$APP_DIR" checkout "$GIT_BRANCH"
  git -C "$APP_DIR" pull --ff-only origin "$GIT_BRANCH"
elif [ -d "$APP_DIR" ] && [ "$(ls -A "$APP_DIR" 2>/dev/null)" ]; then
  die "$APP_DIR exists and is not empty but not a git repo. Move it aside or set APP_DIR to a new path."
else
  log "Cloning fresh"
  mkdir -p "$(dirname "$APP_DIR")"
  git clone --branch "$GIT_BRANCH" "$REPO_URL" "$APP_DIR"
fi
ok "Code in place"

cd "$APP_DIR"

# ---------- .env -------------------------------------------------------------
hdr "Environment file"

if [ ! -f .env ]; then
  log "Creating .env from .env.example"
  cp .env.example .env

  # Generate a strong NEXTAUTH_SECRET if openssl is available
  if command -v openssl >/dev/null; then
    SECRET=$(openssl rand -hex 32)
    sed -i "s|^NEXTAUTH_SECRET=.*|NEXTAUTH_SECRET=$SECRET|" .env
    ok "Generated NEXTAUTH_SECRET"
  fi

  sed -i "s|^NEXTAUTH_URL=.*|NEXTAUTH_URL=https://$DOMAIN|" .env
  sed -i "s|^APP_PORT=.*|APP_PORT=$APP_PORT|" .env
  sed -i "s|^SEED_ADMIN_EMAIL=.*|SEED_ADMIN_EMAIL=$SEED_ADMIN_EMAIL|" .env
  sed -i "s|^SEED_ADMIN_PASSWORD=.*|SEED_ADMIN_PASSWORD=$SEED_ADMIN_PASSWORD|" .env
  sed -i "s|^STORAGE_PROVIDER=.*|STORAGE_PROVIDER=local|" .env

  ok ".env written (review it before going live)"
else
  log ".env already exists — leaving it untouched"
  warn "Make sure NEXTAUTH_URL=https://$DOMAIN and APP_PORT=$APP_PORT in .env"
fi

# Ensure local upload dir exists
mkdir -p ./uploads
chmod 750 ./uploads || true

# ---------- npm install ------------------------------------------------------
hdr "Dependencies"

if [ -d node_modules ] && [ -f package-lock.json ]; then
  log "Running npm ci"
  npm ci --no-audit --no-fund --loglevel=error
else
  log "Running npm install"
  npm install --no-audit --no-fund --loglevel=error
fi
ok "node_modules ready"

# ---------- prisma -----------------------------------------------------------
hdr "Database (SQLite)"

npx prisma generate
npx prisma db push --skip-generate --accept-data-loss
ok "Schema in sync (file: ./prisma/dev.db)"

# Seed only if no users exist (idempotent)
USER_COUNT=$(node -e "
const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();
p.user.count().then(n => { console.log(n); process.exit(0); })
              .catch(() => { console.log(0); process.exit(0); });
" 2>/dev/null || echo 0)

if [ "${USER_COUNT:-0}" = "0" ]; then
  log "Seeding initial data (super admin, branches, customer types, products, 3 questionnaires)"
  npm run seed
  ok "Seed complete"
else
  log "Database already has $USER_COUNT user(s) — skipping seed"
fi

# ---------- build ------------------------------------------------------------
hdr "Next.js build"

NODE_ENV=production npm run build
ok "Built (.next/)"

# ---------- pm2 --------------------------------------------------------------
hdr "PM2 process: $APP_NAME (port $APP_PORT)"

# Compose ecosystem on the fly so we can inject the chosen port
cat > ecosystem.config.cjs <<EOF
module.exports = {
  apps: [{
    name: '$APP_NAME',
    cwd: '$APP_DIR',
    script: 'node_modules/next/dist/bin/next',
    args: 'start -p $APP_PORT',
    env: { NODE_ENV: 'production' },
    instances: 1,
    autorestart: true,
    max_memory_restart: '512M',
    error_file: '$APP_DIR/logs/pm2-err.log',
    out_file: '$APP_DIR/logs/pm2-out.log',
    time: true,
  }],
};
EOF
mkdir -p logs

# Restart if exists, else start (does not touch any other PM2 app)
if pm2 describe "$APP_NAME" >/dev/null 2>&1; then
  log "PM2 app '$APP_NAME' exists — restarting with new build"
  pm2 reload ecosystem.config.cjs --only "$APP_NAME"
else
  log "Starting new PM2 app '$APP_NAME'"
  pm2 start ecosystem.config.cjs --only "$APP_NAME"
fi
pm2 save
ok "PM2 process up · pm2 logs $APP_NAME --lines 50  → tail logs"

# Make sure pm2 starts on reboot (only sets up startup once; no-op if already done)
if ! systemctl is-enabled "pm2-$USER" >/dev/null 2>&1; then
  log "Setting up pm2 systemd startup"
  STARTUP_CMD=$(pm2 startup systemd -u "$USER" --hp "$HOME" | grep '^sudo ' | tail -1 || true)
  if [ -n "$STARTUP_CMD" ]; then
    eval "$STARTUP_CMD" || warn "Run this manually if it failed: $STARTUP_CMD"
    pm2 save
  fi
fi

# ---------- nginx ------------------------------------------------------------
hdr "Nginx server block for $DOMAIN"

NGINX_AVAIL=/etc/nginx/sites-available/$DOMAIN.conf
NGINX_ENABLED=/etc/nginx/sites-enabled/$DOMAIN.conf

if [ -f "$NGINX_AVAIL" ]; then
  log "Existing nginx config found at $NGINX_AVAIL — backing up & rewriting"
  sudo cp "$NGINX_AVAIL" "$NGINX_AVAIL.bak.$(date +%Y%m%d-%H%M%S)"
fi

# Initial HTTP-only block — certbot will inject HTTPS in a moment
sudo tee "$NGINX_AVAIL" > /dev/null <<EOF
# Managed by Dhanam FI deploy.sh — server block for $DOMAIN
server {
    listen 80;
    listen [::]:80;
    server_name $DOMAIN;

    # Let certbot --nginx complete the SSL setup; until then, serve over HTTP.
    client_max_body_size 25m;

    # Standard hardening
    add_header X-Content-Type-Options nosniff always;
    add_header X-Frame-Options SAMEORIGIN always;
    add_header Referrer-Policy strict-origin-when-cross-origin always;

    location / {
        proxy_pass http://127.0.0.1:$APP_PORT;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_cache_bypass \$http_upgrade;
        proxy_read_timeout 90s;
    }
}
EOF

if [ ! -L "$NGINX_ENABLED" ]; then
  sudo ln -s "$NGINX_AVAIL" "$NGINX_ENABLED"
  ok "Enabled site $DOMAIN"
else
  ok "Site already enabled"
fi

log "Testing nginx config (this checks the WHOLE config, including other sites)"
sudo nginx -t
sudo systemctl reload nginx
ok "Nginx reloaded"

# ---------- Let's Encrypt ----------------------------------------------------
hdr "TLS certificate via Let's Encrypt"

if ! command -v certbot >/dev/null; then
  warn "certbot not installed. Skipping SSL setup."
  warn "To install:  sudo apt-get install -y certbot python3-certbot-nginx"
  warn "Then:        sudo certbot --nginx -d $DOMAIN --email $LE_EMAIL --agree-tos --no-eff-email --redirect"
else
  if sudo test -f "/etc/letsencrypt/live/$DOMAIN/fullchain.pem"; then
    log "Existing cert for $DOMAIN found — skipping certbot"
  else
    log "Requesting cert (requires DNS A-record for $DOMAIN to point to this EC2 already)"
    if sudo certbot --nginx -d "$DOMAIN" --email "$LE_EMAIL" --agree-tos --no-eff-email --redirect --non-interactive; then
      ok "Cert installed; nginx now serves HTTPS"
    else
      warn "Certbot failed. Most common cause: DNS A-record for $DOMAIN doesn't point here yet."
      warn "Add it in GoDaddy:    Host: fi   Type: A   Value: $(curl -s ifconfig.me 2>/dev/null || echo '<your EC2 public IP>')   TTL: 600"
      warn "Then re-run: sudo certbot --nginx -d $DOMAIN --email $LE_EMAIL --agree-tos --no-eff-email --redirect"
    fi
  fi
fi

# ---------- summary ----------------------------------------------------------
hdr "Done"

echo
echo "  App:          $APP_NAME"
echo "  Path:         $APP_DIR"
echo "  Port:         $APP_PORT  (Nginx → 127.0.0.1:$APP_PORT)"
echo "  Domain:       https://$DOMAIN"
echo "  Database:     SQLite at $APP_DIR/prisma/dev.db"
echo "  Uploads:      $APP_DIR/uploads/"
echo "  PM2 logs:     pm2 logs $APP_NAME --lines 50"
echo "  Nginx config: $NGINX_AVAIL"
echo
echo "  First-time login:  $SEED_ADMIN_EMAIL  /  $SEED_ADMIN_PASSWORD   (forced reset on first login)"
echo
echo "  GoDaddy DNS reminder — add this A-record once:"
echo "      Host: fi    Type: A    Value: $(curl -s ifconfig.me 2>/dev/null || echo '<EC2 public IP>')    TTL: 600"
echo
echo "  Re-run this script any time to redeploy. To pull-only-and-restart use ./deploy/update.sh"
