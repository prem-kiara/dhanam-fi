# Dhanam FI · Field Inspection & LAP Credit Analysis Platform

Modular NBFC Field Inspection (FI) and LAP Credit Analysis platform for **Dhanam Investment and Finance Private Limited**.

Built with Next.js 14 (App Router) + TypeScript + Prisma + SQLite (dev) / PostgreSQL (prod).

## Modules

1. Auth & Security · 2. User & Role Management · 3. Branch Management · 4. Loan Product Management ·
5. Customer Type Management · 6. Dynamic Questionnaire Builder · 7. Case Management ·
8. FI Assignment · 9. Mobile Field Officer Workflow (PWA) · 10. Photo & GPS Capture ·
11. FI Risk Scoring · 12. Credit Analysis (FOIR + Property) · 13. AI Credit Report (6-page) ·
14. Approval Workflow · 15. Dashboards & MIS · 16. Audit Logs · 17. Notifications · 18. Settings

## Local development

```bash
cp .env.example .env
# Edit .env: set NEXTAUTH_SECRET to a long random string

npm install
npx prisma generate
npx prisma db push          # creates SQLite db at prisma/dev.db
npm run seed                # seeds super admin + branches + sample questionnaire
npm run dev                 # http://localhost:3010
```

Default Super Admin credentials (force-change on first login):

```
admin@dhanam.finance / admin@123
```

## Production deployment on AWS EC2 (alongside existing apps)

The EC2 already has **Nginx** and **Node.js + PM2** running other apps. This guide adds Dhanam FI on subdomain `fi.dhanamfinance.com` without disturbing them.

### 1. Install missing prerequisites

```bash
# Postgres (recommended for prod — replace SQLite)
sudo apt-get update
sudo apt-get install -y postgresql postgresql-contrib certbot python3-certbot-nginx
sudo -u postgres psql -c "CREATE USER dhanam WITH PASSWORD 'CHANGE_ME';"
sudo -u postgres psql -c "CREATE DATABASE dhanam_fi OWNER dhanam;"
```

### 2. Pull & build

```bash
cd /opt/apps/                                        # or wherever you keep apps
git clone <repo-url> dhanam-fi
cd dhanam-fi
cp .env.example .env
# Edit .env:
#   DATABASE_URL=postgresql://dhanam:CHANGE_ME@localhost:5432/dhanam_fi
#   NEXTAUTH_URL=https://fi.dhanamfinance.com
#   NEXTAUTH_SECRET=<openssl rand -hex 32>
#   APP_PORT=3010                                    # pick a port not used by other apps
#
# Switch the Prisma datasource provider to postgresql in prisma/schema.prisma:
#   provider = "postgresql"
npm ci
npx prisma generate
npx prisma db push
npm run seed
npm run build
```

### 3. PM2 (add as a new app, do not touch others)

`ecosystem.config.js`:

```js
module.exports = {
  apps: [{
    name: 'dhanam-fi',
    cwd: '/opt/apps/dhanam-fi',
    script: 'node_modules/next/dist/bin/next',
    args: 'start -p 3010',
    env: { NODE_ENV: 'production' },
    instances: 1, autorestart: true, max_memory_restart: '512M',
  }],
};
```

```bash
pm2 start ecosystem.config.js
pm2 save
```

### 4. Nginx (add a new server block, do not edit existing ones)

Drop this in `/etc/nginx/sites-available/fi.dhanamfinance.com` and `ln -s` into `sites-enabled/`:

```nginx
server {
  listen 80;
  server_name fi.dhanamfinance.com;
  return 301 https://$host$request_uri;
}

server {
  listen 443 ssl http2;
  server_name fi.dhanamfinance.com;

  # SSL — managed by certbot
  ssl_certificate     /etc/letsencrypt/live/fi.dhanamfinance.com/fullchain.pem;
  ssl_certificate_key /etc/letsencrypt/live/fi.dhanamfinance.com/privkey.pem;

  client_max_body_size 25m;

  location / {
    proxy_pass http://127.0.0.1:3010;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection 'upgrade';
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_cache_bypass $http_upgrade;
  }
}
```

Then:

```bash
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d fi.dhanamfinance.com
```

### 5. GoDaddy DNS

In GoDaddy DNS for `dhanamfinance.com`, add an **A record**:

```
Host: fi
Type: A
Points to: <your EC2 public IP>
TTL: 600
```

Wait a minute, then `https://fi.dhanamfinance.com/` should serve the login screen.

## SharePoint (OneDrive) document storage

Documents (FI photos, KYC, bank statements, property docs) are written under:

```
Dhanam Legal Repository / Documents / Credit / {Customer Name - BRANCHCODE}/
```

To enable this, set in `.env`:

```
STORAGE_PROVIDER=sharepoint
GRAPH_TENANT_ID=<your tenant id>
GRAPH_CLIENT_ID=<app registration client id>
GRAPH_CLIENT_SECRET=<app secret>
```

Until those are set, files are written to `./uploads/{Customer Name - BRANCHCODE}/` on disk. The SharePoint upload code lives at `src/lib/storage/index.ts` — implement `saveToSharepoint()` using `@microsoft/microsoft-graph-client`.

## AI Credit Report

The 6-page LAP credit report is generated **manually** today: open a case, click *Generate Report*, copy the AI Input Pack into Claude.ai or Cowork, paste back the response, parse, finalise, print/PDF.

Provider abstraction is in place — when you're ready to pay for an API, slot in an `AnthropicProvider` and switch the report module to call it directly.

## Security model

- Passwords hashed with bcrypt; stored in DB only as a hash.
- Admin can **Reset & Reveal**: rotate to a fresh random password, shown ONCE. This is audit-logged.
- Admin can **Disable / Enable** any user.
- Admin **cannot** view user-chosen passwords (this is by design — RBI-compliant).
- All actions land in immutable `AuditLog`.

## Migrating SQLite → PostgreSQL

When you're ready for prod scale:

1. Edit `prisma/schema.prisma`:
   ```
   datasource db {
     provider = "postgresql"
     url      = env("DATABASE_URL")
   }
   ```
2. Set `DATABASE_URL` to your PG connection string.
3. `npx prisma db push` (for fresh) or `npx prisma migrate deploy` (with migrations).

Schema is portable — only the JSON-as-string columns will change behaviour slightly. Consider switching them to native `Json` once on Postgres.
