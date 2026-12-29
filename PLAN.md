# Squad Deck (`squad-deck`) — Implementation Plan (v0.9.0 RC)

> **Project Name:** `squad-deck` (`Pick · Vote · Host`)
> **Current Version:** `0.9.0` (see [`CHANGELOG.md`](./CHANGELOG.md), [`docs/USER_GUIDE.md`](./docs/USER_GUIDE.md), [`docs/DEPLOY_DEBIAN.md`](./docs/DEPLOY_DEBIAN.md))
> **Goal:** Unified squad game-night hub combining **Steam Family library sync**, **Remote Play Together detection**, **weighted tag search**, **unowned Steam discovery (THB)**, **spin-wheel & no-login voting**, and a **self-hosted Dedicated Server Control Plane** for your Debian home server.

---

## 1. Architecture Overview (2 Services, 1 Unified UI)

1. **`squad-deck` Web App (Next.js 15 + Bun + SQLite/Drizzle + Tailwind CSS v4):**
   - Runs locally on Mac or in Docker on your Debian home server.
   - Owns Steam Family sync, Storefront/SteamSpy enrichment, tag search, discovery, voting rooms, and the `/servers` control UI.
   - **Never** mounts `/var/run/docker.sock` directly—keeping friend-facing `/vote/[code]` routes isolated from Docker.
2. **`game-dock` Sidecar Agent (Authenticated Debian Docker Controller — Phase 2 Live Hook):**
   - Lightweight Go/Bun daemon running on your Debian Mini PC with Docker Engine access, RCON/SLP/A2S player polling, and auto-sleep.
   - `squad-deck` forwards server actions via `GAME_DOCK_AGENT_URL` + `Bearer GAME_DOCK_AGENT_TOKEN`.
   - When `GAME_DOCK_AGENT_URL` is unset, `squad-deck` runs cleanly in **Local Preview & Docker Compose Generator** mode.

---

## 2. Shipped in v0.1.0

