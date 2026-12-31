# Squad Deck — คู่มือติดตั้งและดูแลบน Debian Home Server (`v2.4.0`)

## 1. สถาปัตยกรรม (2 Services + Optional Profiles)

1. **`squad-deck` (Next.js 15 + Bun + SQLite WAL):**
   - รันบนพอร์ต `3080` → **ไม่ mount `/var/run/docker.sock`** เพื่อแยกหน้าผู้ใช้ (`/`, `/status`, `/vote`, `/free`) ออกจากสิทธิ์ Docker
   - แยกสิทธิ์ชัดเจนระหว่าง **Steam OpenID 2.0** (`HOST` / `MEMBER` / `PENDING`), **Guest Quick View** (read-only), และ **PIN-only `/servers`** (`SQUAD_DECK_ADMIN_PIN`)
   - ไม่มีหน้า `/settings` แล้ว (ถอดออกใน `v2.2.2`) — ค่า runtime defaults ตั้งผ่าน `.env`, ตาราง SQLite `app_settings`, หรือ Admin PIN-gated `GET/PATCH /api/app-settings`
2. **`game-dock` (`v2.1.0`, `--profile host`, เครือข่ายภายใน `squad-internal`):**
   - ตัวคุม Docker ผ่าน `Bearer GAME_DOCK_AGENT_TOKEN` (`timingSafeEqual`)
   - Auto-sleep daemon (poll ทุก **60 วินาที**, ปิดหลังว่าง 15 นาที, ใช้ `mc-slp` / `A2S_INFO` ยิงผ่าน `host.docker.internal` และ `core-keeper-logs` สำหรับ Core Keeper)
   - `GET /api/overview` (cache 5s, batch `docker stats --no-stream`) อ่านค่า cgroup v2 RAM/swap และพื้นที่ดิสก์จริง
   - ติดตาม `stoppedIntentionally` ใน `meta.json` เพื่อไม่แจ้งเตือน false crash (เช่น exit `137`) ตอนหยุดหรือ auto-sleep ปกติ
   - Daily auto-backup (ตั้งชั่วโมงได้ด้วย `GAME_DOCK_BACKUP_HOUR`) + pre-stop/pre-update/pre-restore snapshot
3. **`playit` (`--profile tunnel`, optional):** สำหรับเปิดให้เพื่อนเข้าผ่าน CGNAT โดยไม่ตั้ง Tailscale
4. **`backup-sync` (`--profile backup`, optional):** ซิงก์โฟลเดอร์ backup + `data/` ออกนอกเครื่องด้วย `rclone`

---

## 2. สเปกเครื่องแนะนำ

| Tier | CPU | RAM | Storage | เหมาะกับ |
|---|---|---|---|---|
| **Starter** | 4c / 8t | **16 GB** | 256 GB NVMe | `squad-deck` + 1 เซิร์ฟเวอร์เบา/กลาง (เช่น Core Keeper, Minecraft, Valheim) |
| **Recommended** | 6–8 cores | **32 GB** | 512 GB–1 TB NVMe | `squad-deck` + Palworld/Satisfactory หรือ 2–3 เซิร์ฟเวอร์พร้อมกัน |
| **Heavy** | 8+ cores | **64 GB** | 1–2 TB NVMe | หลายเซิร์ฟเวอร์ลงม็อดพร้อมกัน |

> แนะนำต่อ **Gigabit LAN** (หลีกเลี่ยง Wi-Fi) และเผื่อ RAM อย่างน้อย **2–4 GB** ให้ OS / Docker

---

## 3. ขั้นตอน Deploy บน Debian

```bash
git clone https://github.com/mayoyooyo/squad-deck.git
cd squad-deck
cp .env.example .env
# แก้ค่า .env ให้ครบ (ดูตารางด้านล่าง)
./scripts/deploy-check.sh
GAME_DOCK_AGENT_URL=http://game-dock:4090 docker compose --profile host up -d --build
```

เปิดใช้งานเพิ่มเติมตามต้องการ:

```bash
# เปิด playit.gg tunnel ด้วย
PLAYIT_SECRET=xxx GAME_DOCK_AGENT_URL=http://game-dock:4090 docker compose --profile host --profile tunnel up -d --build

# เปิด rclone off-box backup ด้วย (ต้องมี rclone.conf)
RCLONE_DEST=remote:squad-deck-backups docker compose --profile host --profile backup up -d
```

