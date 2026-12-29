<div align="center">

<img src="./docs/assets/banner.svg" alt="Squad Deck — Pick · Vote · Host" width="100%" />

<br />

<img src="./docs/assets/logo.svg" alt="Squad Deck Logo" width="76" />

# Squad Deck

**Unified Steam Family library explorer, Remote Play Together finder, spin-wheel voting rooms, and self-hosted dedicated game server control plane.**

[![Version](https://img.shields.io/badge/version-v0.9.0%20RC-6366f1?style=flat-square)](./CHANGELOG.md)
[![Next.js](https://img.shields.io/badge/Next.js-15-000000?style=flat-square&logo=nextdotjs)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-087ea4?style=flat-square&logo=react&logoColor=white)](https://react.dev/)
[![Bun](https://img.shields.io/badge/Bun-1.4-fbf0df?style=flat-square&logo=bun&logoColor=14151a)](https://bun.sh/)
[![SQLite](https://img.shields.io/badge/SQLite-WAL%20%2B%20Drizzle-003b57?style=flat-square&logo=sqlite)](https://orm.drizzle.team/)
[![Docker](https://img.shields.io/badge/Docker-game--dock%20sidecar-2496ed?style=flat-square&logo=docker&logoColor=white)](./services/game-dock)
[![Playwright](https://img.shields.io/badge/E2E-Playwright-2ead33?style=flat-square&logo=playwright&logoColor=white)](./e2e)
[![Tests](https://img.shields.io/badge/tests-45%20unit%20%2B%204%20E2E-10b981?style=flat-square)](#verification)

[**Features**](#-features) · [**Tech Stack**](#-tech-stack) · [**Architecture**](#-architecture) · [**Server Specs**](#-recommended-home-server-specs) · [**Quick Start**](#-quick-start) · [**Thai Guides**](#-documentation)

</div>

---

## ✨ Features

| Area | Route | Highlights |
|---|---|---|
| **Library Explorer** | `/` | Unifies owned + **Steam Family** games, **Remote Play Together** smart filter (`1 copy → N players`), weighted **SteamSpy Tag Finder** (`AND`/`OR` include & exclude), **Self-Hostable** filter, versioned snapshot cache, **Auto-Enrich All** queue runner |
| **Game Detail** | `/games/[appid]` | One-click `steam://run/<appid>`, persistent server/mod notes (survive Steam resyncs), CheapShark **Check Deal**, per-game **Play History**, direct **Host on Home Server** CTA |
| **Unowned Discovery** | `/discover` | Taste-matched unowned Steam games in **THB** with live discounts, **1-Copy Co-op Advisor**, **Squad Wishlist**, and per-card CheapShark cross-store price lookup |
| **Free Games Radar** | `/free` | Auto-fetched 100%-off giveaways from **Epic Games Store (`TH`)** and **CheapShark** (6h SQLite cache), `Owned on Steam` badge, and per-nickname **I Claimed This** tracker |
| **Tonight's Picker & Vote Room** | `/picker` · `/vote/[code]` | **GSAP Roulette Wheel**, repeat cooldown from play history, and no-login shareable voting rooms (`Up` / `Meh` / `Veto`) with live leader & inline validation |
| **Friend Status & Wake** | `/status` | Separate **Friend Wake PIN** (`SQUAD_DECK_FRIEND_PIN`) — friends can copy IP/join guide, grab mod packs, see **`Booting...`** (5s poll), and click **Join via Steam** (`steam://connect`) without ever seeing passwords or Compose YAML |
| **Home Server Deck** | `/servers` | **Admin PIN** (`SQUAD_DECK_ADMIN_PIN`) gated control plane with **17 built-in Docker templates**, Custom Docker Template UI, **Modrinth live search**, **Mod Presets**, **Steam Workshop Collection ID extractor**, live `docker stats`, 1-click **Pull & Update Image**, **Console SSE stream**, backup create/download/delete/restore, **Clone & Export/Import JSON**, **Backup DB** (`VACUUM INTO`), and **Audit Log CSV export** |
| **Sync & Settings** | `/settings` | Memory-only Steam Family `webapi_token` sync, public `SteamID64` squad merge, JSON/CSV import, 13-game demo library, and SQLite-backed **Home Server Defaults** |

> Built with **TH / EN** language toggle, **Dark / Light** anti-FOUC theming, PWA manifest + icon, and App Router `loading` / `error` / `not-found` boundaries.

---

## 🛠 Tech Stack

| Layer | Technology | Role in Squad Deck |
|---|---|---|
| **Runtime & Package Manager** | **Bun** (`1.4`) | Fast JS/TS runtime, package manager, built-in `bun:sqlite` driver, and `bun test` runner |
| **Web Framework** | **Next.js 15** (App Router) + **React 19** + **TypeScript 5.7** (`strict`) | Full-stack SSR/CSR UI, typed Route Handlers (`/api/*`), automatic bundling & PWA `manifest.ts` |
| **Styling & Design System** | **Tailwind CSS v4** + `clsx` + `tailwind-merge` + `lucide-react` | Bento dark/light glass UI, semantic CSS tokens, responsive layout, reduced-motion-safe CSS animations |
| **Typography** | `next/font/google` (**Space Grotesk**, **Plus Jakarta Sans**, **JetBrains Mono**) | Display headings, clean body copy, and crisp tabular monospace for ports/IPs/stats |
| **Motion & Hero Visuals** | **Three.js** + **GSAP** | Single-pass viewport-aware WebGL backdrop on `/` (`HeroThreeCanvas`) and physics-tuned roulette (`SpinWheel`) |
| **Database & ORM** | **SQLite** (WAL mode) + **Drizzle ORM** | Zero-ops embedded storage, tuned PRAGMAs, versioned `schema_migrations` with automatic pre-migration `VACUUM INTO` backups |
| **Validation & Security** | **Zod** + Node `crypto` (HMAC-SHA256, `timingSafeEqual`) | Strict schema validation, Admin/Friend PIN session cookies, brute-force rate limiting, CSRF `Origin` checks, CSP + security headers, SSRF allowlist |
| **Server Control Sidecar** | **Bun** standalone HTTP daemon (`services/game-dock/server.ts`) | Isolated Docker socket owner over `squad-internal` network, **Minecraft SLP (TCP)** + **Valve `A2S_INFO` (UDP)** probes, **Source RCON** TCP fallback, `docker stats`, SSE log streaming, auto-sleep & auto-backups |
| **Networking & Backups (Optional)** | **Tailscale** · **playit.gg** · **Caddy** · **rclone** | Zero-port-forward squad LAN, CGNAT public game tunnel (`--profile tunnel`), auto-HTTPS web proxy, off-box backup sync (`--profile backup`) |
| **External Data Providers** | **Steam** (`IFamilyGroupsService`, Store API, Workshop) · **SteamSpy** · **Epic Store** · **CheapShark** · **Modrinth** | Family library sync, Remote Play detection, weighted tags, THB pricing, weekly freebies, cross-store deals, and live Minecraft mod search |
| **Testing & QA** | **Bun Test** + **Playwright** (`@playwright/test` + Chromium) | 45 unit/integration/benchmark tests (including live `game-dock` HTTP contract & 1,000-game query test) + 4 real-browser E2E flows |

---

## 🏗 Architecture

**Strict Docker Socket Isolation:** The friend-facing web app (`squad-deck`) **never** mounts `/var/run/docker.sock`. All container operations go through the Bearer-authenticated `game-dock` sidecar over an internal Docker network.

```mermaid
flowchart LR
  Friends["Friends / Admin Browser"] -->|"HTTPS / LAN :3080"| Web["squad-deck<br/>(Next.js 15 + Bun)"]
  Web --> DB[("SQLite WAL<br/>data/squad-deck.db")]
  Web -->|"Bearer Token<br/>squad-internal"| Dock["game-dock v0.9.0<br/>(:4090 Sidecar)"]
  Dock --> Sock["/var/run/docker.sock"]
  Sock --> Games["Game Containers<br/>(17 Templates + Custom)"]
  Dock -.->|"SLP / A2S Probe<br/>host.docker.internal"| Games
  Friends -.->|"Tailscale / playit.gg<br/>(UDP / TCP)"| Games
  Rclone["rclone (--profile backup)"] -.->|"Off-Box Sync"| DB
```

---

## 🖥 Recommended Home Server Specs

### Base Overhead (`squad-deck` + OS)

| Component | Minimum | Recommended | Notes |
|---|---|---|---|
| **CPU** | 1 vCPU | 2 vCPU | Next.js 15 + Bun + SQLite WAL runs lightly |
| **RAM** | 512 MB | 1 GB | Web app typically uses ~150–300 MB idle |
| **Storage** | 2 GB SSD | 5 GB NVMe SSD | SQLite DB + container image |
| **OS / Docker Reserve** | 1.5 GB RAM | 2 GB RAM | Debian + Docker Engine + Tailscale + `game-dock` |

### Full Sizing Tiers (Web App + Game Servers)

| Tier | CPU | RAM | Storage | Good For |
|---|---|---|---|---|
| **Starter** | 4c / 8t | **16 GB** | 256 GB NVMe | `squad-deck` + 1 light/medium server (Minecraft, Terraria, Factorio, Valheim) |
| **Recommended** | 6–8 cores | **32 GB** | 512 GB–1 TB NVMe | `squad-deck` + Palworld/Satisfactory or 2–3 concurrent servers + backups |
| **Heavy Multi-Server** | 8+ cores | **64 GB** | 1–2 TB NVMe | Multiple modded servers awake together (Modded MC + Palworld + BlueMap) |

> **Network tip (CGNAT):** Prefer **Gigabit Ethernet**. Use **Tailscale** for direct squad access (lowest ping, free), or **playit.gg** (`--profile tunnel`) for friends without Tailscale. Cloudflare Tunnel does **not** forward raw UDP game traffic.

### Built-in Dedicated Server Catalog (17 Templates)

| Game | Min / Rec RAM | vCPU | Default Port | Container Data Path |
|---|---|---|---|---|
| Minecraft (Java — Paper/Fabric/Forge/NeoForge) | 2 / 4 GB | 2 | `25565/tcp` (+ BlueMap `8100/tcp`) | `/data` |
| Terraria (Vanilla / tModLoader) | 1 / 2 GB | 1 | `7777/tcp` | `/world` |
| Valheim (Public / BepInEx / PTB) | 2 / 4 GB | 2 | `2456/udp` | `/config` |
| Palworld | 6 / 8 GB | 4 | `8211/udp` | `/palworld` |
| Factorio | 1 / 2 GB | 2 | `34197/udp` | `/factorio` |
| Satisfactory | 4 / 8 GB | 4 | `7777/tcp+udp` | `/config` |
| V Rising | 4 / 6 GB | 2 | `9876/udp` | `/mnt/vrising/persistentdata` |
| Core Keeper | 2 / 4 GB | 2 | `27015/udp` | `/home/steam/core-keeper-data` |
| Don't Starve Together | 1 / 2 GB | 2 | `10999/udp` | `/data` |
| Enshrouded | 4 / 6 GB | 4 | `15636/udp` | `/home/steam/enshrouded` |
| 7 Days to Die | 4 / 8 GB | 4 | `26900/tcp+udp` | `/home/sdtdserver/.local/share/7DaysToDie` |
| ARK: Survival Evolved | 6 / 8 GB | 4 | `7777/udp` | `/app/ark` |
| Rust | 6 / 10 GB | 4 | `28015/udp` | `/steamcmd/rust` |
| Barotrauma | 2 / 4 GB | 2 | `27015/udp` | `/home/steam/barotrauma` |
| Left 4 Dead 2 | 1 / 2 GB | 2 | `27015/tcp+udp` | `/home/steam/l4d2` |
| Counter-Strike 2 | 4 / 6 GB | 4 | `27015/tcp+udp` | `/home/steam/cs2-dedicated` |
| Sons of the Forest | 4 / 8 GB | 4 | `8766/udp` | `/sonsoftheforest` |

Plus **Custom Docker Template UI** to add any extra image from the browser without editing code.

---

## 🚀 Quick Start

### Local Development (Bun)

```bash
bun install
bun run dev
```

Open `http://localhost:3000` (health check: `/api/health`).

### Debian Home Server (Docker Compose + Live `game-dock`)

```bash
cp .env.example .env
# Set SQUAD_DECK_ADMIN_PIN, SQUAD_DECK_FRIEND_PIN, GAME_DOCK_AGENT_TOKEN, IPs, RAM
./scripts/deploy-check.sh
GAME_DOCK_AGENT_URL=http://game-dock:4090 docker compose --profile host up -d --build
```

Optional profiles:

```bash
# Public CGNAT game tunnel via playit.gg
PLAYIT_SECRET=your_secret GAME_DOCK_AGENT_URL=http://game-dock:4090 \
  docker compose --profile host --profile tunnel up -d --build

# Off-box backup sync via rclone
RCLONE_DEST=remote:squad-deck-backups \
  docker compose --profile host --profile backup up -d
```

### Key Environment Variables

| Variable | Default | Purpose |
|---|---|---|
| `DATABASE_PATH` | `./data/squad-deck.db` | SQLite database file path |
| `SQUAD_DECK_ADMIN_PIN` | — | **Required in production.** Admin PIN gate for `/servers`, `/api/servers*`, `/api/db/backup` |
| `SQUAD_DECK_FRIEND_PIN` | — | Separate Friend PIN for waking sleeping servers on `/status` |
| `SQUAD_DECK_SESSION_SECRET` | — | Extra HMAC secret for signing session cookies |
| `SQUAD_DECK_HOST_RAM_MB` | `16384` | Host RAM total (MB) for Host RAM Guard |
| `SQUAD_DECK_HOST_RAM_RESERVE_MB` | `2048` | OS/Docker reserve (MB) |
| `GAME_DOCK_AGENT_URL` | — | Sidecar URL (`http://game-dock:4090`); omit for Local Preview mode |
| `GAME_DOCK_AGENT_TOKEN` | — | Shared Bearer token between `squad-deck` and `game-dock` |
| `GAME_DOCK_HOST_DATA_ROOT` | `/srv/squad-deck` | Real Debian host path for Docker-out-of-Docker bind mounts |
| `GAME_DOCK_BACKUP_HOUR` | — | Optional daily auto-backup hour (`0`–`23`) |
| `GAME_DOCK_MIN_FREE_DISK_MB` | `512` | Minimum free disk (MB) required before creating backups |
| `STEAM_WEB_API_KEY` | — | Optional Steam Web API key for public Squad Mode sync |

> Default LAN / Tailscale / Public IP, Host RAM, and Auto-Sleep timeout can also be overridden live in **`/settings`** (stored in SQLite `app_settings`).

---

## 📁 Project Structure

```text
squad-deck/
├── src/
│   ├── app/                  # Next.js App Router pages & typed API routes
│   ├── components/           # Shared Navbar, ThemeProvider, UI & WebGL/SVG visuals
│   ├── features/
│   │   ├── library/          # LibraryExplorer, Card, Table, TagFinderBar
│   │   └── servers/          # ServersWorkspace, ServerCard, ServerFormModal, ServerModals, CatalogSection
│   ├── db/                   # Drizzle schema + versioned SQLite WAL migration runner
│   └── lib/                  # Auth/CSRF, cache, i18n, settings, Steam, providers, server catalog & client
├── services/game-dock/       # Standalone Bun Docker sidecar (auto-sleep, stats, SSE, RCON, backups)
├── e2e/                      # Playwright Chromium end-to-end suite
├── tests/                    # Bun unit, integration, contract & 1,000-game benchmark tests
├── scripts/deploy-check.sh   # Debian pre-flight host verification script
├── deploy/Caddyfile.example  # Auto-HTTPS reverse proxy template (SSE-friendly)
└── docs/                     # Thai user guide, Debian deploy guide & SVG brand assets
```

---

## ✅ Verification

```bash
# Typecheck + 45 unit/integration/benchmark tests + Next.js production build
bun run check

# Real headless Chromium E2E suite (isolated temp SQLite DB)
bun run test:e2e
```

---

## 📚 Documentation

- **[User Guide (ภาษาไทย)](./docs/USER_GUIDE.md)** — คู่มือใช้งานเว็บครบทุกหน้าสำหรับทั้ง Host และเพื่อน
- **[Debian Deploy Guide (ภาษาไทย)](./docs/DEPLOY_DEBIAN.md)** — คู่มือติดตั้งจริงบน Debian, Caddy HTTPS, Tailscale / `playit.gg`, Backup / Restore และ Troubleshooting
- **[Changelog](./CHANGELOG.md)** · **[Implementation Plan & Roadmap](./PLAN.md)**
