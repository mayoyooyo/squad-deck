# Changelog

All notable changes to **Squad Deck** (`squad-deck`) are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

> **Versioning Note (2026-12-31):** The `v2.x` line was re-numbered into strict SemVer feature milestones (`v2.0.0` Foundation, `v2.1.0` Steam-Only Auth, `v2.2.0` Theme & Motion, `v2.3.0` Security & Perf, `v2.4.0` Minecraft Pro + Modrinth + `playit.gg`) with no skipped versions.

## v2.4.0 (2026-12-31) — Minecraft Pro, Modrinth Mods/Plugins & playit.gg Tunnel

- **Minecraft Catalog Enabled:**
  - Moved `minecraft` into `READY_IDS` in `CatalogSection.tsx` (fixing missing `Create Server` button from the previous Minecraft Pro commit).
- **Dedicated Minecraft `Mods` / `Plugins` Tab (Modrinth API v2):**
  - Converted `ServerFormModal` to a dynamic step wizard (`basics` → `tuning` → `mods` → `deploy`) showing a dedicated **`Plugins`** tab for `Paper` and **`Mods`** tab for `Fabric` / `NeoForge` / `Forge` (hidden for `Vanilla`).
  - Upgraded `GET /api/servers/mods/search` with `requireAdminAuth`, rate limiting, `api.modrinth.com` SSRF allowlist, bounded cache, `singleflight`, pagination, sort, category filters, and server/client compatibility classification (`Server Only`, `Server Ready`, `Client + Server`, `Client Only`).
  - Added `GET /api/servers/mods/modrinth/deps` to resolve compatible builds and required/incompatible dependencies with 1-click **`Add Required`** warnings.
  - Created `MinecraftModsTab.tsx` with live search, shimmer skeletons, 1-click Add/Remove, removable selected pills, live RAM advisor feedback, `+ Add Perf Mods/Plugins`, and collapsible quick paste.
  - Simplified `MinecraftTuningPanel.tsx` by hiding the duplicate Mods group when the dedicated tab is active.
- **In-Web `playit.gg` Tunnel Setup Helper:**
  - Added read-only `GET /api/playit/status` and fixed-container `POST /api/playit/restart` in `services/game-dock/server.ts` (strict secret redaction, `Bun.spawn` arg arrays).
  - Added `GET`/`POST /api/servers/playit` and `src/lib/servers/playit.ts` parser helpers.
  - Created `PlayitSetupModal.tsx` wired to a new **`Tunnel`** button (with live status dot) on `/servers` toolbar and a post-deploy shortcut in `ServerFormModal`: displays live agent status, claim/dashboard links, per-server copy-paste local target (`127.0.0.1:<port>`), public address saver (`PATCH /api/servers/[id]`), restart button, and Cloudflare Grey Cloud tip.
- Added unit tests in `tests/modrinth-and-playit.test.ts`.

- **Minecraft Pro Tuning (`itzg/minecraft-server`):**
  - Fixed the 100% RAM OOM trap by replacing `MEMORY` with equal `INIT_MEMORY` / `MAX_MEMORY` derived from `computeMinecraftJvmHeapMb()` (clamped 60–85%, default **75%**, always reserving `>= 512 MB` container headroom against `OOMKilled`).
  - Added **Dynamic RAM/CPU Mod Sizing Advisor** (`recommendMinecraftResources()` + `isHeavyMinecraftMod()`) with 1-click **`Apply Recommended`**, accounting for flavor (`Paper` / `Fabric` / `Forge` / `NeoForge` / `Vanilla`), player count, mod count, heavy mods (`Create`, `Terralith`, `Cobblemon`, `Distant Horizons`, `C2ME`, `Chunky`, `BlueMap`, etc.), and view/simulation distance.
  - Added 1-click **Perf Presets** (`Balanced` [MeowIce], `Low-RAM` [Aikar], `Modded` [Aikar + `allowFlight` + `maxTickTime 120000`], `ZGC` [Generational ZGC]).
  - Added **5 collapsible Minecraft tuning groups** (Performance/JVM, World/Gameplay, Access/Security, Mods, Network/Branding) with strict server-side validation (`validateMinecraftConfig()` rejecting `\r\n\0`, out-of-range ints, invalid enums, and non-HTTPS URLs).
  - Added **`+ Add Perf Mods`** presets (`MINECRAFT_PERF_MOD_PRESETS`) and automatic **`MODRINTH_DOWNLOAD_DEPENDENCIES: "required"`** when mods are selected.
  - Guaranteed `ENABLE_AUTOPAUSE` is never emitted so `itzg` pause never conflicts with Squad Deck / `game-dock` auto-sleep.