เช็กสถานะ:

```bash
curl http://localhost:3080/api/health
# คาดหวัง: {"ok":true,"name":"Squad Deck","version":"2.4.0","db":"ok","gameDock":"ok"}
```

---

## 4. ตัวแปร `.env` สำคัญ

| Variable | คำอธิบาย |
|---|---|
| `APP_PUBLIC_URL` | Public URL ของเว็บ (ใช้สร้าง callback URL ของ Steam OpenID 2.0) |
| `SQUAD_DECK_PUBLIC_ADDR` | Public address / playit.gg host สำหรับแสดงบน `/status` (ต้องเป็น public IP/domain เท่านั้น — private/LAN IP จะถูกกรองออกโดย `isPublicAddress()`) |
| `SQUAD_DECK_ADMIN_PIN` | **บังคับใน production** ป้องกัน `/servers`, `/api/servers*`, `/api/app-settings` และ `/api/db/backup` (PIN-only — Steam login ไม่ปลดล็อก) |
| `SQUAD_DECK_FRIEND_PIN` | PIN แยกสำหรับเพื่อนกด Wake ใน `/status` |
| `SQUAD_DECK_SESSION_SECRET` | Secret เสริมสำหรับเซ็น HMAC session cookie (`sd_user_session`, `sd_guest_session`, `sd_admin_session`) |
| `GAME_DOCK_AGENT_URL` | `http://game-dock:4090` (เว้นว่าง = Local Preview mode) |
| `GAME_DOCK_AGENT_TOKEN` | Token ลับที่ใช้ยืนยันตัวระหว่าง `squad-deck` ↔ `game-dock` |
| `SQUAD_DECK_SRV_ROOT` | พาธจริงบน Debian host สำหรับเก็บไฟล์โลก & backup (เช่น `/srv/squad-deck`) |
| `SQUAD_DECK_HOST_RAM_MB` | RAM เครื่อง host (MB) สำหรับ Host RAM Guard (`docker-compose.yml` default `16384`) |
| `SQUAD_DECK_HOST_RAM_RESERVE_MB` | RAM ที่กันไว้ให้ OS (`docker-compose.yml` default `2048`) |
| `GAME_DOCK_POLL_INTERVAL_MS` | รอบเช็ก auto-sleep (default `60000` ms = 60 วินาที) |
| `GAME_DOCK_BACKUP_HOUR` | ชั่วโมงรัน auto-backup (`0`–`23`, เว้นว่าง = ครบทุก 24 ชม.) |
| `GAME_DOCK_MIN_FREE_DISK_MB` | พื้นที่ดิสก์ขั้นต่ำก่อนยอมทำ backup (default `512`) |
| `STEAM_WEB_API_KEY` | Optional สำหรับ Steam Friends Picker ใน `/profile` และ public profile sync |

---

## 5. Security `.env` Checklist (ก่อนเปิดใช้งานจริง)

- `SQUAD_DECK_SESSION_SECRET` ยาวอย่างน้อย **32 ตัวอักษร** (สร้างด้วย `openssl rand -hex 32`)
- `SQUAD_DECK_ADMIN_PIN` (หรือ `ADMIN_PIN`) **ห้ามเว้นว่าง** และ **ห้ามใช้ค่า default `"123456"`**
- ตั้ง `GAME_DOCK_AGENT_TOKEN` ให้ตรงกันทั้งสองฝั่งเมื่อตั้ง `GAME_DOCK_AGENT_URL`
- รัน `./scripts/deploy-check.sh` ทุกครั้งก่อน `docker compose up` — สคริปต์จะ fail (`exit 1`) หากค่าความปลอดภัยด้านบนไม่ครบ

## 6. เครือข่าย, Public-Only IP & Core Keeper Direct Join

