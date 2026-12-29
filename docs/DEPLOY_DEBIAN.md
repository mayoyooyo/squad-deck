# Squad Deck — คู่มือติดตั้งและดูแลบน Debian Home Server (`v0.9.0`)

## 1. สถาปัตยกรรม (2 Services + Optional Profiles)

1. **`squad-deck` (Next.js 15 + Bun + SQLite WAL):**
   - รันบนพอร์ต `3080` → **ไม่ mount `/var/run/docker.sock`** เพื่อแยกหน้าเพื่อนใช้ (`/vote`, `/status`, `/free`) ออกจากสิทธิ์ Docker
2. **`game-dock` (`--profile host`, เครือข่ายภายใน `squad-internal`):**
   - ตัวคุม Docker ผ่าน `Bearer GAME_DOCK_AGENT_TOKEN` (`timingSafeEqual`)
   - Auto-sleep daemon (poll ทุก 5 นาที, ปิดหลังว่าง 15 นาที, ใช้ `mc-slp` / `A2S_INFO` ยิงผ่าน `host.docker.internal`)
   - Daily auto-backup (ตั้งชั่วโมงได้ด้วย `GAME_DOCK_BACKUP_HOUR`) + pre-stop/pre-update/pre-restore snapshot
3. **`playit` (`--profile tunnel`, optional):** สำหรับเปิดให้เพื่อนเข้าผ่าน CGNAT โดยไม่ตั้ง Tailscale
4. **`backup-sync` (`--profile backup`, optional):** ซิงก์โฟลเดอร์ backup + `data/` ออกนอกเครื่องด้วย `rclone`

---

## 2. สเปกเครื่องแนะนำ

| Tier | CPU | RAM | Storage | เหมาะกับ |
|---|---|---|---|---|
| **Starter** | 4c / 8t | **16 GB** | 256 GB NVMe | `squad-deck` + 1 เซิร์ฟเวอร์เบา/กลาง |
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
# คาดหวัง: {"ok":true,"name":"Squad Deck","version":"0.9.0","db":"ok","gameDock":"ok"}
```

---

## 4. ตัวแปร `.env` สำคัญ

| Variable | คำอธิบาย |
|---|---|
| `SQUAD_DECK_ADMIN_PIN` | **บังคับใน production** ป้องกัน `/servers` และ `/api/servers*` |
| `SQUAD_DECK_FRIEND_PIN` | PIN แยกสำหรับเพื่อนกด Wake ใน `/status` |
| `SQUAD_DECK_SESSION_SECRET` | Secret เสริมสำหรับเซ็น HMAC session cookie |
| `GAME_DOCK_AGENT_URL` | `http://game-dock:4090` (เว้นว่าง = Local Preview mode) |
| `GAME_DOCK_AGENT_TOKEN` | Token ลับที่ใช้ยืนยันตัวระหว่าง `squad-deck` ↔ `game-dock` |
| `SQUAD_DECK_SRV_ROOT` | พาธจริงบน Debian host สำหรับเก็บไฟล์โลก & backup (เช่น `/srv/squad-deck`) |
| `SQUAD_DECK_HOST_RAM_MB` | RAM เครื่อง host (MB) สำหรับ Host RAM Guard |
| `SQUAD_DECK_HOST_RAM_RESERVE_MB` | RAM ที่กันไว้ให้ OS (default `2048`) |
| `GAME_DOCK_BACKUP_HOUR` | ชั่วโมงรัน auto-backup (`0`–`23`, เว้นว่าง = ครบทุก 24 ชม.) |
| `GAME_DOCK_MIN_FREE_DISK_MB` | พื้นที่ดิสก์ขั้นต่ำก่อนยอมทำ backup (default `512`) |

---

## 5. HTTPS ด้วย Caddy (หน้าเว็บเท่านั้น)

ดูตัวอย่างใน `deploy/Caddyfile.example` — Caddy จัดการ HTTPS ให้ Web UI, API และ SSE เท่านั้น (traffic เกม UDP/TCP ใช้ **Tailscale** หรือ **playit.gg** เพราะ Cloudflare Tunnel ไม่ส่ง raw UDP เกม)

---

## 6. การอัปเกรด & กู้คืน (Disaster Recovery)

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
4. เข้า `/servers` → เปิด Backups → กด **Restore**

---

## 7. Troubleshooting ยอดฮิต

- **`/api/health` ขึ้น `gameDock: "unreachable"`:** เช็กว่าเปิด `--profile host` แล้วและ `GAME_DOCK_AGENT_URL=http://game-dock:4090` ตรงกับ `GAME_DOCK_AGENT_TOKEN`
- **Auto-Sleep ไม่ปิดหรือปิดผิดเวลา:** เช็ก `GAME_DOCK_PROBE_HOST=host.docker.internal` และดู `extra_hosts` ใน `docker-compose.yml`
- **เซิร์ฟเวอร์เกมมองไม่เห็นไฟล์ save หลัง restart:** เช็ก `SQUAD_DECK_SRV_ROOT` บน host ต้องตรงกับ `GAME_DOCK_HOST_DATA_ROOT`
- **เพื่อนเข้าผ่านเน็ตบ้านไม่ได้ (CGNAT):** ใช้ **Tailscale** (ฟรี เร็วสุด ping ต่ำ) หรือ **playit.gg** (`--profile tunnel`)
- **HTTP 507 ตอน backup:** พื้นที่ดิสก์ว่างต่ำกว่า `GAME_DOCK_MIN_FREE_DISK_MB` → ลบ backup เก่าใน `/servers` หรือเพิ่มพื้นที่ดิสก์
- **Steam Family sync error:** `webapi_token` หมดอายุเร็ว → เปิด `ajaxgetasyncconfig` เพื่อก๊อปปี้ค่าใหม่มาซิงก์อีกครั้ง
