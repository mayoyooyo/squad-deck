# Squad Deck (`squad-deck`)

Unified Steam Family library explorer, Remote Play Together finder, squad picker/voting room, and self-hosted dedicated game server control plane (`Pick · Vote · Host`).

## Recommended Home Server Specs

### Base Overhead (`squad-deck` + OS)

| Component | Minimum | Recommended | Notes |
|---|---|---|---|
| **CPU** | 1 vCPU | 2 vCPU | Next.js 15 + Bun + SQLite WAL runs lightly |
| **RAM** | 512 MB | 1 GB | Web app typically uses ~150–300 MB idle |
| **Storage** | 2 GB SSD | 5 GB NVMe SSD | SQLite DB + container image |
| **OS / Docker Reserve** | 1.5 GB RAM | 2 GB RAM | Debian + Docker Engine + Tailscale + `game-dock` |

### Full Home Server Sizing Tiers (Web App + Game Servers)

| Tier | CPU | RAM | Storage | Good For |
|---|---|---|---|---|
| **Starter (1 light/medium server)** | 4 cores / 8 threads | **16 GB** | 256 GB NVMe SSD | `squad-deck` + 1 game server at a time (e.g. Minecraft, PZ, Valheim, Terraria, Factorio) |
| **Recommended (Sweet Spot)** | 6–8 cores (e.g. Ryzen 5/7 mini PC or i5-12th+) | **32 GB** | 512 GB–1 TB NVMe SSD | `squad-deck` + 1 heavy server (Palworld / Satisfactory) or 2–3 concurrent servers + world backups |
| **Heavy Multi-Server** | 8+ cores / 16 threads | **64 GB** | 1–2 TB NVMe SSD | Multiple modded servers awake together (Modded MC + PZ + Palworld + BlueMap) |

> **Network tip (Thailand / CGNAT):** Prefer **Gigabit Ethernet** (avoid Wi-Fi for dedicated servers). Use **Tailscale** for direct squad access with no port forwarding, or **playit.gg** for friends without Tailscale. Cloudflare Tunnel does **not** forward raw UDP game traffic.

### Per-Game Server Requirements (from `SERVER_CATALOG`)

| Game | Min RAM | Recommended RAM | Default vCPU | Default Port |
|---|---|---|---|---|
| Minecraft (Java) | 2 GB | 4 GB | 2 | `25565/tcp` (+ BlueMap `8100/tcp`) |
| Terraria | 1 GB | 2 GB | 1 | `7777/tcp` |
| Valheim | 2 GB | 4 GB | 2 | `2456/udp` |
| Palworld | 6 GB | 8 GB | 4 | `8211/udp` |
| Factorio | 1 GB | 2 GB | 2 | `34197/udp` |
| Satisfactory | 4 GB | 8 GB | 4 | `7777/tcp+udp` |
| V Rising | 4 GB | 6 GB | 2 | `9876/udp` |
| Core Keeper | 2 GB | 4 GB | 2 | `27015/udp` |
| Don't Starve Together | 1 GB | 2 GB | 2 | `10999/udp` |
| Enshrouded | 4 GB | 6 GB | 4 | `15636/udp` |
| 7 Days to Die | 4 GB | 8 GB | 4 | `26900/tcp+udp` |
| ARK: Survival Evolved | 6 GB | 8 GB | 4 | `7777/udp` |
| Rust | 6 GB | 10 GB | 4 | `28015/udp` |
| Barotrauma | 2 GB | 4 GB | 2 | `27015/udp` |
| Left 4 Dead 2 | 1 GB | 2 GB | 2 | `27015/tcp+udp` |
| Counter-Strike 2 | 4 GB | 6 GB | 4 | `27015/tcp+udp` |
| Sons of the Forest | 4 GB | 8 GB | 4 | `8766/udp` |

> Leave at least **2–4 GB RAM** free for Debian, Docker, and disk cache—avoid allocating 100% of host RAM to game containers to prevent OOM kills.

---

## Quick Start

### Local Development (Bun)

```bash
bun install
bun run dev
```

### Docker Compose

```bash
docker compose up -d --build
```

Default URL: `http://localhost:3080` (health check: `/api/health`).

### Environment Variables

| Variable | Default | Purpose |
|---|---|---|
| `DATABASE_PATH` | `./data/squad-deck.db` | SQLite database file path (`/app/data/squad-deck.db` in Docker) |
| `SQUAD_DECK_ADMIN_PIN` | — | **Required in production.** Admin PIN gate protecting `/servers` and `/api/servers*` (5 wrong tries → 60s lockout) |
| `SQUAD_DECK_SESSION_SECRET` | — | Optional extra secret for signing admin session cookies |
| `SQUAD_DECK_HOST_RAM_MB` | `16384` | Host RAM total (MB) for the Host RAM Guard |
| `SQUAD_DECK_HOST_RAM_RESERVE_MB` | `2048` | OS/Docker reserve (MB) protected from game container allocation |
| `STEAM_WEB_API_KEY` | — | Optional Steam Web API key for public Squad Mode sync |
| `STEAMSPY_API_ENDPOINT` | — | Optional SteamSpy endpoint for enrichment |
| `GAME_DOCK_AGENT_URL` | — | Authenticated `game-dock` sidecar URL on Debian (omit for Local Preview & Compose Generator mode) |
| `GAME_DOCK_AGENT_TOKEN` | — | Shared Bearer token for `game-dock` |
| `SQUAD_DECK_LAN_IP` | `192.168.1.50` | Default LAN address shown on `/servers` cards |
| `SQUAD_DECK_TAILSCALE_IP` | `100.64.0.10` | Default Tailscale address shown on `/servers` cards |
| `SQUAD_DECK_PUBLIC_ADDR` | — | Optional public/tunnel host shown on `/servers` cards |

## Current Dedicated Server Status (`v0.5.0`)

- **Shipped:**
  - `/servers` PIN-gated control plane (`SQUAD_DECK_ADMIN_PIN`) + separate Friend Wake page (`/status`, `SQUAD_DECK_FRIEND_PIN`) with live 10s-cached container sync.
  - 17 built-in Docker templates (accurate per-game `containerDataPath` + `resolveQueryPort()`) + Custom Docker Template UI + in-app **Modrinth live search** for Minecraft.
  - Live `services/game-dock/` v0.5.0 sidecar with `host.docker.internal` probing, `GAME_DOCK_HOST_DATA_ROOT` bind-mount rewriting, **5-min poll / 15-min Auto-Sleep daemon** (`mc-slp` + `A2S_INFO`), daily auto-backups + **1-click restore**, per-server locking, RCON console (with TCP Source RCON fallback), and optional `--profile tunnel` (`playit.gg`).
  - Auto-fetched **Free Games List (`/free`)** with Claim tracker, CheapShark cross-store deals button on `/discover`, and **Game Night Scheduler (`/picker`)**.
  - Production hardening: App Router boundaries, `<GameHeaderImg>` fallbacks, versioned `/api/games` snapshot cache, security headers, Steam fetch timeouts, and automatic expired vote / rate-limit pruning.

### Deploying Live `game-dock` on Debian

```bash
cp .env.example .env
# Edit SQUAD_DECK_ADMIN_PIN, GAME_DOCK_AGENT_TOKEN, SQUAD_DECK_HOST_RAM_MB, IPs
GAME_DOCK_AGENT_URL=http://game-dock:4090 docker compose --profile host up -d --build
```

## Verification

```bash
bun run check
# equivalent to: bun run typecheck && bun test && bun run build
```