- [x] **Steam Family & Squad Sync (`/settings`):** `IFamilyGroupsService` (`webapi_token`), public `SteamID64` squad merge, JSON/CSV import, and 14-game demo library.
- [x] **Remote Play Together & Smart Playable Filter (`/`):** Category `44` detection + `N`-player smart filter (`1 copy + Remote Play` or `N copies + Online Co-op`).
- [x] **Weighted Tag Finder & Unowned Steam Discovery (`/`, `/discover`):** AND/OR include + exclude tags, THB price/discount discovery excluding owned games, and Squad Wishlist.
- [x] **Tonight's Picker & No-Login Voting (`/picker`, `/vote/[code]`):** Spin wheel, play-history repeat cooldown, persistent server/mod notes, and `steam://run/<appid>` quick launch.
- [x] **Self-Hostable Dedicated Server Catalog & `/servers` Deck:**
  - 17-game curated catalog (Minecraft + BlueMap, Terraria, Valheim, Palworld, Factorio, Satisfactory, V Rising, Core Keeper, Don't Starve Together, Enshrouded, 7 Days to Die, ARK, Rust, Barotrauma, Left 4 Dead 2, CS2, Sons of the Forest) + Custom Docker Templates UI.
  - **Self-Hostable** badges & filter in `/` Library Explorer and direct **Host on Home Server** CTA on `/games/[appid]`.
  - **Create Server Wizard** (flavor, version, RAM/CPU, auto-port allocation, idle auto-sleep, mods/Workshop IDs, seed, password) + Docker Compose YAML export.
  - `Tailscale` / `LAN` / `Public` join IP switcher and automatic sync of server `IP:Port` into game notes.

---

## 3. Shipped in v0.3.0–v0.4.0

- [x] **Live `game-dock` Sidecar (`services/game-dock/`):** Authenticated Bun/TypeScript Docker controller, 5-min poll / 15-min Auto-Sleep daemon (`mc-slp` + `A2S_INFO`), daily backups + 1-click restore, RCON command runner, bounded logs.
- [x] **Admin PIN Gate & Friend-Only `/status` Wake Page (`SQUAD_DECK_ADMIN_PIN` / `SQUAD_DECK_FRIEND_PIN`).**
- [x] **Auto-Fetched Free Games List (`/free`), CheapShark Cross-Store Deal API, In-App Modrinth Search, Game Night Scheduler (`/picker`), and 17 Built-in Templates.**
- [x] **Modular Feature Refactor:** Split monoliths into `src/features/library/*` and `src/features/servers/*`.

---

## 4. Shipped in v0.5.0

- [x] **Peak Performance & Bundle Hygiene:** In-memory `/api/games` snapshot cache (`src/lib/cache.ts`), SQLite PRAGMAs, `AbortSignal.timeout` on Steam fetches, `AbortController` on client pages, removed `gsap` from `/` and `/discover`, and Next.js security headers + compression.
- [x] **Docker & `game-dock` Correctness Fixes:** `host.docker.internal` probe host, exact per-game `containerDataPath` + `GAME_DOCK_HOST_DATA_ROOT` bind-mount rewriting, `resolveQueryPort()`, per-server locks + maintenance mutex, 10s status cache, Source RCON fallback, and graceful shutdown.
- [x] **UX & Resilience Polish:** `loading.tsx` / `error.tsx` / `not-found.tsx`, `<GameHeaderImg>` fallback, inline deal checker on `/discover`, replaced `alert()`/`window.confirm()`, live `/api/status` sync, and automatic vote/rate-limit pruning.

---

## 5. Shipped in v0.6.0

- [x] **Server Ops & Monitoring:** Live `docker stats` (CPU/RAM/uptime), 1-click **Pull & Update Image** (with `pre-update` backup), Backup Download/Delete, Console 3s Auto-Tail + Search + Download, `GAME_DOCK_BACKUP_HOUR`, and WAL-safe SQLite App DB backup (`GET /api/db/backup`).
- [x] **Friend UX & Automation:** `steam://connect` links for Source/A2S games, `booting` status detection with 5s polling on `/status`, PWA manifest + SVG icon, and **Auto-Enrich All** queue runner on `/`.
- [x] **Security & Integration Testing:** Deep `/api/health` (SQLite + `game-dock`), CSRF `assertSameOrigin()` guard on mutating cookie routes, and live `game-dock` HTTP integration test in `tests/v06-features.test.ts`.

---

## 6. Roadmap: v0.7.0 → v0.9.0 (Local-First Testing, No GitHub Actions, No Scheduler/RSVP)

> **Explicit Scope Guardrails:** Steam-only library, `/free` auto-fetched only, no Project Zomboid, no chat webhooks, **no Game Night Scheduler / RSVP / attendance booking**, **no GitHub Actions** (all tests run locally on Mac + real container verification on Debian).

### v0.7.0 — In-App Settings, Game Detail & Mod Polish *(Shipped)*
- [x] Remove existing Game Night Scheduler & RSVP (`GameNightScheduler`, `/api/schedule*`).
- [x] **In-App Settings Control Center (`/settings`)**: `app_settings` table in SQLite for default LAN / Tailscale / Public address, `hostRamMb`, `hostRamReserveMb`, and default idle timeout without editing `.env`.
- [x] **Game Detail (`/games/[appid]`) Upgrades**: inline CheapShark cross-store deal check and per-game Play History list (`GET /api/history?appid=...`).
- [x] **Mod Presets & Steam Workshop Collection Parser**: save/apply reusable mod lists per game and extract Workshop IDs safely from a collection URL in `/servers`.
- [x] **Lightweight TH / EN Toggle**: dictionary toggle for navbar and friend-facing `/status` page.

### v0.8.0 — Real Debian Deploy Kit & Server Reliability *(Shipped)*
- [x] **Debian Deployment Kit**: `scripts/deploy-check.sh` and `deploy/Caddyfile.example` (auto HTTPS).
- [x] **Pre-Flight Server Guards (`game-dock`)**: `freeDiskMb` telemetry + `HTTP 507` low-disk guard before backup, and `OOMKilled` / exit code inspection in `/status`.
- [x] **Live Console SSE**: `GET /api/servers/[id]/logs/stream` Server-Sent Events stream with automatic 3s polling fallback.
- [x] **Server Clone & Config JSON Export/Import**: duplicate a server or move non-secret JSON config cleanly between hosts.
- [x] **Optional Off-Box Backup (`--profile backup` / `rclone`)**: opt-in sync of `.tar.gz` + `data/` in `docker-compose.yml`.

### v0.9.0 — Release Candidate (Hardening, Docs & Ready for PRD Trial) *(Shipped locally — ready for Debian trial)*
- [x] **Schema Migration Runner (`schema_migrations`)**: versioned SQLite migrations with automatic pre-migration `VACUUM INTO` snapshot.
- [x] **Security & Performance Audit**: CSP header in `next.config.ts`, non-root `USER bun` in `Dockerfile`, SSRF allowlist for Workshop parsing, and 1,000-game SQLite benchmark in `tests/v07-v09.test.ts`.
- [x] **Admin Activity Log Filter & CSV Export**: search/filter server events and export CSV on `/servers`.
- [x] **Comprehensive User & Project Guide (`docs/`)**: [`docs/USER_GUIDE.md`](./docs/USER_GUIDE.md) and [`docs/DEPLOY_DEBIAN.md`](./docs/DEPLOY_DEBIAN.md).
- [ ] **Real Production Trial on Debian**: run `v0.9.0` live with friends and iterate on bug fixes in `0.9.x` patch releases (plus optional local Playwright E2E when Chromium is installed).
