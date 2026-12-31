<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./docs/assets/banner-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="./docs/assets/banner-light.svg" />
  <img src="./docs/assets/banner-dark.svg" alt="Squad Deck — Steam Family · mod.io · Dedicated Servers" width="100%" />
</picture>

<br />

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./docs/assets/logo-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="./docs/assets/logo-light.svg" />
  <img src="./docs/assets/logo-dark.svg" alt="Squad Deck Logo" width="76" />
</picture>

# Squad Deck

**Self-hosted Steam Family library explorer, Steam OpenID 2.0 squad portal, friend wake status page, and Docker dedicated game server control plane.**

[![Version](https://img.shields.io/badge/version-v2.7.0-3b82f6?style=flat-square&labelColor=0a0b0e)](./CHANGELOG.md)
[![Next.js](https://img.shields.io/badge/Next.js-15-171a21?style=flat-square&logo=nextdotjs&logoColor=f0f2f5&labelColor=0a0b0e)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-3b82f6?style=flat-square&logo=react&logoColor=60a5fa&labelColor=111318)](https://react.dev/)
[![Bun](https://img.shields.io/badge/Bun-1.4-f59e0b?style=flat-square&logo=bun&logoColor=fbbf24&labelColor=111318)](https://bun.sh/)
[![SQLite](https://img.shields.io/badge/SQLite-WAL%20%2B%20Drizzle-3b82f6?style=flat-square&logo=sqlite&logoColor=60a5fa&labelColor=111318)](https://orm.drizzle.team/)
[![Docker](https://img.shields.io/badge/Docker-game--dock-2563eb?style=flat-square&logo=docker&logoColor=60a5fa&labelColor=111318)](./services/game-dock)
[![Motion](https://img.shields.io/badge/Framer%20Motion-15-f59e0b?style=flat-square&logo=framer&logoColor=fbbf24&labelColor=111318)](https://www.framer.com/motion/)
[![Playwright](https://img.shields.io/badge/E2E-Playwright-22c55e?style=flat-square&logo=playwright&logoColor=34d399&labelColor=111318)](./e2e)

[**Features**](#-features) · [**Tech Stack**](#-tech-stack) · [**Architecture**](#-architecture) · [**Server Specs**](#-recommended-home-server-specs) · [**Quick Start**](#-quick-start) · [**Docs**](#-documentation)

</div>

---

## ✨ Features

| Area | Route | Highlights |
|---|---|---|
| **Library Explorer** | `/` | Unifies owned + **Steam Family** games, **Remote Play Together** smart filter (`1 copy → N players`, `KNOWN_MAX_PLAYERS` cap), weighted **SteamSpy Tag Finder**, infinite scroll, **Self-Hostable** filter, versioned snapshot cache |
| **Game Detail** | `/games/[appid]` | One-click `steam://run/<appid>`, **per-friend Steam playtime breakdown**, persistent server/mod notes, CheapShark deal check, direct **Host / Manage Server** CTA |
| **Discover & Wishlist** | `/discover` | Live search, featured Steam deals (24h cache), **Friends Steam Wishlist**, **1-Copy Co-op Advisor**, and cross-store CheapShark lookup |
| **Free Games Radar** | `/free` | Auto-fetched giveaways via **GamerPower** + **Epic / CheapShark**, `Owned on Steam` badge, and claim tracking |
| **Steam Auth & Families** | `/login` · `/profile` | **Steam OpenID 2.0** sign-in (`HOST` / `MEMBER` / `PENDING` roles) + **Guest Quick View** (read-only via SteamID64 / vanity URL), **Steam Friends Picker**, multi-line SteamID64 import, and collapsible Family JWT token sync |
| **Friend Status & Wake** | `/status` | Public-only address enforcement (no private LAN leaks), live **Core Keeper Game ID** Direct Join badge + Copy, `steam://connect` links, `Booting...` polling, and **Friend Wake PIN** |
| **Home Server Deck** | `/servers` | Strictly **PIN-gated** (`SQUAD_DECK_ADMIN_PIN`) control plane with **17 built-in Docker templates**, **mod.io** compatibility picker (server-ready / client-only / version match, thumbnails & pagination), **Modrinth** search, **Workshop Collection ID extractor**, live `docker stats`, 1-click **Pull & Update**, **Console SSE stream**, backup create/download/delete/restore, **Clone & Export/Import JSON**, **Backup DB** (`VACUUM INTO`), and **Audit Log CSV** |

> **Headless Runtime Defaults:** The `/settings` page was removed in `v2.5.0`. Configure runtime defaults (public address, Host RAM Guard, idle auto-sleep timeout) via `.env`, SQLite `app_settings`, or the Admin PIN-gated `GET/PATCH /api/app-settings` endpoint.

> **Design System (`v2.7.0`):** Matte Carbon Dark (`#0a0b0e` / `#111318` / `#171a21`) & Crisp Paper Light (`#f8f9fb` / `#ffffff` / `#e2e5ea`) with **Steam Cobalt (`#3b82f6`)** & **Crisp Amber (`#f59e0b`)** accents, self-hosted variable **Space Grotesk / Plus Jakarta Sans / JetBrains Mono** fonts, **Floating Navbar**, **Framer Motion** primitives (`SpringRollNumber`, `DecryptedText`, `ColorSwipeHeading`, `SpringModal` portaled to `body`), and `.shimmer` loading skeletons (including KPI stats, Tag Finder, and vote pages).

---

## 🛠 Tech Stack

| Layer | Technology | Role in Squad Deck |
|---|---|---|
| **Runtime & Package Manager** | **Bun** (`1.4`) | Fast JS/TS runtime, package manager, built-in `bun:sqlite` driver, and `bun test` runner |
| **Web Framework** | **Next.js 15** (App Router) + **React 19** + **TypeScript 5.7** (`strict`) | Full-stack SSR/CSR UI, typed Route Handlers (`/api/*`), automatic bundling, route `loading.tsx` skeletons & PWA manifest |
| **Styling & Motion** | **Tailwind CSS v4** + **Framer Motion 15** + `lucide-react` + `clsx` + `tailwind-merge` | Matte Carbon / Crisp Paper design tokens, Cobalt/Amber accents, `layoutId` pills, spring modals & `prefers-reduced-motion` support |
| **Typography (Self-Hosted)** | Variable `.woff2` in `/public/fonts/` (**Space Grotesk**, **Plus Jakarta Sans**, **JetBrains Mono**) | Zero external font CDN calls — crisp consistent rendering across Windows & macOS with tightened CSP |
| **Database & ORM** | **SQLite** (WAL mode) + **Drizzle ORM** | Embedded zero-ops DB, tuned PRAGMAs, versioned `schema_migrations` with automatic pre-migration `VACUUM INTO` backups |
| **Auth, Validation & Security** | **Steam OpenID 2.0** + **Zod** + Node `crypto` (HMAC-SHA256, `timingSafeEqual`) | `Host`/`Member`/`Guest`/`Pending` roles, separate PIN-only `/servers` gate, brute-force lockout, CSRF `Origin` checks, strict CSP, public-only IP enforcement & SSRF allowlist |
| **Server Control Sidecar** | **Bun** standalone HTTP daemon (`services/game-dock/server.ts`) | Isolated Docker socket owner on `squad-internal`, **Minecraft SLP (TCP)** + **Valve `A2S_INFO` (UDP)** probes, **Source RCON** TCP fallback, Core Keeper live Game ID reader, `docker stats`, SSE log streaming, auto-sleep & auto-backups |
| **Networking & Backups (Optional)** | **Tailscale** · **playit.gg** · **Caddy** · **rclone** | Zero-port-forward access, CGNAT game tunnel (`--profile tunnel`), auto-HTTPS web proxy, off-box backup sync (`--profile backup`) |
| **External Data Providers** | **Steam** (OpenID, Family, Store, Friends, Workshop) · **SteamSpy** · **mod.io** · **Modrinth** · **GamerPower** · **CheapShark** | Shared libraries, playtime breakdowns, mod compatibility & thumbnails, freebies, and global deals |
| **Testing & QA** | **Bun Test** + **Playwright** (`@playwright/test` + Chromium) | Unit/integration/contract tests + local headless Chromium E2E flows |

---

## 🏗 Architecture

**Strict Docker Socket Isolation:** The web app (`squad-deck`) **never** mounts `/var/run/docker.sock`. All container operations go through the Bearer-authenticated `game-dock` sidecar over the internal `squad-internal` Docker network.

```mermaid
%%{init: {'theme': 'base', 'themeVariables': { 'primaryColor': '#111318', 'primaryTextColor': '#f0f2f5', 'primaryBorderColor': '#3b82f6', 'lineColor': '#3b82f6', 'secondaryColor': '#171a21', 'tertiaryColor': '#0a0b0e', 'edgeLabelBackground': '#0a0b0e'}}}%%
flowchart LR
  Users["Host / Member / Guest Browser"] -->|"HTTPS / :3080"| Web["squad-deck v2.7.0<br/>(Next.js 15 + Bun)"]
  Web --> DB[("SQLite WAL<br/>data/squad-deck.db")]
  Web -->|"Bearer Token<br/>squad-internal"| Dock["game-dock Sidecar<br/>(:4090)"]
  Dock --> Sock["/var/run/docker.sock"]
  Sock --> Games["Game Containers<br/>(17 Built-in Templates)"]
  Dock -.->|"SLP / A2S Probe<br/>host.docker.internal"| Games
  Users -.->|"Direct Join / playit.gg<br/>(UDP / TCP)"| Games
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
| **OS / Docker Reserve** | 1.5 GB RAM | 2 GB RAM | Debian + Docker Engine + `game-dock` |

### Full Sizing Tiers (Web App + Game Servers)

| Tier | CPU | RAM | Storage | Good For |
|---|---|---|---|---|
| **Starter** | 4c / 8t | **16 GB** | 256 GB NVMe | `squad-deck` + 1 light/medium server (Minecraft, Terraria, Factorio, Valheim, Core Keeper) |
| **Recommended** | 6–8 cores | **32 GB** | 512 GB–1 TB NVMe | `squad-deck` + Palworld/Satisfactory or 2–3 concurrent servers + backups |
| **Heavy Multi-Server** | 8+ cores | **64 GB** | 1–2 TB NVMe | Multiple modded servers awake together (Modded MC + Palworld + BlueMap) |

> **Network tip (CGNAT):** Prefer **Gigabit Ethernet**. Games like **Core Keeper** support Direct Join via live Session Game ID (no public IP needed). For IP-based games behind CGNAT, use **Tailscale** or **playit.gg** (`--profile tunnel`) — Cloudflare Tunnel does **not** forward raw UDP game traffic.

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
# Set SQUAD_DECK_ADMIN_PIN, SQUAD_DECK_FRIEND_PIN, GAME_DOCK_AGENT_TOKEN, RAM, public addr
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
| `STEAM_WEB_API_KEY` | — | Optional Steam Web API key for Friends picker & public sync |

---

## 📁 Project Structure

```text
squad-deck/
├── public/fonts/             # Self-hosted variable Space Grotesk, Plus Jakarta Sans & JetBrains Mono
├── src/
│   ├── app/                  # Next.js App Router pages, route loading.tsx skeletons & API routes
│   ├── components/           # Navbar, AuthProvider, ThemeProvider, motion primitives & UI components
│   ├── features/
│   │   ├── library/          # LibraryExplorer, Card, Table, TagFinderBar
│   │   └── servers/          # ServersWorkspace, ServerCard, ServerFormModal (mod.io), ServerModals, CatalogSection
│   ├── db/                   # Drizzle schema + versioned SQLite WAL migration runner
│   └── lib/                  # Auth (Steam OpenID 2.0 + PIN), CSRF, cache, settings, Steam, mod providers & catalog
├── services/game-dock/       # Standalone Bun Docker sidecar (auto-sleep, stats, SSE, RCON, Game ID, backups)
├── e2e/                      # Playwright Chromium end-to-end suite
├── tests/                    # Bun unit, integration, contract & benchmark tests
├── scripts/deploy-check.sh   # Debian pre-flight host verification script
├── deploy/Caddyfile.example  # Auto-HTTPS reverse proxy template (SSE-friendly)
└── docs/                     # Guides, Core Keeper notes & light/dark SVG brand assets
```

---

## ✅ Verification

```bash
# Typecheck + Bun unit/integration tests + Next.js production build
bun run check

# Real headless Chromium E2E suite (isolated temp SQLite DB)
bun run test:e2e
```

---

## 📚 Documentation

- **[User Guide](./docs/USER_GUIDE.md)** — คู่มือใช้งานเว็บครบทุกหน้า
- **[Debian Deploy Guide](./docs/DEPLOY_DEBIAN.md)** — คู่มือติดตั้งจริงบน Debian, Caddy HTTPS, Backup/Restore & Troubleshooting
- **[Core Keeper Versions](./docs/CORE_KEEPER_VERSIONS.md)** · **[Changelog](./CHANGELOG.md)** · **[Implementation Plan](./PLAN.md)**
