# Squad Deck — คู่มือการใช้งานเว็บ (`v2.6.0`)

คู่มือใช้งานครบทุกหน้าของ **Squad Deck** สำหรับเจ้าของเครื่อง (Host/Admin), สมาชิกใน Family, และ Guest

> หน้าเว็บใช้ **ภาษาอังกฤษ** ทั้งแอป กดปุ่ม **พระอาทิตย์/พระจันทร์** บน Floating Navbar เพื่อสลับ Dark / Light mode

---

## 1. เข้าสู่ระบบด้วย Steam OpenID 2.0 & Guest Quick View (`/login`, `/profile`)

1. **Steam OpenID 2.0 (แนะนำ):**
   - กด **Sign in with Steam** บน `/login` (ไม่มีระบบ username/password แล้ว)
   - ผู้ใช้คนแรกที่ล็อกอินจะได้สิทธิ์ **`HOST`** อัตโนมัติ พร้อมสร้าง Family และซิงก์คลังเกม
   - SteamID64 ที่ Host เพิ่มไว้ล่วงหน้าจะเข้าเป็น **`MEMBER`** ทันที
   - บัญชี Steam ที่ยังไม่อยู่ใน Family จะเข้าสถานะ **`PENDING`** พร้อมปุ่ม **Copy SteamID64** เพื่อส่งให้ Host กดรับ
2. **Guest Quick View (ดูคลังแบบอ่านอย่างเดียว):**
   - วาง `SteamID64`, ลิงก์โปรไฟล์ Steam, หรือ vanity name ในช่อง Guest Quick View บน `/login`
   - ได้สิทธิ์ **`GUEST`** แบบ read-only (`sd_guest_session`) — ดูคลังร่วมได้ แต่ปลุกเซิร์ฟเวอร์หรือจัดการ Family ไม่ได้
3. **จัดการ Family ใน `/profile` (Host เท่านั้น):**
   - เพิ่มเพื่อนได้ 3 วิธี: **Steam Friends Picker** (ค้นหา + เลือกหลายคน), วาง **SteamID64 / Profile URL** หลายบรรทัด, หรือเปิดแผง **Steam Family JWT Token** (พับเก็บได้)
   - กด **Sync My Games** เพื่อรีเฟรชคลังเกมส่วนตัวและ Family
   - การลบสมาชิกจะนำเกมที่ไม่มีใครอื่นถืออยู่ออกและตัดสิทธิ์ Guest ทันที

> **Runtime Defaults (ไม่มีหน้า `/settings` แล้ว):** หน้า `/settings` ถูกถอดออกใน `v2.5.0` ค่าเริ่มต้นของระบบ (default public address, Host RAM Guard, idle auto-sleep timeout) ตั้งค่าแบบ headless ผ่าน `.env`, ตาราง SQLite `app_settings`, หรือ Admin PIN-gated endpoint `GET/PATCH /api/app-settings`
>
> **สิทธิ์การแก้ไขข้อมูล (Member/Host Auth):** ตั้งแต่ `v2.6.0` endpoint ที่แก้ไขข้อมูล (`PATCH /api/games/[appid]`, `POST /api/history`, `POST/DELETE /api/wishlist`, `POST /api/free-games/claim`) ต้องล็อกอินด้วยสิทธิ์ **`MEMBER`** หรือ **`HOST`** เท่านั้น (Guest Quick View ดูได้อย่างเดียว) ส่วน `POST /api/steam/sync`, `POST /api/steam/import`, และ `POST /api/enrich` จำกัดเฉพาะ **`HOST`**

---

## 2. คลังเกมรวม (`/`)

- **จำกัดสิทธิ์ตาม Family:** ผู้ที่ยังไม่ล็อกอินจะเห็นหน้าประตูให้กด Sign In โดยไม่แสดงรายการเกม
- **กรองเกมเล่นได้จริงคืนนี้:**
  - เลือกจำนวนคน (`Playable by 2 / 3 / 4 / 6 Tonight`)
    - เกมที่มี **Remote Play Together** → 1 copy เล่นได้หลายคน (จำกัดเพดานตาม `KNOWN_MAX_PLAYERS`)
    - เกม **Online Co-op** ปกติ → ต้องมีจำนวน copy ≥ จำนวนคน
  - กด **Self-Hostable** เพื่อดูเฉพาะเกมที่มี template เปิดเซิร์ฟเวอร์ในบ้านได้
