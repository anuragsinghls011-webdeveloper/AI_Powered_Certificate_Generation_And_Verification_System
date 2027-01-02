#!/usr/bin/env bash
# Idempotent bootstrap script for Ubuntu 22.04/24.04 LTS on Azure for Students
# (works on BOTH amd64 Standard_B1s/B2ats_v2 AND arm64 Standard_B2pts_v2).
# Also reusable on Oracle Always Free, Hetzner, and Hostinger VPS.

set -euo pipefail

echo "=== CampusCert Pro VPS Bootstrap ==="

# 1. Create a 2 GB swapfile (essential on 1 GiB RAM free VMs to prevent OOM kills)
if ! swapon --show | grep -q '/swapfile'; then
  echo "[1/5] Creating 2 GB swap file..."
  sudo fallocate -l 2G /swapfile || sudo dd if=/dev/zero of=/swapfile bs=1M count=2048
  sudo chmod 600 /swapfile
  sudo mkswap /swapfile
  sudo swapon /swapfile
  grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab >/dev/null
  echo 'vm.swappiness=20' | sudo tee /etc/sysctl.d/99-campuscert-swap.conf >/dev/null
  sudo sysctl -p /etc/sysctl.d/99-campuscert-swap.conf >/dev/null
else
  echo "[1/5] Swap file already active — skipping."
fi

# 2. Update OS and install base tools + automatic security updates
echo "[2/5] Updating packages & enabling unattended security upgrades..."
sudo apt-get update -y
sudo apt-get install -y ca-certificates curl gnupg ufw git unattended-upgrades
sudo dpkg-reconfigure -f noninteractive unattended-upgrades || true

# 3. Install Docker Engine + Compose v2 plugin from official Docker repo
if ! command -v docker >/dev/null 2>&1; then
  echo "[3/5] Installing Docker Engine & Compose plugin..."
  sudo install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
  sudo chmod a+r /etc/apt/keyrings/docker.gpg
  ARCH="$(dpkg --print-architecture)"
  CODENAME="$(. /etc/os-release && echo "$VERSION_CODENAME")"
  echo "deb [arch=${ARCH} signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu ${CODENAME} stable" \
    | sudo tee /etc/apt/sources.list.d/docker.list >/dev/null
  sudo apt-get update -y
  sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
  sudo usermod -aG docker "$USER"
else
  echo "[3/5] Docker already installed — skipping."
fi

# 4. Configure UFW firewall (only SSH + HTTP/HTTPS; port 8001 stays private inside Docker)
echo "[4/5] Configuring UFW firewall..."
sudo ufw allow 22/tcp comment 'SSH'
sudo ufw allow 80/tcp comment 'HTTP (ACME + redirect)'
sudo ufw allow 443/tcp comment 'HTTPS'
sudo ufw allow 443/udp comment 'HTTP/3'
sudo ufw --force enable

# 5. Prepare app directory owned by current user
echo "[5/5] Creating /opt/campuscert..."
sudo mkdir -p /opt/campuscert
sudo chown -R "$USER:$USER" /opt/campuscert

echo ""
echo "=== Bootstrap Complete! ==="
free -h
df -h /
docker --version
docker compose version
echo ""
echo "NEXT: Log out and back in once (so docker group applies), then follow deploy/AZURE_FOR_STUDENTS.md."
