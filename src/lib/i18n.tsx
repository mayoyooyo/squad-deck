"use client";

import React, { createContext, useContext, useEffect, useState } from "react";

export type Lang = "en" | "th";

const DICT = {
  en: {
    "nav.library": "Library",
    "nav.discover": "Discover",
    "nav.free": "Free",
    "nav.status": "Status",
    "nav.servers": "Servers",
    "nav.sync": "Sync",
    "nav.login": "Sign In",
    "nav.setup": "Setup Host",
    "nav.profile": "Profile",
    "nav.logout": "Sign Out",
    "nav.settings": "Settings",
    "common.loading": "Loading...",
    "common.retry": "Retry",
    "common.refresh": "Refresh",
    "common.refreshing": "Refreshing...",
    "common.copied": "Copied",
    "common.copy": "Copy",
    "common.clear": "Clear",
    "common.back_library": "Back to Library",
    "status.title": "Game Servers Live Status",
    "status.subtitle":
      "See which server is online, copy the address or mod pack, and wake a sleeping server with the Friend PIN. Servers auto-sleep when empty.",
    "status.online": "Online",
    "status.booting": "Booting...",
    "status.offline": "Sleeping / Offline",
    "status.wake": "Wake Server",
    "status.waking": "Waking...",
    "status.unlock_to_wake": "Unlock PIN to Wake",
    "status.copy_ip": "Copy IP",
    "status.copied": "Copied",
    "status.copy_guide": "Copy Join Guide",
    "status.copied_guide": "Copied Guide",
    "status.join_steam": "Join via Steam",
    "status.friend_pin_prompt": "Have a Friend Wake PIN?",
    "status.unlock_btn": "Unlock Wake Button",
    "status.empty": "No servers created yet",
    "status.game_id": "Game ID (Session)",
    "status.copy_id": "Copy ID",
    "status.pinned_awake": "Pinned Awake",
    "free.title": "Free Games Radar",
    "discover.title": "Games your squad doesn't own yet",
    "vote.loading": "Loading Squad Vote...",
  },
  th: {
    "nav.library": "คลังเกม",
    "nav.discover": "ค้นหาเกม",
    "nav.free": "เกมฟรี",
    "nav.status": "สถานะเซิร์ฟ",
    "nav.servers": "จัดการเซิร์ฟ",
    "nav.sync": "ตั้งค่า/ซิงก์",
    "nav.login": "เข้าสู่ระบบ",
    "nav.setup": "ตั้งค่าหัวหน้าบ้าน",
    "nav.profile": "โปรไฟล์",
    "nav.logout": "ออกจากระบบ",
    "nav.settings": "ตั้งค่า",
    "common.loading": "กำลังโหลด...",
    "common.retry": "ลองใหม่",
    "common.refresh": "รีเฟรช",
    "common.refreshing": "กำลังรีเฟรช...",
    "common.copied": "คัดลอกแล้ว",
    "common.copy": "คัดลอก",
    "common.clear": "ล้างค่า",
    "common.back_library": "กลับไปหน้าคลังเกม",
    "status.title": "สถานะเซิร์ฟเวอร์เกม",
    "status.subtitle":
      "ดูว่าเซิร์ฟไหนออนไลน์อยู่ กดคัดลอกที่อยู่หรือโหลดม็อด และปลุกเซิร์ฟที่หลับอยู่ด้วย Friend PIN (ปิดอัตโนมัติเมื่อไม่มีคนเล่น)",
    "status.online": "ออนไลน์",
    "status.booting": "กำลังเปิด...",
    "status.offline": "หลับ / ปิดอยู่",
    "status.wake": "ปลุกเซิร์ฟเวอร์",
    "status.waking": "กำลังปลุก...",
    "status.unlock_to_wake": "ใส่ PIN เพื่อปลุก",
    "status.copy_ip": "คัดลอก IP",
    "status.copied": "คัดลอกแล้ว",
    "status.copy_guide": "คัดลอกวิธีเข้า",
    "status.copied_guide": "คัดลอกวิธีเข้าแล้ว",
    "status.join_steam": "เข้าเกมผ่าน Steam",
    "status.friend_pin_prompt": "มี Friend Wake PIN ไหม?",
    "status.unlock_btn": "ปลดล็อกปุ่มปลุก",
    "status.empty": "ยังไม่มีเซิร์ฟเวอร์ที่สร้างไว้",
    "status.game_id": "Game ID (เข้าห้อง)",
    "status.copy_id": "คัดลอก ID",
    "status.pinned_awake": "ปักหมุดไม่ให้หลับ",
    "free.title": "เรดาร์เกมฟรี",
    "discover.title": "เกมที่แก๊งยังไม่มีในคลัง",
    "vote.loading": "กำลังโหลดห้องโหวต...",
  },
} as const;

export type I18nKey = keyof typeof DICT.en;

interface I18nContextValue {
  lang: Lang;
  setLang: (lang: Lang) => void;
  toggleLang: () => void;
  t: (key: I18nKey) => string;
}

const I18nContext = createContext<I18nContextValue>({
  lang: "en",
  setLang: () => {},
  toggleLang: () => {},
  t: (key) => DICT.en[key],
});

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>("en");

  useEffect(() => {
    const saved = window.localStorage.getItem("squad-deck-lang");
    if (saved === "th" || saved === "en") setLangState(saved);
  }, []);

  const setLang = (next: Lang) => {
    setLangState(next);
    window.localStorage.setItem("squad-deck-lang", next);
  };

  const toggleLang = () => setLang(lang === "en" ? "th" : "en");

  const t = (key: I18nKey) => DICT[lang][key] ?? DICT.en[key];

  return (
    <I18nContext.Provider value={{ lang, setLang, toggleLang, t }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  return useContext(I18nContext);
}
