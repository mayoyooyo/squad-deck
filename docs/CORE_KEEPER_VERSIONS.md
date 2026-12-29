# Core Keeper Dedicated Server — Version Matrix & Config Guide

> **Last Updated:** 2026-12-29  
> **Docker Image:** `escaping/core-keeper-dedicated`  
> **Steam AppID:** `1621690` (Game) / `1963720` (Dedicated Server)  
> **Default Port:** `27015/udp` (or join directly via **Game ID** without port forwarding)

---

## 1. Docker Image Tag ↔ Steam Game Version Notes

> Note: `escaping/core-keeper-dedicated` tags (`v2.8.x`, `v2.7.x`, etc.) are **Docker image wrapper releases**, not the Core Keeper game version itself. On container start, SteamCMD downloads the **current Steam Dedicated Server build** unless pinned. Check image release notes on GitHub/Docker Hub before pinning an older wrapper tag.

| Docker Tag | Wrapper Generation | Recommended Use | Key Notes |
|---|---|---|---|
| `latest` | Current stable (`v2.x`) | **Recommended (default)** | Always matches latest Steam Dedicated Server build + latest entrypoint fixes |
| `v2.8.1` | `v2.8` series | Stable pinned | Latest `v2.8.x` wrapper build (SteamCMD auto-pulls compatible server files) |
| `v2.8.0` | `v2.8` series | Fallback | Initial `v2.8` wrapper release |
| `v2.7.2` | `v2.7` series | Legacy fallback | Use only if an update in `v2.8.x` introduces an image regression |
| `v2.6.0` | `v2.6` series | Legacy | Older wrapper series |

### Important Compatibility Rule
- All players on Steam must run the **same Core Keeper game version** as the dedicated server downloaded by SteamCMD.
- When Steam pushes a **game patch**, simply **restart** or **Pull & Update Image** in `/servers` so SteamCMD updates the server files to match Steam.
- **Mods / Modpacks:** Core Keeper uses **mod.io** / **BepInEx** (NOT Modrinth). Automatic Modrinth fetching is for Minecraft only. To run mods on Core Keeper dedicated server, verify each mod supports the current Core Keeper patch first.

---

## 2. Environment Variables Reference (`escaping/core-keeper-dedicated`)

| Env Var | Default | Values / Notes |
|---|---|---|
| `WORLD_INDEX` | `0` | World save slot index (`0`–`2`) |
| `WORLD_NAME` | `Core Keeper Server` | Display name of the world |
| `WORLD_SEED` | *(random)* | Numeric seed (applies only when creating a **new** world) |
| `WORLD_MODE` | `0` | `0` = Normal, `1` = Hard, `2` = Creative, `4` = Casual |
| `GAME_ID` | *(auto)* | Custom Game ID (must be 28 alphanumeric chars, usually leave empty to auto-generate) |
| `MAX_PLAYERS` | `8` | Max concurrent players |
| `SEASON` | *(auto)* | `0` = None, `1` = Easter, `2` = Halloween, `3` = Christmas, `4` = Valentine, `5` = Anniversary, `6` = CherryBlossom, `7` = LunarNewYear |
| `SERVER_IP` | *(auto)* | Optional bind IP override |
| `SERVER_PORT` | `27015` | UDP port (`27015` default) |
| `DISCORD_WEBHOOK_URL` | *(empty)* | Optional Discord webhook URL to announce server status / Game ID |

---

## 3. Agent Batch-Update Procedure (Future Maintenance)

When an AI agent is asked to **batch-update Core Keeper versions & tips** in the future:

1. **Fetch latest Docker Hub tags:**
   ```bash
   curl -sS "https://hub.docker.com/v2/repositories/escaping/core-keeper-dedicated/tags?page_size=12&ordering=last_updated"
   ```
2. **Fetch latest release notes from GitHub (`escaping/core-keeper-dedicated`)** and **Steam News for AppID `1621690`:**
   ```bash
   curl -sS "https://api.github.com/repos/escaping/core-keeper-dedicated/releases?per_page=5"
   curl -sS "https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/?appid=1621690&count=5"
   ```
3. **Update BOTH files together in one commit:**
   - `docs/CORE_KEEPER_VERSIONS.md` (add new tag rows + Steam patch notes summary + update `Last Updated` date)
   - `src/features/servers/ServerFormModal.tsx` (update the `CORE_KEEPER_TIPS` matrix if a new major wrapper tag or game patch milestone ships)
4. **Verify & Deploy:**
   - Bump patch version (`+.1`) in `package.json`, `src/lib/config.ts`, `ServersWorkspace.tsx`, `CHANGELOG.md`
   - Run `docker compose --profile host up -d --build squad-deck`
   - Check `/api/health` and `/api/servers/catalog/info?id=core-keeper`
