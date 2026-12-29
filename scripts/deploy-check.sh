#!/usr/bin/env bash
set -euo pipefail

echo "=== Squad Deck Debian Pre-Flight Check ==="
SRV_ROOT="${SQUAD_DECK_SRV_ROOT:-/srv/squad-deck}"
MIN_DISK_GB=20

check_cmd() {
  if command -v "$1" >/dev/null 2>&1; then
    echo "[OK] $1 found: $(command -v "$1")"
  else
    echo "[FAIL] Missing $1"
    exit 1
  fi
}

check_cmd docker
if docker compose version >/dev/null 2>&1; then
  echo "[OK] Docker Compose: $(docker compose version --short)"
else
  echo "[FAIL] Docker Compose plugin not installed"
  exit 1
fi

if [ -r /proc/meminfo ]; then
  TOTAL_MB=$(awk '/MemTotal/ {print int($2/1024)}' /proc/meminfo)
  AVAIL_MB=$(awk '/MemAvailable/ {print int($2/1024)}' /proc/meminfo)
  echo "[INFO] RAM: ${AVAIL_MB} MB available / ${TOTAL_MB} MB total"
  if [ "$TOTAL_MB" -lt 8192 ]; then
    echo "[WARN] Less than 8 GB RAM — stick to light servers (Terraria, Factorio, DST)"
  fi
fi

mkdir -p "$SRV_ROOT" 2>/dev/null || true
if [ -d "$SRV_ROOT" ]; then
  FREE_GB=$(df -BG "$SRV_ROOT" | awk 'NR==2 {gsub("G",""); print $4}')
  echo "[INFO] Free disk at ${SRV_ROOT}: ${FREE_GB} GB"
  if [ "${FREE_GB:-0}" -lt "$MIN_DISK_GB" ]; then
    echo "[WARN] Less than ${MIN_DISK_GB} GB free disk recommended for game worlds + backups"
  fi
fi

echo "[INFO] Checking common game server ports (25565, 2456, 8211, 7777, 3080)..."
for p in 3080 25565 2456 8211 7777; do
  if ss -tuln 2>/dev/null | grep -q ":${p} "; then
    echo "[INFO] Port ${p} is currently in use"
  fi
done

if [ ! -f .env ]; then
  echo "[WARN] .env file not found — copy .env.example to .env before starting!"
else
  echo "[OK] .env file present"
fi

echo "=== Pre-Flight Check Complete ==="
