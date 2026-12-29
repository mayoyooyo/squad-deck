"use client";

import React, { createContext, useContext } from "react";

export type Lang = "en";

const DICT = {
  "nav.library": "Library",
  "nav.discover": "Discover",
  "nav.free": "Free",
  "nav.status": "Status",
  "nav.servers": "Servers",
  "nav.sync": "Settings",
  "nav.settings": "Settings",
  "nav.login": "Sign In",
  "nav.setup": "Setup Host",
  "nav.profile": "Profile",
  "nav.logout": "Sign Out",
  "common.loading": "Loading...",
  "common.retry": "Retry",
  "common.refresh": "Refresh",
  "common.refreshing": "Refreshing...",
  "common.copied": "Copied",
  "common.copy": "Copy",
  "common.clear": "Clear",
  "common.back_library": "Back to Library",
  "status.title": "Game Server Status",
  "status.subtitle":
    "Live telemetry, join addresses, and auto-sleep status for self-hosted game servers.",
  "status.online": "Online",
  "status.booting": "Booting",
  "status.offline": "Sleeping",
  "status.wake": "Wake Server",
  "status.waking": "Waking...",
  "status.stop": "Stop Server",
  "status.stopping": "Stopping...",
  "status.copy_ip": "Copy Address",
  "status.copied": "Copied",
  "status.copy_guide": "Copy Join Guide",
  "status.copied_guide": "Guide Copied",
  "status.join_steam": "Launch Steam",
  "status.empty": "No servers configured yet",
  "status.game_id": "Session Game ID",
  "status.copy_id": "Copy ID",
  "status.pinned_awake": "Pinned Awake",
  "free.title": "Free Games Radar",
  "discover.title": "Games your squad doesn't own yet",
  "vote.loading": "Loading Squad Vote...",
} as const;

export type I18nKey = keyof typeof DICT;

interface I18nContextValue {
  lang: Lang;
  isTh: false;
  setLang: (lang: Lang) => void;
  toggleLang: () => void;
  t: (key: I18nKey) => string;
}

const noop = () => {};
const I18nContext = createContext<I18nContextValue>({
  lang: "en",
  isTh: false,
  setLang: noop,
  toggleLang: noop,
  t: (key) => DICT[key],
});

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const t = (key: I18nKey) => DICT[key];
  return (
    <I18nContext.Provider
      value={{ lang: "en", isTh: false, setLang: noop, toggleLang: noop, t }}
    >
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  return useContext(I18nContext);
}
