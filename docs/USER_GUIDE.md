# Squad Deck — คู่มือการใช้งานเว็บ (`v0.9.0`)

คู่มือใช้งานครบทุกหน้าของ **Squad Deck (`Pick · Vote · Host`)** สำหรับทั้งเจ้าของเครื่อง (Host/Admin) และเพื่อนในแก๊ง

> กดปุ่ม **`TH` / `EN`** มุมขวาบนเพื่อสลับภาษาหน้าเพื่อนใช้ (`/status`, เมนู) และปุ่ม **พระอาทิตย์/พระจันทร์** เพื่อสลับ Dark / Light mode

---

## 1. เริ่มต้นครั้งแรก — เชื่อมคลัง Steam (`/settings`)

1. **Demo Mode (ลองเล่นทันที):** กด **Load Demo Library** เพื่อเติมเกมตัวอย่าง 14 เกมพร้อมแท็กและ Remote Play flag
2. **Steam Family Mode (แนะนำ):**
   - ล็อกอิน Steam บนเบราว์เซอร์ แล้วเปิด `https://store.steampowered.com/pointssummary/ajaxgetasyncconfig`
   - คัดลอกค่า `webapi_token` มาวางในช่อง **Steam Family Mode** แล้วกด **Sync Steam Family Library**
   - Token ใช้ในหน่วยความจำเท่านั้น ไม่ถูกบันทึกลง DB หรือ log
3. **Squad Mode (Public SteamID64s):** วาง SteamID64 ของเพื่อนทีละบรรทัดเพื่อรวมคลังและนับจำนวน copy (ต้องตั้ง `STEAM_WEB_API_KEY` หรือกรอกในหน้านี้)
4. **JSON / CSV Import:** วางไฟล์export หรือ CSV รูปแบบ `appid,name,copy_count,source`
5. **Home Server Defaults (SQLite):** หลังปลดล็อก Admin PIN ใน `/servers` แล้ว สามารถแก้ default LAN IP, Tailscale IP, Public/playit.gg address, Host RAM Guard และ default Auto-Sleep timer จากหน้านี้ได้โดยไม่ต้องแก้ `.env`

---

## 2. คลังเกมรวม (`/`)

- **กรองเกมเล่นได้จริงคืนนี้:**
  - เลือกจำนวนคน (`Playable by 2 / 3 / 4 / 6 Tonight`)
    - เกมที่มี **Remote Play Together** → 1 copy เล่นได้หลายคน
    - เกม **Online Co-op** ปกติ → ต้องมีจำนวน copy ≥ จำนวนคน
  - กด **Self-Hostable** เพื่อดูเฉพาะเกมที่มี template เปิดเซิร์ฟเวอร์ในบ้านได้
- **Tag Finder (ถ่วงน้ำหนัก):** คลิกแท็กเพื่อ Include (`AND` / `OR`) หรือ Exclude แท็กที่ไม่อยากเล่น
- **Enrichment Queue:** กด **Auto-Enrich All** เพื่อดึงหมวดหมู่ Remote Play และแท็ก SteamSpy อัตโนมัติแบบหน่วงเวลาสุภาพ (กดหยุดได้ตลอด)

---

## 3. หน้ารายละเอียดเกม (`/games/[appid]`)

- กด **Launch in Steam** (`steam://run/<appid>`) เพื่อเปิดเกมทันที
- กด **Host on Home Server** / **Manage Server** เพื่อกระโดดไปสร้างหรือจัดการเซิร์ฟเวอร์ของเกมนั้น
- บันทึก **Play Status**, **Session Length**, และ **Persistent Server/Mod Notes** (ข้อมูลนี้ไม่หายตอน resync Steam)
- กด **Check Deal** เพื่อเช็กราคาถูกสุดข้ามร้านผ่าน CheapShark
- ดู **Play History** ของเกมนั้นย้อนหลัง

---

## 4. ค้นหาเกมที่ยังไม่มี & Wishlist (`/discover`)

- **แท็บ Discover:** แนะนำเกมที่ *ยังไม่มีในคลัง Steam Family* โดยจับคู่จากแท็กยอดนิยมของแก๊ง พร้อมราคา THB และส่วนลด Steam
  - กด **Check cheapest store** เพื่อเช็กราคาถูกสุดข้ามร้าน (Steam / GOG / Humble / Fanatical / Epic) ผ่าน CheapShark
- **แท็บ 1-Copy Advisor:** ชี้เกม Online Co-op ที่มีแค่ 1 copy และไม่รองรับ Remote Play เผื่อเก็บไว้ซื้อเพิ่มช่วงลดราคา
- **แท็บ Squad Wishlist:** เก็บเกมที่อยากซื้อหรืออยากซื้อ copy ที่ 2

---

## 5. เรดาร์เกมฟรี (`/free`)

