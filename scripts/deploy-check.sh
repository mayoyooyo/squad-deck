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

read_env_val() {
  local key="$1"
  local current="${!key:-}"
  if [ -n "$current" ]; then
    printf '%s' "$current"
    return
  fi
  if [ -f .env ]; then
    local line
    line=$(grep -E "^[[:space:]]*${key}=" .env | tail -n 1 || true)
    line="${line#*=}"
    line="${line%\"}"
    line="${line#\"}"
    line="${line%\'}"
    line="${line#\'}"
    printf '%s' "$line"
  fi
}

SECURITY_ERRORS=0
if [ ! -f .env ]; then
  echo "[WARN] .env file not found — copy .env.example to .env before starting!"
else
  echo "[OK] .env file present"

  SESSION_SECRET="$(read_env_val SQUAD_DECK_SESSION_SECRET)"
  if [ "${#SESSION_SECRET}" -lt 32 ]; then
    echo "[FAIL] SQUAD_DECK_SESSION_SECRET must be at least 32 characters (current: ${#SESSION_SECRET})"
    SECURITY_ERRORS=$((SECURITY_ERRORS + 1))
  else
    echo "[OK] SQUAD_DECK_SESSION_SECRET length is ${#SESSION_SECRET}"
  fi

  ADMIN_PIN_VAL="$(read_env_val SQUAD_DECK_ADMIN_PIN)"
  if [ -z "$ADMIN_PIN_VAL" ]; then
    ADMIN_PIN_VAL="$(read_env_val ADMIN_PIN)"
  fi
  if [ -z "$ADMIN_PIN_VAL" ]; then
    echo "[FAIL] SQUAD_DECK_ADMIN_PIN (or ADMIN_PIN) must not be empty"
    SECURITY_ERRORS=$((SECURITY_ERRORS + 1))
  elif [ "$ADMIN_PIN_VAL" = "123456" ]; then
    echo "[FAIL] SQUAD_DECK_ADMIN_PIN (or ADMIN_PIN) must not use the weak default \"123456\""
    SECURITY_ERRORS=$((SECURITY_ERRORS + 1))
  else
    echo "[OK] Admin PIN is configured"
  fi

  DOCK_URL="$(read_env_val GAME_DOCK_AGENT_URL)"
  DOCK_TOKEN="$(read_env_val GAME_DOCK_AGENT_TOKEN)"
  if [ -n "$DOCK_URL" ] && [ -z "$DOCK_TOKEN" ]; then
    echo "[FAIL] GAME_DOCK_AGENT_TOKEN must be set when GAME_DOCK_AGENT_URL is configured"
    SECURITY_ERRORS=$((SECURITY_ERRORS + 1))
  elif [ -n "$DOCK_URL" ]; then
    echo "[OK] GAME_DOCK_AGENT_TOKEN is set for GAME_DOCK_AGENT_URL"
  fi
fi

if [ "$SECURITY_ERRORS" -gt 0 ]; then
  echo "=== Pre-Flight Check FAILED (${SECURITY_ERRORS} security issue(s)) ==="
  exit 1
fi

echo "=== Pre-Flight Check Complete ==="