- **Tag Finder (ถ่วงน้ำหนัก):** คลิกแท็กเพื่อ Include (`AND` / `OR`) หรือ Exclude แท็กที่ไม่อยากเล่น พร้อม shimmer skeleton ตอนโหลด
- **Enrichment Queue:** กด **Auto-Enrich All** เพื่อดึงหมวดหมู่ Remote Play และแท็ก SteamSpy อัตโนมัติแบบหน่วงเวลาสุภาพ (กดหยุดได้ตลอด)
- **KPI Stats & Scroll:** แสดงจำนวนเกม/สถิติด้วย `SpringRollNumber` และโหลดเพิ่มอัตโนมัติแบบ infinite scroll

---

## 3. หน้ารายละเอียดเกม (`/games/[appid]`)

- กด **Launch in Steam** (`steam://run/<appid>`) เพื่อเปิดเกมทันที
- กด **Host on Home Server** / **Manage Server** เพื่อกระโดดไปสร้างหรือจัดการเซิร์ฟเวอร์ของเกมนั้น
- ดู **Who Owns This Game** และ **per-friend Steam playtime breakdown** ของสมาชิกใน Family
- บันทึก **Play Status**, **Session Length**, และ **Persistent Server/Mod Notes** (ข้อมูลนี้ไม่หายตอน resync Steam)
- กด **Check Deal** เพื่อเช็กราคาถูกสุดข้ามร้านผ่าน CheapShark และดู **Play History** ของเกมนั้นย้อนหลัง

---

## 4. ค้นหาเกมที่ยังไม่มี & Wishlist (`/discover`)

- **แท็บ Discover:** ค้นหาเกม Steam แบบสด (debounced) และแนะนำเกมที่ *ยังไม่มีในคลัง Steam Family* จาก Specials / Top Sellers (cache 24 ชั่วโมง) พร้อมราคา THB และส่วนลด
  - กด **Check cheapest store** เพื่อเช็กราคาถูกสุดข้ามร้าน (Steam / GOG / Humble / Fanatical / Epic) ผ่าน CheapShark
- **แท็บ 1-Copy Advisor:** ชี้เกม Online Co-op ที่มีแค่ 1 copy และไม่รองรับ Remote Play เผื่อเก็บไว้ซื้อเพิ่มช่วงลดราคา
- **แท็บ Friends Wishlist:** แสดงเกมที่เพื่อนใน Family กด Wishlist ไว้บน Steam

---

## 5. เรดาร์เกมฟรี (`/free`)

- ดึงเกมแจกฟรี 100% อัตโนมัติจาก **GamerPower** (คัดเฉพาะเกมมูลค่า `>= $5` บน Steam / Epic / GOG), **Epic Games Store (`TH`)**, และ **CheapShark**
- แสดง badge `Owned on Steam` ถ้ามีในคลังแล้ว
- กรอกชื่อเล่นแล้วกด **I Claimed This** เพื่อติดตามว่าใครในแก๊งกดรับไปแล้วบ้าง

---

## 6. ห้องโหวต (`/vote/[code]`)

- ส่งลิงก์ `/vote/[code]` ให้เพื่อน (ไม่ต้องล็อกอิน แค่กรอกชื่อเล่นแล้วโหวต `Up` / `Meh` / `Veto`)
- เส้นทาง `/picker` ถูกถอดออกแล้วและจะ redirect กลับไปที่ `/`

---

## 7. หน้าสถานะ & ปลุกเซิร์ฟเวอร์สำหรับเพื่อน (`/status`)

