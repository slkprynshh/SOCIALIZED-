# STYLIQ — Cloudonfire Ubuntu 24.04 VPS Deployment Runbook

Target stack:
- **VPS:** Cloudonfire India (`vps-entry`, Ubuntu 24.04.3, 1 vCPU, 1 GB RAM, 10 GB SSD) — runs **Nginx + Express 5 (PM2)**
- **Database & Auth:** **Supabase** (PostgreSQL + Auth, migrations `001`–`005` already executed)
- **Photos:** **Cloudinary** (signed uploads, authentic resizing/EXIF strip, zero beauty filters)
- **Videos (Motion):** **Cloudflare R2** (private bucket, 10 GB free, $0 egress)

> **Never** run `vite build` on the 1 GB RAM VPS — always build locally and upload `dist/`.

## 1. First-Time VPS Hardening
SSH into your VPS as `root` and run:
```bash
bash deploy/setup-vps.sh
```
This configures: `2 GB` swap, `ufw` (`22`, `80`, `443` only), `fail2ban`, `Node 20 LTS`, `Nginx`, `Certbot`, `PM2` (+ log rotation), and the non-root `styliq` user.

## 2. Build Frontend Locally (Off-Box)
On your computer:
```powershell
$env:VITE_API_BASE_URL='/api'; npm run build:vps
```
Upload `dist/` to `/var/www/styliq/dist` and backend files (`server/`, `package.json`, `package-lock.json`, `tsconfig.json`, `src/contracts/`, `src/lib/`, `src/services/mock/mockData.ts`, `deploy/`) to `/opt/styliq/`:
```bash
scp -r dist/* styliq@YOUR_VPS_IP:/var/www/styliq/dist/
scp -r server package.json package-lock.json tsconfig.json deploy styliq@YOUR_VPS_IP:/opt/styliq/
scp -r src/contracts src/lib src/services/mock/mockData.ts styliq@YOUR_VPS_IP:/opt/styliq/src/
```

## 3. Configure Production Secrets on VPS
Create `/etc/styliq/api.env` (`chmod 600`):
```bash
nano /etc/styliq/api.env
chmod 600 /etc/styliq/api.env
```
Fill the values listed in `.env.example` (Supabase `DATABASE_URL` without `?pgbouncer=true`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `JWT_SECRET` 32+ chars, `CLOUDINARY_*`, `R2_*`, `CORS_ALLOWED_ORIGINS=https://YOUR_DOMAIN.com`).

## 4. Install Runtime Dependencies & Start PM2
```bash
cd /opt/styliq
npm ci --omit=dev && npm install --no-save tsx
pm2 start /opt/styliq/deploy/ecosystem.config.cjs
pm2 save
pm2 startup
```

## 5. Enable Nginx & Free Let's Encrypt SSL
```bash
sudo cp /opt/styliq/deploy/nginx-styliq.conf /etc/nginx/sites-available/styliq
sudo sed -i 's/YOUR_DOMAIN.com/your-actual-domain.com/g' /etc/nginx/sites-available/styliq
sudo ln -sf /etc/nginx/sites-available/styliq /etc/nginx/sites-enabled/styliq
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d your-actual-domain.com -d www.your-actual-domain.com
```

## 6. Verify Live
- `curl https://your-actual-domain.com/api/v1/health` → `{"status":"ok",...}`
- `curl https://your-actual-domain.com/api/v1/ready` → confirms honest DB + Cloudinary + R2 status
- Open `https://your-actual-domain.com` → mock backend banner is gone.
- Test with 2 accounts, restart `pm2 restart styliq-api`, confirm persistence and cross-user isolation.
