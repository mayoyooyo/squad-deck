export const APP_CONFIG = {
  APP_NAME: process.env.NEXT_PUBLIC_APP_NAME || "Squad Deck",
  APP_VERSION: "1.0.0",
  TAGLINE: "Steam Family Library, Remote Play Together & Self-Hosted Server Deck",
  DB_PATH: process.env.DATABASE_PATH || "./data/squad-deck.db",
  ENRICH_TTL_MS: 7 * 24 * 60 * 60 * 1000, // 7 days
  DISCOVER_PRICE_TTL_MS: 24 * 60 * 60 * 1000, // 24 hours
  STEAMSPY_MIN_INTERVAL_MS: 1050, // ~1 req/sec polite throttling
  STORE_CURRENCY_CC: "th",
  STORE_LANGUAGE: "english",
  DEFAULT_REPEAT_COOLDOWN_SESSIONS: 2,
  VOTE_ROOM_TTL_MS: 48 * 60 * 60 * 1000, // 48 hours
  GAME_DOCK_AGENT_URL: process.env.GAME_DOCK_AGENT_URL || "",
  GAME_DOCK_AGENT_TOKEN: process.env.GAME_DOCK_AGENT_TOKEN || "",
  DEFAULT_LAN_IP: process.env.SQUAD_DECK_LAN_IP || "192.168.1.50",
  DEFAULT_TAILSCALE_IP: process.env.SQUAD_DECK_TAILSCALE_IP || "100.64.0.10",
  DEFAULT_PUBLIC_ADDR: process.env.SQUAD_DECK_PUBLIC_ADDR || "",
  ADMIN_PIN: process.env.SQUAD_DECK_ADMIN_PIN || process.env.ADMIN_PIN || "",
  FRIEND_PIN: process.env.SQUAD_DECK_FRIEND_PIN || process.env.FRIEND_PIN || "",
  DEFAULT_IDLE_TIMEOUT_MINUTES: 15,
  AUTO_SLEEP_POLL_INTERVAL_MS: 5 * 60 * 1000, // 5 minutes (only when servers are online)
  SESSION_SECRET: process.env.SQUAD_DECK_SESSION_SECRET || "",
  HOST_RAM_MB: Math.max(
    4096,
    Number(process.env.SQUAD_DECK_HOST_RAM_MB || process.env.HOST_RAM_MB || 16384) || 16384
  ),
  HOST_RAM_RESERVE_MB: Math.max(
    512,
    Number(process.env.SQUAD_DECK_HOST_RAM_RESERVE_MB || 2048) || 2048
  ),
} as const;

export const STEAM_CATEGORIES = {
  MULTI_PLAYER: 1,
  CO_OP: 9,
  ONLINE_CO_OP: 38,
  LOCAL_CO_OP: 39,
  REMOTE_PLAY_TOGETHER: 44,
  LAN_CO_OP: 48,
  ONLINE_PVP: 36,
  SHARED_PVP: 37,
  SINGLE_PLAYER: 2,
} as const;