- ดึงเกมแจกฟรี 100% อัตโนมัติจาก **Epic Games Store (`TH`)** และ **CheapShark** (cache 6 ชั่วโมง, ไม่มีฟอร์มแจ้งเอง)
- แสดง badge `Owned on Steam` ถ้ามีในคลังแล้ว
- กรอกชื่อเล่นแล้วกด **I Claimed This** เพื่อติดตามว่าใครในแก๊งกดรับไปแล้วบ้าง

---

## 6. สุ่มเกม & ห้องโหวต (`/picker`, `/vote/[code]`)

- เลือก preset (`Remote Play Night`, `4-Player Online Co-op`, `Unplayed Gems`, `Full Library`)
- เปิด **Repeat Cooldown** เพื่อกันเกมที่เพิ่งเล่นไป 2 คืนล่าสุด
- ปรับ shortlist 3–8 เกม แล้วกดหมุนวงล้อ **GSAP Roulette** หรือกด **Open Squad Vote Room**
- ส่งลิงก์ `/vote/[code]` ให้เพื่อน (ไม่ต้องล็อกอิน แค่กรอกชื่อเล่นแล้วโหวต `Up` / `Meh` / `Veto`)
- กด **Log Tonight's Play** เมื่อได้เกมผู้ชนะ เพื่อให้ cooldown ทำงานในคืนถัดไป

---

## 7. หน้าสถานะ & ปลุกเซิร์ฟเวอร์สำหรับเพื่อน (`/status`)

- แชร์หน้านี้ให้เพื่อนได้อย่างปลอดภัย — **ไม่แสดงรหัสผ่าน, RCON, หรือ Compose YAML** และไม่สามารถแก้ไข/ปิด/ลบเซิร์ฟเวอร์ได้
- เลือกมุมมอง IP (`public`, `tailscale`, `lan`) → กด **Copy IP** หรือ **Copy Join Guide**
- ถ้าเซิร์ฟเวอร์หลับอยู่: กรอก **Friend Wake PIN** (`SQUAD_DECK_FRIEND_PIN`) → กด **Wake Server**
  - ระบบจะขึ้นสถานะ **`Booting...`** และ poll ทุก 5 วินาทีจนพอร์ตเกมพร้อมเข้าจริง
- เกม Valve / A2S (Valheim, L4D2, CS2, ARK, Rust, Barotrauma, 7DTD) จะมีปุ่ม **Join via Steam** (`steam://connect/...`) กดเข้าเกมได้ทันที

---

## 8. จัดการเซิร์ฟเวอร์สำหรับแอดมิน (`/servers`)

ต้องปลดล็อกด้วย **Admin PIN (`SQUAD_DECK_ADMIN_PIN`)** (ผิด 5 ครั้งล็อก 60 วินาที)

- **Create / Configure Server (4 แท็บ):**
  - **General:** เลือก template (17 เกมในตัว + Custom Docker Template), flavor, version preset (หรือ custom), RAM/CPU, port (กันชนอัตโนมัติ), auto-sleep (default 15 นาที)
  - **Gameplay & Backups:** MOTD, difficulty, gamemode, PvP, password, whitelist, auto-update, auto-backup, retention count, PUID/PGID
  - **Mods & Env:**
    - Minecraft: ค้นหาม็อดสดจาก **Modrinth** แล้วกด Add ได้เลย
    - เกม Steam Workshop: วางลิงก์ Collection แล้วกด **Extract IDs** เพื่อดึงรหัสม็อดอัตโนมัติ
    - บันทึก/เรียกใช้ **Mod Presets** ซ้ำได้ข้ามเซิร์ฟเวอร์
    - Custom Docker Env (`KEY=VALUE`) และ Join Pack URL
  - **Network:** กำหนด Tailscale / LAN / Public IP รายเซิร์ฟเวอร์
- **การทำงานบน Server Card:**
  - **Live Stats:** แสดง CPU %, RAM ใช้จริง/limit และ uptime เมื่อเซิร์ฟเวอร์กำลังรัน
  - **Update:** ดึง Docker image ล่าสุดพร้อมทำ `pre-update` backup อัตโนมัติ
  - **Console & Logs:** เปิด **Auto-tail** (สตรีม SSE สดเมื่อเชื่อม `game-dock`), filter คำ, copy/download `.log` และยิงคำสั่ง RCON
  - **Backups:** สร้าง snapshot, **Download `.tar.gz`**, **1-Click Restore** (มี `pre-restore` snapshot), และลบ backup เก่า
  - **Clone / Export JSON / Import JSON:** ก๊อปปี้ตั้งค่าเซิร์ฟเวอร์หรือย้ายเครื่องได้ง่าย (รหัสผ่านถูกตัดออกตอน export เสมอ)
- **Backup DB:** ดาวน์โหลดไฟล์ `squad-deck.db` แบบ WAL-safe (`VACUUM INTO`) จาก header ด้านบน
- **Audit Log Search & CSV:** ค้นหากิจกรรมย้อนหลังและกด export CSV ได้จากส่วน Recent Activity