- **Documentation:**
  - Added **Minecraft Tuning & Mod Sizing Matrix** (Paper/Fabric/NeoForge sizing, JVM heap headroom, GC guide, `chunky radius 2000` tip) and **playit.gg alternatives** (Home IPv4 + Port Forward + DDNS/SRV, Oracle/VPS + `frp`/WireGuard, Minekube Connect, Tailscale/ZeroTier, Pinggy/Portmap/Ngrok, Cloudflare Orange Cloud warning) to `docs/USER_GUIDE.md`.
- Bumped `APP_VERSION` and `package.json` to **`2.4.0`**, and `services/game-dock` to **`2.1.0`** (added read-only `playit.gg` status & fixed-container restart endpoints).

## v2.3.0 (2026-12-30) — Security & Performance Hardening

- **Security Hardening & Privacy Fixes:**
  - Removed `lanIp` leak from `/api/vote` and `/vote/[code]`; enforced `isPublicAddress()` on `publicAddr`.
  - Added `src/lib/security.ts` (`createBoundedCache`, `checkRateLimit`, `getTrustedClientIp`, `singleflight`, `assertAllowedHttpsUrl`, `readResponseTextWithLimit`) and `requireMemberAuth` / `requireSessionOrGuest` in `src/lib/auth.ts` with `assertSameOrigin` CSRF checks on cookie-auth mutations and a once-only production warning when `SQUAD_DECK_SESSION_SECRET` is unset.
  - Hardened `next.config.ts`: stripped `'unsafe-eval'` from production CSP; added `Permissions-Policy`, `Cross-Origin-Opener-Policy`, `Cross-Origin-Resource-Policy`, `X-DNS-Prefetch-Control`, and production-only `Strict-Transport-Security`.
  - Locked down API routes with auth, rate limits, SSRF allowlisting (`mod.io` `api.mod.io` only, `redirect: "error"`), `singleflight`, response size caps, and `Cache-Control` headers across `modio`, `game-id`, `steam/sync`, `steam/import`, `enrich`, `games/[appid]`, `playtime`, `history`, `wishlist`, `free-games`, `free-games/claim`, `discover`, `vote`, `auth/guest`, `workshop-parse`, `tags`, and `servers/catalog`.
  - Hardened `services/game-dock/server.ts` (`v2.0.0`): 1 MB streaming JSON body cap (`413`), strict backup path traversal checks (`..`, `/`, `\`, `\0`, `resolve()` containment), and `\r`/`\n`/`\0` env/config/RCON injection rejection (`400`).
  - Added security env checks to `scripts/deploy-check.sh` (`SQUAD_DECK_SESSION_SECRET` >= 32 chars, non-empty/non-`123456` Admin PIN, `GAME_DOCK_AGENT_TOKEN` when `GAME_DOCK_AGENT_URL` is set).
- **Performance & Database Tuning:**
  - Added SQLite `PRAGMA mmap_size = 67108864`, `wal_autocheckpoint = 1000`, `journal_size_limit = 67108864`, and migration `006_perf_indexes` (`idx_games_last_played`, `idx_games_acquired_at`, `idx_night_history_appid_played`, `idx_family_members_user_id`).
  - Synced `getAgentHealth()` with `getRuntimeSettings()` (fixing Host RAM Guard drift) and coalesced concurrent `getOverviewFromAgent()` requests.
  - Dynamically imported `ServerFormModal` and `ServerModals` via `next/dynamic(..., { ssr: false })` (`-14 kB` `/servers` First Load JS: `200 kB` → `186 kB`) and added `decoding="async"` / `priority` support to `GameHeaderImg`.
- **Bug Fixes, Cleanup & UI Polish:**
  - Fixed `ServerFormModal` Step 2 → Step 3 premature submit (added distinct React `key`s on wizard footer buttons) and stripped duplicate `:latest:latest` image tag in modal subtitle.
  - Wired `SpringModal` portal (`document.body`) into server modals; removed dead `HeroThreeCanvas`, `lib/i18n.tsx` (`I18nProvider`), and unused `gsap` dependency.
  - Updated unit test suite (including `tests/security-perf.test.ts` — 55/55 passing), rewrote Playwright E2E suite for `v2.6.0`, and aligned `README.md`, `USER_GUIDE.md`, `DEPLOY_DEBIAN.md`, and SVG banners.
- *(Previously draft `v2.6.0`; `services/game-dock` stayed `2.0.0`.)*

## v2.2.3 (2026-12-30) — Alignment, Shimmer Skeletons & Modal Portal Fix

- **UI Alignment & Shimmer Loading States:**
  - Aligned Tag Finder baselines in `TagFinderBar.tsx` and added `.shimmer` loading skeletons for Tag Finder and `/vote/[code]` (`570d767`).
  - Added `.shimmer` loading states for KPI stats on `/` and `/status`, and removed the `Manage Family` hover scramble (`8eaf883`).
- **Motion & Copy Refinements:**
  - Animated every `SpringRollNumber` digit independently with explicit `em` height and double `requestAnimationFrame` strips, and updated hero taglines (`112784f`, `0d958d3`).
- **Modal Stacking Fix (`d6e6b4c`, post-tag):**
  - Removed the permanent `transform` on `.route-enter` (`transform: none` + `backwards` fill mode) and portaled `SpringModal` to `document.body` so modals always render above transformed route containers.
- *(Previously `v2.5.1`.)*

## v2.2.2 (2026-12-30) — Floating Navbar & Motion Components

- **Floating Navbar & Motion Primitives:**
  - Redesigned `Navbar.tsx` as a floating pill navbar and added `SpringRollNumber`, `DecryptedText`, and `ColorSwipeHeading` motion primitives across `/`, `/discover`, `/free`, `/login`, `/status`, and `/servers` (`96c05ba`).
- **Removed `/settings` Page:**
  - Deleted `src/app/settings/page.tsx` and `src/app/settings/loading.tsx`; runtime defaults remain headless via `.env`, SQLite `app_settings`, and the Admin PIN-gated `/api/app-settings` endpoint (`96c05ba`).
- **UI & Auth Fixes:**
  - Normalized badge/pill vertical alignment and Navbar Thai text line-height (`84287cb`).
  - Upserted `accounts` before `users` inside the Steam OpenID 2.0 callback transaction to satisfy foreign key constraints on first login (`311dfc6`).
- *(Previously `v2.5.0`.)*

## v2.2.1 (2026-12-29) — Font Restore & Smooth Tab Transitions

- **Typography & Visual Polish:**
  - Restored self-hosted variable **Space Grotesk** and **Plus Jakarta Sans** `.woff2` fonts, added colorful telemetry bars, and smoothed GPU tab sliding across `Navbar`, `/discover`, `/status`, and `/servers` (`fb9cbb8`).
  - Switched page wrappers to `min-h-[calc(100dvh-4rem)]` so the navbar no longer adds extra scroll (`6598081`).
  - Aligned `README.md`, light/dark SVG banners, logos, and app icon with the Cobalt/Amber theme (`c90ca05`, `2026-12-30`).
- *(Previously `v2.4.1`.)*

## v2.2.0 (2026-12-29) — Steam Cobalt/Amber Theme & Aurora Backdrop

- **Steam Cobalt & Crisp Amber Accent System:**
  - Added `--accent` (`#3b82f6` Steam Cobalt) and `--highlight` (`#f59e0b` Crisp Amber) tokens on top of the Matte Carbon Dark / Crisp Paper Light palette.
  - Applied Cobalt primary CTAs, active filter pills, and telemetry bars with Amber highlights on `HOST`, `Ready`, and warning badges across all pages.
- **Aurora Spotlight Backdrop & Framer Motion:**
  - Installed `framer-motion@15.0.3` (removed unused `three` & `@types/three`).
  - Upgraded `MeshGradientBackdrop` with a subtle spotlight dot grid and slow GPU-only Cobalt/Amber aurora drift (`prefers-reduced-motion` safe).
  - Added `MotionPrimitives.tsx` (`FlowSlide`, `SpringModal`, `PressCard`, `FadeIn`), `TopRouteProgress.tsx` (2px Cobalt route bar), `MotionShell.tsx` (`<MotionConfig reducedMotion="user">`), and `src/app/template.tsx` (220ms route enter).
  - Added sliding `layoutId` pills on `Navbar`, Library Row/Grid toggle, Discover tabs, and Server Wizard stepper; spring modal & directional step transitions in `ServerFormModal`; `.shimmer` matched skeletons across all 10 `loading.tsx` routes.
- *(Previously `v2.4.0`.)*

## v2.1.0 (2026-12-29) — Steam-Only Auth & Guest Quick View

- **Steam-Only Auth & 1-Click UX:**
  - Removed username/password authentication completely (deleted `/api/auth/login`, `/api/auth/register`, `/api/auth/steam/link`, `/api/auth/steam/unlink`).
  - Added direct Steam OpenID 2.0 sign-in (`GET /api/auth/steam/login` → `/api/auth/steam/callback`): first Steam user automatically becomes **`Host`** (creates Family, syncs games); pre-added SteamIDs auto-join as **`Member`**; unknown Steam accounts sign in as **`Pending`** with a **Copy SteamID64** waiting screen on `/` and `/profile`.
  - Added **Guest Quick View** (`POST /api/auth/guest`): family members can view the shared library read-only via SteamID64 / profile URL / vanity using an HMAC-signed `sd_guest_session` cookie (cannot wake servers or access Host settings).
- **Host Family Management & Steam Friends Picker:**
  - Added `GET /api/steam/friends` (Host only) + 3-method **Add Family Members** panel on `/profile` (**Steam Friends Picker** with search & multi-select, **Paste SteamID64 / Profile URL** multi-line box, and collapsible **Steam Family JWT Token**).
  - Removing a member removes them from the family, drops their ownership from `games` (deleting unowned rows), and revokes Guest access immediately.
  - Updated `GET /api/games` to union `family_members` and `accounts` so Host-added accounts appear even before signing in.
- **PIN-Only `/servers` Separation:**
  - `isRequestAdminAuthenticated()` / `requireAdminAuth()` now strictly check `ADMIN_PIN` (`sd_admin_session`) — Steam login alone no longer unlocks `/servers`.
  - `Settings` link in `Navbar` is shown strictly to the `Host`, with clear `HOST` / `MEMBER` / `GUEST` / `PENDING` badges.
- *(Previously `v2.3.0`.)*

## v2.0.2 (2026-12-29) — Matte Theme, Self-Hosted Fonts & Core Keeper Mod Compat

- **Matte Anti-AI-Slop Theme & Self-Hosted Fonts:**
  - Replaced indigo-to-emerald rainbow gradients, glowing purple/cyan blobs, and blurred glass cards with a crisp **Matte Carbon Dark** (`#0a0b0e` / `#111318` / `#171a21` / `#252a34` / `#f0f2f5`) and **Crisp Paper Light** (`#f8f9fb` / `#ffffff` / `#e2e5ea` / `#0f1115`) design system across all pages and components.
  - Self-hosted variable **Inter** (`48,444` bytes) and **JetBrains Mono** (`40,404` bytes) `.woff2` fonts in `/public/fonts/`, removed external Google Fonts CDN `<link>` tags, tightened CSP (`style-src`/`font-src` `'self'`), and fixed `Dockerfile` runner stage to copy `/app/public ./public` — ensuring identical rendering across Windows Edge and macOS Brave.
  - Flattened `MeshGradientBackdrop` to a subtle monochrome hairline dot grid and disabled `HeroThreeCanvas` (zero GPU/CPU overhead).
  - Fixed missing quotes in `THEME_INIT_SCRIPT` inside `layout.tsx` so light/dark preference persists cleanly across reloads.
  - Complete desktop split-screen editorial redesign of `/login` (`Sign In` | `Create Account`).
- **Public-Only IP Enforcement & LAN Removal:**
  - Added `isPublicAddress()` helper in `src/lib/utils.ts` (rejecting empty, localhost, loopback, RFC1918, link-local, CGNAT/Tailscale, `.local`, and private IPv6 ranges).
  - Removed the `Public | LAN` toggle, `lanIp`, `DEFAULT_LAN_IP`, and `defaultLanIp` from active APIs, UI, config, and settings. Private IPs (e.g. `192.168.1.55`) are never displayed as `PUBLIC ADDRESS`.
  - When no public address is configured for Core Keeper, `/status` and `/servers` cards cleanly show **`DIRECT JOIN` — `Join via Session Game ID (no IP required)`**.
  - Deduplicated version labels (`Core Keeper · latest` instead of `Core Keeper · latest latest`).
- **Upgraded Core Keeper `mod.io` Compatibility Picker:**
  - Upgraded `POST /api/servers/mods/modio` to analyze `side` (`server-ready` / `both` / `client-only` / `unknown`), `versionMatch` (`compatible` / `outdated` / `unknown`), `detectedGameVersion`, `sideReason`, `versionReason`, `requiresCoreLib`, and `updatedAt` against the selected server version (`1.3.1.3` default).
  - Added instant compatibility filter pills (`All` | `Server-Ready` | `Server + Client` | `Hide Client-Only` | `Version Match`), color-coded mod badges, and a warning callout above Selected Mods when any chosen mod is `client-only` or `outdated`.
- *(Previously `v2.2.0`.)*

## v2.0.1 (2026-12-29) — English-Only Cleanup & /status Polish

- **English-Only UI & Navigation Polish:**
  - Standardized the entire app to English-only (zero Thai text strings across `src/`; removed the `TH/EN` navbar toggle and simplified `i18n.tsx`).
  - Renamed `Sync` to **`Settings`** in `Navbar` and hid `/settings` when logged out.
  - Standardized `CustomSelect.tsx` (`h-10`, `pl-3.5 pr-10`, vertically centered chevron) and replaced **all** raw `<select>` tags across the app (`ServerFormModal`, `/free`) with `<CustomSelect>`, aligning inputs/buttons to `h-10` with `min-w-0 overflow-hidden truncate` safety.
- **Simplified Auth, Family Roster & Auto-Synced Steam Linking:**
  - Simplified registration (`/login` & `POST /api/auth/register`) to **`username` + `password`** only (`displayName` defaults to `username`, auto-logs in; removed invite code & family selector from signup).
  - Steam OpenID 2.0 callback now updates `users.display_name` to the Steam persona name and immediately **auto-syncs owned games** (`syncSingleSteamAccount()`, merging ownership across family members).
  - Added `POST /api/steam/sync-me` and a **Sync My Games** button on `/profile`.
  - Simplified Family management so Host adds registered friends by **`@username`** (removed invite code UI and manual SteamID64 form).
  - **Login-Gated & Family-Scoped Library (`/`, `GET /api/games`):** unauthenticated visitors see a clean **Sign In to View Your Family Library** card with zero leaked games; logged-in users see only games owned by themselves or their Family members.
  - Clean slate DB reset (preserving `hosted_servers` & Core Keeper save `yland`).
- **Redesigned `/status` & Simplified Server Creation:**
  - Full `/status` redesign with live `X / Y ONLINE` badge, `Public | LAN` toggle, 3-card KPI strip, elevated server cards with **Session Game ID** & **Address** copy cards, live Players / Memory / CPU telemetry bars from `GET /api/status` (removed Friend PIN clutter).
  - Removed Custom Templates (`CustomTemplateModal`, `/api/servers/templates/*`, legacy `FamilyUsersPanel.tsx`).
  - Streamlined `ServerFormModal` into a **3-step wizard** (`1. Name & Resources` → `2. World & Mods` → `3. Review & Deploy`) and cleaned `CatalogSection` to `Ready (Core Keeper)` and `Not Tuned Yet`.
- *(Previously `v2.1.0`.)*

## v2.0.0 (2026-12-29) — Families, Steam OpenID 2.0 & game-dock v2

- **Infrastructure & `game-dock` v2.0.0:**
  - Resized Proxmox CT 105 live (no reboot): **6144 MB RAM**, **2048 MB swap**, **48 GB rootfs**.
  - Added `queryProtocol: "core-keeper-logs"` (auto-used for Core Keeper) parsing `docker logs --tail 300 sd-<id>` for live player count and Game ID (~17–25ms, replacing slow 5s SSE stream reads).
  - Replaced `docker compose ps` with fast `docker inspect -f '{{.State.Running}}' sd-<id>`, reduced auto-sleep poll default from 5m to **60s** with countdown logging and pre-stop auto-backup.
  - Added `GET /api/overview` (5s cache, single batch `docker stats --no-stream`) reading accurate CT 105 LXC cgroup v2 RAM/swap and POSIX `df -Pk` free disk.
  - Added `stoppedIntentionally` tracking in `meta.json` so intentional stops and auto-sleep suppress false non-OOM exit `137` crash warnings (e.g. Core Keeper ECSManager SIGTERM exit).
- **Accounts, Families & Steam OpenID 2.0:**
  - Added DB migration `005_v20_families_and_steam_link` (`families`, `family_members`, `accounts.linked_user_id` / `is_verified` / `visibility_state`, performance indexes) with Option A auth-table cleanup preserving `games`, `tags`, `game_tags`, and `hosted_servers`.
  - Added open registration (`/login` Sign In | Create Account), 1-user-1-Family create/join/invite-code management, Head member controls, and Steam OpenID 2.0 linking (`GET /api/auth/steam/link`, `/callback`, `/unlink`) plus manual SteamID64 attach (`unverified` until OpenID verified).
  - Updated `Navbar` role badge (`HEAD` / `MEMBER` / `NO FAMILY`) and `/profile` management dashboard with compact member game row list.
- **Server Control Plane & Library UI Redesign:**
  - Switched `/servers` to single-call `GET /api/servers/overview` with one visibility-aware 20s poller, 4-meter Host Resource Guard (Real Host RAM, Reserved Limits, Swap, Disk), 2-zone server dashboard (Active vs Sleeping/Stopped), and `More Tools` dropdown.
  - Enlarged `ServerFormModal` to a 2-column **4-step Guided Wizard** (`max-w-5xl`) with live RAM/CPU guardrails, Core Keeper world settings, preserved mod.io picker, and live provisioning checklist.
  - Upgraded `/servers` cards with live Core Keeper Game ID copy badge, CPU/RAM/uptime bars, and auto-sleep countdown; upgraded `/library` default view to a rich **Row View** with thumbnails, review %, owners, and clickable tags.
  - Full **TH / EN** i18n and loading skeletons across Library, Servers, Discover, Free Games, Status, Game Details, Vote, Login, and Profile.
- **Performance & Tailscale Removal:**
  - Removed Tailscale from UI, APIs, config, and `docker-compose.yml` (only `Public (playit.gg / Domain)` and `LAN`; deprecated SQLite column untouched).
  - Added caching across `/api/status` (2.1ms), `/api/discover` (21.9ms cache hit), and `/api/wishlist/friends` (1.9ms cache hit).
  - Deleted dead `SpinWheel.tsx` and `/api/servers/mods/core-keeper` (Thunderstore) route; cleaned unused state from `/games/[appid]`.

## v1.0.0 (2026-12-29) — Auth, Family Users & Ownership View

### Added
- **Authentication & Family Accounts (`v1.0.0`)**:
  - Standard DB-backed authentication with salted `scrypt` password hashing (`timingSafeEqual`) and SHA-256 hashed opaque session tokens (`sd_user_session`, `HttpOnly`, `SameSite=Lax`, conditional `Secure`).
  - First-run **Create Host Account** bootstrap at `/login` (requires `SQUAD_DECK_ADMIN_PIN` when configured); closes public registration once a Host exists.
  - Family management panel in `/settings#family-users` (Host / Admin PIN gated): add/remove members, assign `host`/`member` roles, reset passwords (invalidates active sessions), map users 1-to-1 to synced `SteamID64` accounts, and designate the **Family Head (`isPrimary`)**.
  - Host logins seamlessly unlock all server management routes (`/servers`, `/api/servers/*`, `/api/app-settings`); any logged-in family user can wake sleeping servers.
- **Account Ownership & Profile View (`/profile`)**:
  - New `/profile` page displaying logged-in identity, **Family Head** Crown badge, all synced Steam family accounts with mapped users and owned game counts, and a searchable grid of games owned by the selected account.
  - Added **Who Owns This Game** card on `/games/[appid]` with Steam avatars, mapped user names, Crown/Head badge, and clear Steam Privacy guidance (`Private Game Details` vs Steam Family token).
  - Added `?owner=<steamId>` filter in `GET /api/games`, owner filter dropdown in Library, and compact owner names + Head crown indicator on library game cards.

## v0.9.4 (2026-12-29)

- **Free Games (`/free`):**
  - Strictly filtered GamerPower to quality paid games (`>= $5` value) on **Steam, Epic Games Store, and GOG** only — removed Itch.io, IndieGala, DLCs, demos, and shovelware.
- **Discover & Deals (`/discover`):**
  - Expanded live feed with **CheapShark top-rated Steam deals** (70%+ rating) alongside Steam Store Thailand specials & top sellers.
  - Added **Friends' Steam Wishlists** (`GET /api/wishlist/friends` via Valve `IWishlistService/GetWishlist/v1`) showing real wishlisted games across synced squad accounts.
- **Motion:**
  - Disabled mouse-tracking parallax globally (`MouseParallaxLayer` is now a clean static wrapper).
- **Servers (`/servers`):**
  - Redesigned `ServerFormModal` with cleaner surface hierarchy, **dead-center modal layout**, and a **floating Core Keeper Tips panel docked outside on the right**.
  - Added dedicated **Core Keeper World Settings** fields (`WORLD_NAME`, `WORLD_SEED`, `WORLD_MODE`, `SEASON`, `WORLD_INDEX`, `GAME_ID`, `DISCORD_WEBHOOK_URL`) synced directly to Docker env.
  - Added **Live Core Keeper Mods Browser** (`GET /api/servers/mods/core-keeper`) powered by Thunderstore.

## v0.9.3 (2026-12-29)

- **Free Games (`/free`):**
  - Added **GamerPower** (`platform=pc&type=game`) as a third live source alongside Epic Games Store TH and CheapShark (Steam, GOG, Humble, Fanatical, Epic, Itch.io, etc.) with deduplication.
- **Discover (`/discover`):**
  - Expanded the default unowned discovery pool using Steam Store `featuredcategories` (specials + top sellers in THB) so many more real games appear even before searching.
- **Servers (`/servers`):**
  - Focused the **Ready & Optimized** tab on **Core Keeper** first; all other templates moved to **More Templates**.
  - Fixed dark-mode tab hover contrast in `ServerFormModal` (invisible text bug) and widened modal layout.
  - Added inline **Core Keeper Quick Config & Tips** panel with Docker tag ↔ Steam compatibility notes, `WORLD_MODE` / `SEASON` cheat sheet, and mod.io/BepInEx note.
  - Added `docs/CORE_KEEPER_VERSIONS.md` documenting Core Keeper Docker tags, env vars, and an **Agent Batch-Update Procedure**.

## v0.9.2 (2026-12-29)

- **Steam Sync & Accounts (`/settings`):**
  - Single-mode switcher (`Squad Mode` recommended default, `Steam Family token` advanced) with full bilingual TH/EN step-by-step guides.
  - Removed Manual JSON/CSV import from the UI and tucked Demo/Mock seeding into a collapsed `Advanced` section.
  - Added `GET/PATCH/POST /api/steam/accounts`: shows synced SteamID64s with inline renaming, 1-click Copy, `Fill into Squad Mode`, and `Fetch Steam Names` (`GetPlayerSummaries/v2`).
  - Removed stale demo accounts from the local SQLite database.
- **Discover (`/discover`):**
  - Added debounced live Steam Store search (`storesearch` with TH pricing & discounts) alongside the existing tag-affinity recommender.
- **Library (`/`):**
  - Added `IntersectionObserver` infinite scroll auto-fetch when scrolling to the bottom of the library.
- **Navigation & Motion:**
  - Removed `/picker` from the top navigation bar to keep the navbar focused.
  - Smoothed `MouseParallaxLayer` lerp damping + mouse-leave reset and refined `.bento-card` hover elevation/glow transitions.
- **Home Server Deck (`/servers`):**
  - Split the catalog into **Ready & Optimized** (featuring **Core Keeper** first) vs **More Templates** tabs with TH/EN labels.
  - Added `GET /api/servers/catalog/info` to fetch live Docker Hub image tags/versions (e.g. `escaping/core-keeper-dedicated`) and display clickable version pills inside `ServerFormModal`.

## v0.9.0 2026-12-29

### Added
- **Schema Migration Runner (`src/db/index.ts`):** Added `schema_migrations` version table with ordered migrations (`001_initial_schema`, `002_hosted_server_ports`, `003_v09_settings_and_presets`) and automatic pre-migration `VACUUM INTO` DB snapshot.
- **Admin Audit Log Filter & CSV Export (`GET /api/servers/activity`):** Search/filter server activity logs and export CSV from `/servers`.
- **Content-Security-Policy Header (`next.config.ts`):** Pragmatic CSP header protecting browser clients while allowing Google Fonts, Steam CDN images, and Three.js.
- **Comprehensive Thai Guides (`docs/USER_GUIDE.md`, `docs/DEPLOY_DEBIAN.md`):** Full walkthrough for every page of the web app, Steam token setup, Debian deploy, Caddy HTTPS, `rclone` backup, and troubleshooting.
- **Scale & Feature Verification (`tests/v07-v09.test.ts`):** Tests migrations, CSP header, Workshop SSRF guard & parser, settings persistence, mod presets, clone/export/import, audit CSV, per-game history filter, and 1,000-game query benchmark.

## v0.8.0 2026-12-29

### Added
- **Debian Deployment Kit:** Added `scripts/deploy-check.sh` pre-flight check script, `deploy/Caddyfile.example` auto-HTTPS reverse proxy template, and optional `--profile backup` (`rclone`) off-box backup service in `docker-compose.yml`.
- **`game-dock` Pre-Flight Guards & Crash Telemetry (`services/game-dock/server.ts`):**
  - Exposes `freeDiskMb` on `/health` and blocks backups with `HTTP 507` when free disk falls below `GAME_DOCK_MIN_FREE_DISK_MB` (default `512`).
  - Inspects stopped containers for `OOMKilled` / non-zero `ExitCode` via `docker inspect` in `/status`.
- **Live Console SSE Streaming (`GET /api/servers/[id]/logs/stream`):** Real-time Server-Sent Events stream from `game-dock` (with automatic 3s polling fallback).
- **Server Clone & Config JSON Export/Import (`GET /api/servers/[id]/export`, `POST /api/servers/import`):** Portable non-secret JSON blueprints (passwords stripped) with automatic fresh port allocation on clone/import.

## v0.7.0 2026-12-29

### Added
- **In-App Settings Control Center (`/settings`, `GET/PATCH /api/app-settings`):** SQLite `app_settings` table for default LAN/Tailscale/Public address, Host RAM Guard, and default idle timeout without editing `.env`.
- **Game Detail Upgrades (`/games/[appid]`):** Added inline CheapShark **Check Deal** button and per-game **Play History** (`GET /api/history?appid=...`).
- **Mod Presets & Steam Workshop Collection Parser (`/api/servers/mods/presets`, `/api/servers/mods/workshop-parse`):** Save/apply reusable mod lists and extract Workshop IDs safely from `steamcommunity.com` collection URLs (SSRF-allowlisted).
- **Lightweight TH / EN Toggle (`src/lib/i18n.tsx`, `Navbar.tsx`):** Switch friend-facing navigation and `/status` UI between Thai and English (`localStorage`).

### Removed
- Removed **Game Night Scheduler & RSVP** (`GameNightScheduler.tsx`, `/api/schedule*`) per scope refinement.

## v0.6.0 2026-12-29

### Added
- **Live Container Stats (`GET /api/servers/[id]/stats`, `game-dock /stats`):** Displays live CPU %, RAM usage/limit, and container uptime on active `/servers` cards (10s cached).
- **1-Click Pull & Update Image (`action: "update"`, `game-dock /update`):** Creates a `pre-update` backup when enabled, runs `docker compose pull`, and recreates running containers safely under `withServerLock`.
- **Backup Download & Delete (`GET/DELETE /api/servers/[id]/backup/[filename]`):** Download `.tar.gz` archives to your computer or delete old snapshots with in-page confirmation.
- **SQLite App DB Backup (`GET /api/db/backup`):** Admin PIN-gated, WAL-safe `VACUUM INTO` snapshot download (`Backup DB` button on `/servers`).
- **Live Console Auto-Tail, Search & Download:** Added 3s auto-refresh toggle, client-side log filter, copy, and `.log` download inside the Console modal.
- **`steam://connect` Quick-Join & Booting State (`/status` & `/servers`):** Generates direct Steam connect links for Source/A2S games (Valheim, L4D2, CS2, ARK, Rust, Barotrauma, 7DTD), reports `booting` until the game port responds, and auto-polls `/status` every 5s while booting.
- **PWA Manifest & Icon (`src/app/manifest.ts`, `src/app/icon.svg`):** Makes Squad Deck installable on mobile/desktop home screens.
- **Auto-Enrich Queue Runner (`/`):** One-click `Auto-Enrich All` runner with polite 1.2s delay, progress bar, and stop button.
- **Security & Reliability:**
  - Deep `GET /api/health` verifying SQLite (`SELECT 1`) and cached `game-dock` reachability.
  - CSRF `assertSameOrigin()` check wired into `requireAdminAuth()` (mutating methods), `/api/auth/admin`, `/api/auth/friend`, and `/api/status/[id]/wake`.
  - Optional `GAME_DOCK_BACKUP_HOUR` (0–23) schedule window in `docker-compose.yml` & `game-dock`.
  - Automated live HTTP integration test for `services/game-dock/server.ts` in `tests/v06-features.test.ts`.

## v0.5.0 2026-12-29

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

## v0.4.0 2026-12-29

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

## v0.3.0 2026-12-29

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

## v0.2.0 2026-12-29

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

## v0.1.0 2026-12-29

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
