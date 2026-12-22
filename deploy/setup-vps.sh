#!/usr/bin/env bash
# First-time setup script for Cloudonfire Entry VPS (Ubuntu 24.04.3, 1 vCPU, 1 GB RAM, 10 GB SSD)
# Run as root or sudo: sudo bash setup-vps.sh
set -euo pipefail

echo "==> 1. System updates & base security packages"
apt-get update && apt-get upgrade -y
apt-get install -y curl git ufw fail2ban unattended-upgrades nginx certbot python3-certbot-nginx rsync

echo "==> 2. Enable 2 GB swap (critical safety net on 1 GB RAM)"
if [ ! -f /swapfile ]; then
  fallocate -l 2G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
  sysctl vm.swappiness=10
  echo 'vm.swappiness=10' > /etc/sysctl.d/99-swap.conf
fi

echo "==> 3. Configure UFW firewall (SSH, HTTP, HTTPS only — port 4000 stays private)"
ufw allow OpenSSH
ufw allow 'Nginx Full'
ufw --force enable

echo "==> 4. Install Node.js 20 LTS & PM2"
if ! command -v node >/dev/null 2>&1; then
  curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
  apt-get install -y nodejs
fi
npm install -g pm2
pm2 install pm2-logrotate
pm2 set pm2-logrotate:max_size 10M
pm2 set pm2-logrotate:retain 5

echo "==> 5. Create deploy user and app directories"
if ! id -u styliq >/dev/null 2>&1; then
  useradd -m -s /bin/bash styliq
fi
mkdir -p /opt/styliq /var/www/styliq/dist /etc/styliq
chown -R styliq:styliq /opt/styliq /var/www/styliq /etc/styliq
chmod 700 /etc/styliq

echo "==> Setup complete!"
echo "Next: follow deploy/DEPLOY.md to upload dist/, server/, configure /etc/styliq/api.env, Nginx, PM2, and SSL."