- **HTTPS หน้าเว็บ (Caddy):** ดูตัวอย่างใน `deploy/Caddyfile.example` — Caddy จัดการ HTTPS ให้ Web UI, API และ SSE เท่านั้น (traffic เกม UDP/TCP ไม่ผ่าน Cloudflare Tunnel เพราะไม่ส่ง raw UDP เกม)
- **Public-Only IP:** `squad-deck` ใช้ `isPublicAddress()` กรองที่อยู่ private / RFC1918 / loopback / link-local / CGNAT / Tailscale ออกเสมอ เพื่อป้องกันการรั่วไหลของ LAN IP บน `/status`
- **Core Keeper Direct Join:** ไม่จำเป็นต้องเปิด public IP หรือ port forward — `game-dock` อ่าน Session Game ID จาก `docker logs` แล้วแสดงปุ่ม Copy บน `/status` และ `/servers` ทันที
- **Core Keeper `mod.io` Compatibility Picker:** ตอนสร้าง/แก้ไขเซิร์ฟเวอร์ใน `/servers` ระบบตรวจจับความเข้ากันได้ของม็อด (`server-ready` / `both` / `client-only` / `versionMatch`) เทียบกับเวอร์ชันเซิร์ฟเวอร์ที่เลือกให้อัตโนมัติ
- **เกมที่ใช้ IP ผ่าน CGNAT:** ใช้ **Tailscale** หรือ **playit.gg** (`--profile tunnel`)

---

## 7. การอัปเกรด & กู้คืน (Disaster Recovery)

### อัปเกรดเวอร์ชัน

```bash
# ก่อนอัปเกรด กดปุ่ม Backup DB ใน /servers เก็บไว้ 1 ไฟล์เสมอ
git pull
docker compose --profile host up -d --build
```

SQLite จะรัน `schema_migrations` และสร้างไฟล์สำรอง `*.pre-migrate-*.bak` อัตโนมัติทุกครั้งที่มี migration ใหม่

### กู้คืนข้อมูลจากศูนย์

1. วางไฟล์ `squad-deck.db` กลับที่ `./data/squad-deck.db`
2. วางไฟล์ world `.tar.gz` กลับที่ `${SQUAD_DECK_SRV_ROOT}/backups/<server-id>/`
3. สั่ง `docker compose --profile host up -d --build`
4. เข้า `/servers` → ปลดล็อก Admin PIN → เปิด Backups → กด **Restore**

---

## 8. Troubleshooting ยอดฮิต

- **`/api/health` ขึ้น `gameDock: "unreachable"`:** เช็กว่าเปิด `--profile host` แล้วและ `GAME_DOCK_AGENT_URL=http://game-dock:4090` ตรงกับ `GAME_DOCK_AGENT_TOKEN`
- **ล็อกอิน Steam แล้วแต่เข้า `/servers` ไม่ได้:** เป็นพฤติกรรมปกติ — `/servers` ใช้ **PIN-only gate** (`SQUAD_DECK_ADMIN_PIN`) แยกจาก Steam OpenID 2.0
- **ต้องการแก้ค่า default ที่เคยอยู่ใน `/settings`:** ใช้ `.env` หรือส่ง `PATCH /api/app-settings` พร้อม Admin session cookie
- **ไม่เห็น IP บน `/status`:** ตรวจสอบว่า `SQUAD_DECK_PUBLIC_ADDR` เป็น public IP หรือ domain (ไม่ใช่ `192.168.x.x` / `10.x.x.x` / `100.64.x.x`) สำหรับ Core Keeper ให้ใช้ **Direct Join** ผ่าน Session Game ID ได้เลย
- **Auto-Sleep ไม่ปิดหรือปิดผิดเวลา:** เช็ก `GAME_DOCK_PROBE_HOST=host.docker.internal` และดู `extra_hosts` ใน `docker-compose.yml`
- **เซิร์ฟเวอร์เกมมองไม่เห็นไฟล์ save หลัง restart:** เช็ก `SQUAD_DECK_SRV_ROOT` บน host ต้องตรงกับ `GAME_DOCK_HOST_DATA_ROOT`
- **HTTP 507 ตอน backup:** พื้นที่ดิสก์ว่างต่ำกว่า `GAME_DOCK_MIN_FREE_DISK_MB` → ลบ backup เก่าใน `/servers` หรือเพิ่มพื้นที่ดิสก์
- **Steam Family sync error:** `webapi_token` หมดอายุเร็ว → เปิด `https://store.steampowered.com/pointssummary/ajaxgetasyncconfig` เพื่อก๊อปปี้ค่าใหม่มาซิงก์ในแผง Steam Family JWT Token บน `/profile`
