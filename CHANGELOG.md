# Changelog

All notable changes to **Squad Deck** (`squad-deck`) are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.5.0] - 2026-12-29

### Added
- **App Router Error & Loading Boundaries:** Added `loading.tsx`, `error.tsx`, and `not-found.tsx` matching the Bento dark/light theme.
- **`GameHeaderImg` Fallback Component:** Lazy-loads Steam header images with graceful gradient fallback on 404 across `/`, `/discover`, `/picker`, and `/vote/[code]`.
- **CheapShark "Check cheapest store" UI on `/discover`:** Wired `GET /api/discover/deal?appid=...` directly into recommendation cards.
- **In-Memory `/api/games` Snapshot Cache (`src/lib/cache.ts`):** Versioned cache invalidation keyed by `(DATABASE_PATH, cacheVersion)` with precomputed `tagVoteMap` and `searchHaystack`; invalidated on sync, enrich, game patch, and server mutations.
- **Hardening Test Suite (`tests/v05-hardening.test.ts`):** Covers catalog `containerDataPath`, `resolveQueryPort()`, rate-limit pruning, snapshot cache invalidation, expired vote pruning, and Next.js security headers.

### Changed
- **Performance & Bundle Trim:** Removed `gsap` from `/` and `/discover` (kept only in `SpinWheel.tsx`) in favor of reduced-motion-safe CSS `.animate-fade-up`; added `AbortController` to `/discover` and `/picker`; added `AbortSignal.timeout(10000)` to all Steam fetches.
- **Replaced Native Browser Popups:** Eliminated `alert()` in `/vote/[code]` (inline validation + input focus) and `window.confirm()` in `/servers` (in-page confirm modal for backup restore & custom template removal).
- **HTTP & SQLite Hardening:** Added `poweredByHeader: false`, `compress: true`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy` in `next.config.ts`, plus SQLite `synchronous = NORMAL`, `cache_size = -16000`, and `temp_store = MEMORY`.
- **Live Status Sync & Memory Bounds:** `/api/status` now syncs live container status from `game-dock` (10s TTL), `GET/POST /api/vote` prunes expired rooms & ballots, and `src/lib/auth.ts` prunes expired PIN rate-limit entries (`MAX_RATE_LIMIT_ENTRIES = 10_000`).
- **Docker Compose Convenience:** Added `bun run check` (`tsc --noEmit && bun test && bun run build`).

### Fixed
- **`game-dock` Docker Networking & Mount Accuracy (`services/game-dock/server.ts` v0.5.0):**
  - Defaulted player probes to `GAME_DOCK_PROBE_HOST=host.docker.internal` (with `extra_hosts: ["host.docker.internal:host-gateway"]`) instead of container-local `127.0.0.1`.
  - Added accurate `containerDataPath` for all 17 built-in templates and `GAME_DOCK_HOST_DATA_ROOT` bind-mount rewriting for Docker-out-of-Docker.
  - Added explicit `resolveQueryPort()` mapping (e.g., Palworld `27015`, Valheim `2457`, Sons of the Forest `27016`, 7DTD `26902`).
  - Added maintenance mutex + per-server `activeServerLocks` (`409` on busy), 10s TTL `statusCache`, pure Node TCP Source RCON fallback, and graceful `SIGTERM`/`SIGINT` shutdown.

## [0.4.0] - 2026-12-29

### Added
- **Auto-Fetched Free Games List (`/free`, `/api/free-games`, `/api/free-games/claim`):**
  - Pulls weekly 100%-off giveaways from **Epic Games Store (`TH`)** and **CheapShark (`upperPrice=0`)** with 6h SQLite cache, store filter, co-op hint filter, `Owned on Steam` badge, and per-nickname **"I Claimed This"** tracker (no manual report form).
- **Cross-Store Deals Endpoint (`/api/discover/deal`):** Zero-key **CheapShark** price lookup across Steam, Epic, GOG, Humble, and Fanatical.
- **In-App Modrinth Live Search (`/api/servers/mods/search`):** Search Minecraft mods filtered by selected flavor/version directly inside the Create/Edit modal and append slugs with 1 click.
- **Game Night Scheduler (`/picker`, `/api/schedule`, `/api/schedule/[id]/rsvp`):** Schedule upcoming sessions with no-login `going` / `maybe` / `pass` RSVP.
- **7 New Built-in Dedicated Server Templates (17 total):** `7 Days to Die`, `ARK: Survival Evolved`, `Rust`, `Barotrauma`, `Left 4 Dead 2`, `Counter-Strike 2`, and `Sons of the Forest`.

### Changed
- **Refactored Large Monoliths:** Split `LibraryExplorer.tsx` into `src/features/library/*` and `src/app/servers/page.tsx` into `src/features/servers/*` modules.

### Removed
- **Project Zomboid** removed completely from catalog, demo seed, sidecar A2S list, UI copy, docs, and tests.

## [0.3.0] - 2026-12-29

### Added
- **Auto-Sleep Daemon & Scheduled Backups (`services/game-dock/server.ts`):**
  - Default idle auto-sleep lowered to **`15` minutes**; polls **every `5` minutes** (`GAME_DOCK_POLL_INTERVAL_MS=300000`) and skips player probes completely when no server is running.
  - Built-in **Minecraft Java SLP (TCP)** and **Valve `A2S_INFO` (UDP)** online player probes with `bootGraceMinutes` and `pinAwake` protection (returns unknown/null on timeout so active servers are never killed blindly).
  - Daily scheduled `.tar.gz` backups with `backupKeep` retention + **pre-stop backup** before shutdown.
- **1-Click Backup Restore (`POST /api/servers/[id]/backup/restore`, `game-dock /restore`):**
  - Safely validates backup filename, stops running container, saves a `pre-restore` safety snapshot, extracts archive, and restarts if previously running.
- **Friend-Only Status & Wake Page (`/status`, `/api/status`, `/api/auth/friend`):**
  - Separate `SQUAD_DECK_FRIEND_PIN` lets friends view live status, copy join IP/guide/mod pack, and **Wake** sleeping servers — strictly blocked from editing, stopping, deleting, reading secrets, or accessing `/servers`.
- **Friend Join Pack / Mod Sync Helper:**
  - Per-server `joinPackUrl` (Steam Workshop Collection / Modrinth `.mrpack`) + 1-click **Share / Copy Join Guide** button on `/servers` and `/status`.
- **Selectable Game Version Presets:**
  - Dropdown of recommended versions per game inside the Create/Edit modal, plus `"Custom version..."` input.
- **Custom Docker Template UI (`custom_templates` table, `/api/servers/templates`):**
  - **Add Custom Game** modal lets admins register any Docker game server image from the web without editing code.
- **Optional `playit.gg` Tunnel Profile:** Added `--profile tunnel` service in `docker-compose.yml` for CGNAT-friendly public access.

## [0.2.0] - 2026-12-29

### Added
- **Live `game-dock` Docker Sidecar (`services/game-dock/`):**
  - Authenticated Bun/TypeScript sidecar (`Bearer GAME_DOCK_AGENT_TOKEN`, `timingSafeEqual`) running on an internal Docker network (`squad-internal`), keeping `/var/run/docker.sock` isolated from the web app.
  - Supports `GET /health` (real `/proc/meminfo` host RAM & Docker version), `POST/PATCH /api/servers`, `POST /api/servers/:id/{start,stop,restart,pin,unpin,command,backup}`, `GET /api/servers/:id/{status,logs,backups}`, and `DELETE /api/servers/:id` (world saves preserved by default).
  - Enabled via `docker compose --profile host up -d --build`.
- **Admin PIN Gate & Brute-Force Protection (`src/lib/auth.ts`, `/api/auth/admin`):**
  - `SQUAD_DECK_ADMIN_PIN` protects `/servers`, `/api/servers*`, backups, logs, and console commands with HMAC-SHA256 signed `HttpOnly` session cookies (`Secure` on HTTPS only, compatible with LAN HTTP).
  - Rate limits wrong attempts (`5 tries → 60s lockout`, `HTTP 429`). Production fails closed with `503` if PIN is unset.
- **Rich Dedicated Server Configurator (`/servers`):**
  - Tabbed **Create / Edit** modal: General & Resources (`Create & Start immediately`), Gameplay & Backups (`MOTD`, `difficulty`, `gamemode`, `PvP`, `whitelist`, `seed`, `password`, `autoUpdate`, `autoBackup`, `backupKeep`, `PUID`/`PGID`), Mods & Custom Env (`KEY=VALUE` validated uppercase keys), and Network (`Tailscale` / `LAN` / `Public`).
  - **Console & RCON Command Modal** with per-game quick commands (`Save World`, `List Players`, etc.) and live log tail.
  - **World Backups Modal** to snapshot `.tar.gz` archives and browse retention list.
  - **Full Stack Compose Export & Download `.yml`**, **Delete Confirmation Modal**, **Host RAM Budget Bar** (`409` OOM guard), and 15s visibility-aware live status polling.
- **Multi-Port & YAML-Safe Catalog (`src/lib/servers/catalog.ts`):**
  - Added secondary UDP/TCP query ports (`extraPorts`), `stop_grace_period`, dynamic companion port allocation (e.g. BlueMap `8100`, `8101`), `409` port collision rejection, and `yamlQuote()` escaping.
- **Winner Card Server Links:** Added **Wake Server** / **Server Online** / **Host Server** actions inside `/picker` and `/vote/[code]` winning game banners.
- **Performance & Hygiene:**
  - Removed remaining `night-picker` references (including `Dockerfile` DB path → `squad-deck.db`, `bun.lock`, `localStorage` keys).
  - Dynamic `HeroThreeCanvas` import, single-pass WebGL material with viewport/tab pause, idle-sleeping `MouseParallaxLayer`, blur-free radial `MeshGradientBackdrop`, slice-boundary `SpinWheel` ticks, `next/font/google` + anti-FOUC theme bootstrap.
  - Scoped `inArray` SQLite queries, `/api/games` pagination, transactional bulk sync/seed, added SQLite indexes, multi-stage `Dockerfile`, `.dockerignore`, `/api/health`, `.env.example`, and `README.md` with recommended server specs.

## [0.1.0] - 2026-12-29

### Added
- **Unified Brand (`Squad Deck` v0.1.0):** Renamed project from `night-picker` to `squad-deck` (`Pick · Vote · Host`), combining Steam Family library discovery, co-op picking/voting, and home server hosting into one app.
- **Curated Self-Hostable Dedicated Server Catalog (`src/lib/servers/catalog.ts`):** Built-in templates for 11 auto-downloading Linux Docker game servers: Minecraft (Java — Paper/Fabric/Forge/NeoForge + BlueMap), Project Zomboid, Terraria (Vanilla/tModLoader), Valheim (Public/BepInEx/PTB), Palworld, Factorio, Satisfactory, V Rising, Core Keeper, Don't Starve Together, and Enshrouded.
- **Library & Game Detail Self-Hostable Integration:**
  - Added **Self-Hostable** badges (with live provisioned server status) on library Bento cards and game detail pages.
  - Added **Self-Hostable Only** filter toggle and `hostableCount` telemetry on `/` Library Explorer.
  - Added direct **"Host on Home Server"** / **"Manage Server"** CTA on `/games/[appid]`.
- **Home Server Control Plane (`/servers`):**
  - **Create Server Wizard:** Choose game template, server flavor/branch, version, RAM/CPU limits, auto-allocated host port, idle auto-sleep timer, max players, mods/Workshop IDs, world seed, and password.
  - **Server Bento Cards:** Live status badge, copyable `IP:Port` with `Tailscale` / `LAN` / `Public` switcher, Start / Graceful Stop / Restart / Pin Awake / Delete actions, companion links (e.g., BlueMap), and Docker Compose YAML viewer/copy modal.
  - **Auto-Sync to Game Notes:** Provisioning a Steam-linked server automatically appends its Tailscale/LAN `IP:Port` to that game's persistent notes.
  - **Authenticated Sidecar Client (`src/lib/servers/agent-client.ts`):** Connects to a remote `game-dock` sidecar on your Debian server via `GAME_DOCK_AGENT_URL` + `Bearer GAME_DOCK_AGENT_TOKEN`, with automatic fallback to Local Preview & Compose Generator mode.
- **SQLite Persistence:** Added `hosted_servers` and `server_activity` tables (WAL mode) with automatic zero-downtime creation on boot.
- **Steam Family Library, Remote Play Together, Tag Finder & Picker (Foundation):**
  - Steam Family (`IFamilyGroupsService`), public Squad `SteamID64` sync, JSON/CSV import, and 14-game demo seed.
  - Remote Play Together (Store category `44`) detection + smart "Playable Tonight" filter (`1 copy + Remote Play` or `N copies + Online Co-op`).
  - Weighted SteamSpy AND/OR include & exclude Tag Finder, `/discover` unowned Steam recommender with THB prices/discounts, `/picker` spin wheel with play-history cooldown, and `/vote/[code]` no-login squad vote room.
- **Tests:** Added `tests/servers.test.ts` covering Steam AppID catalog matching, free-port allocation, and Docker Compose generation.
