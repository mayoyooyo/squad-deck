# Squad Deck (`squad-deck`) — Implementation Plan (v0.5.0)

> **Project Name:** `squad-deck` (`Pick · Vote · Host`)
> **Current Version:** `0.5.0` (see [`CHANGELOG.md`](./CHANGELOG.md))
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