- **Public-Only IP Enforcement:** แสดงเฉพาะ public address ที่ผ่าน `isPublicAddress()` เท่านั้น — จะ **ไม่เปิดเผย LAN / private / Tailscale / loopback IP** บนหน้า `/status` หรือ API ที่เพื่อนเห็น
- **Core Keeper Direct Join:** ถ้าไม่ได้ตั้ง public address สำหรับ Core Keeper การ์ดจะแสดง **`DIRECT JOIN` — `Join via Session Game ID (no IP required)`** พร้อม badge **Session Game ID** สดและปุ่ม Copy
- **ไม่แสดงความลับ:** ไม่มีรหัสผ่านเซิร์ฟเวอร์, RCON, หรือ Compose YAML และไม่สามารถแก้ไข/ปิด/ลบเซิร์ฟเวอร์ได้
- ถ้าเซิร์ฟเวอร์หลับอยู่: กรอก **Friend Wake PIN** (`SQUAD_DECK_FRIEND_PIN`) → กด **Wake Server**
  - ระบบจะขึ้นสถานะ **`Booting...`** และ poll ทุก 5 วินาทีจนพอร์ตเกมพร้อมเข้าจริง
- เกม Valve / A2S (Valheim, L4D2, CS2, ARK, Rust, Barotrauma, 7DTD) จะมีปุ่ม **Join via Steam** (`steam://connect/...`) กดเข้าเกมได้ทันที

---

## 8. จัดการเซิร์ฟเวอร์สำหรับแอดมิน (`/servers`)

> **PIN-Only Gate:** ต้องปลดล็อกด้วย **Admin PIN (`SQUAD_DECK_ADMIN_PIN`)** เท่านั้น (การล็อกอิน Steam เพียงอย่างเดียวจะไม่ปลดล็อก `/servers`; ผิด 5 ครั้งล็อก 60 วินาที)

- **Host Resource Guard:** แสดง 4 มิเตอร์ (Real Host RAM, Reserved Limits, Swap, Disk) จาก `GET /api/servers/overview`
- **Create / Configure Server (3-Step Wizard):**
  - **1. Name & Resources:** เลือก template (17 เกมในตัว; Custom Templates ถูกถอดออกแล้ว), flavor, version preset (หรือ custom), RAM/CPU, port (กันชนอัตโนมัติ), auto-sleep (default 15 นาที)
  - **2. World & Mods:**
    - **Core Keeper:** ตั้งค่า World (`WORLD_NAME`, `WORLD_SEED`, `WORLD_MODE`, `SEASON`, `WORLD_INDEX`, `GAME_ID`, `DISCORD_WEBHOOK_URL`) และเลือกม็อดผ่าน **`mod.io` Compatibility Picker** พร้อมตัวกรอง `All` / `Server-Ready` / `Server + Client` / `Hide Client-Only` / `Version Match`, รูป thumbnail, pagination และคำเตือน `client-only` / `outdated`
    - **Minecraft:** ค้นหาม็อดสดจาก **Modrinth** แล้วกด Add ได้เลย
    - **Steam Workshop:** วางลิงก์ Collection แล้วกด **Extract IDs** เพื่อดึงรหัสม็อดอัตโนมัติ
    - บันทึก/เรียกใช้ **Mod Presets** ซ้ำได้ข้ามเซิร์ฟเวอร์, ตั้งค่า Custom Docker Env (`KEY=VALUE`) และ Join Pack URL
  - **3. Review & Deploy:** ตรวจสอบ summary และ deploy พร้อม live provisioning checklist
- **การทำงานบน Server Card:**
  - **Live Stats:** แสดง CPU %, RAM ใช้จริง/limit, uptime, auto-sleep countdown และ Core Keeper Game ID (กด Copy ได้)
  - **Update:** ดึง Docker image ล่าสุดพร้อมทำ `pre-update` backup อัตโนมัติ
  - **Console & Logs:** เปิด **Auto-tail** (สตรีม SSE สดเมื่อเชื่อม `game-dock`), filter คำ, copy/download `.log` และยิงคำสั่ง RCON
  - **Backups:** สร้าง snapshot, **Download `.tar.gz`**, **1-Click Restore** (มี `pre-restore` snapshot), และลบ backup เก่า
  - **Clone / Export JSON / Import JSON:** ก๊อปปี้ตั้งค่าเซิร์ฟเวอร์หรือย้ายเครื่องได้ง่าย (รหัสผ่านถูกตัดออกตอน export เสมอ)
- **Backup DB:** ดาวน์โหลดไฟล์ `squad-deck.db` แบบ WAL-safe (`VACUUM INTO`) จากเมนูเครื่องมือ
- **Audit Log Search & CSV:** ค้นหากิจกรรมย้อนหลังและกด export CSV ได้จากส่วน Recent Activity
