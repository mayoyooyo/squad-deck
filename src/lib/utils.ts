import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatPlaytime(minutes: number | null | undefined): string {
  if (!minutes || minutes <= 0) return "Unplayed";
  if (minutes < 60) return `${minutes}m`;
  const hours = minutes / 60;
  return hours >= 100 ? `${Math.round(hours)}h` : `${hours.toFixed(1)}h`;
}

export function formatThb(satang: number | null | undefined): string {
  if (satang === null || satang === undefined) return "Price N/A";
  if (satang === 0) return "Free";
  const baht = satang / 100;
  return `฿${baht.toLocaleString("en-US", {
    minimumFractionDigits: baht % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export function steamHeaderUrl(appid: number): string {
  return `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${appid}/header.jpg`;
}

/**
 * Known official max co-op player caps for popular Steam titles,
 * because neither Steam Store API nor SteamSpy expose a max_players integer.
 */
export const KNOWN_MAX_PLAYERS: Record<number, number> = {
  // Single-player only
  400: 1, // Portal
  219740: 1, // Don't Starve
  // 2-player co-op max
  620: 2, // Portal 2
  1426210: 2, // It Takes Two
  1222700: 2, // A Way Out
  2001120: 2, // Split Fiction
  268910: 2, // Cuphead
  1225570: 2, // Unravel Two
  582500: 2, // We Were Here
  677160: 2, // We Were Here Too
  865360: 2, // We Were Here Together
  1341290: 2, // We Were Here Forever
  1607680: 2, // Bread & Fred
  850320: 2, // PHOGS!
  1335790: 2, // Operation: Tango
  1071870: 2, // Biped
  1801110: 2, // Bokura
  3263320: 2, // Carry The Glass
  // 4-player co-op max
  550: 4, // Left 4 Dead 2
  500: 4, // Left 4 Dead
  728880: 4, // Overcooked! 2
  1243830: 4, // Overcooked! All You Can Eat
  448510: 4, // Overcooked!
  548430: 4, // Deep Rock Galactic
  1966720: 4, // Lethal Company
  739630: 4, // Phasmophobia
  632360: 4, // Risk of Rain 2
  1599600: 4, // PlateUp!
  996770: 4, // Moving Out
  1794680: 4, // Vampire Survivors
  218620: 4, // PAYDAY 2
  962130: 4, // Grounded
  648800: 4, // Raft
  242760: 4, // The Forest
  1326470: 4, // Sons Of The Forest
  49520: 4, // Borderlands 2
  204360: 4, // Castle Crashers
  674940: 4, // Stick Fight: The Game
  2567870: 4, // Chained Together
  413150: 4, // Stardew Valley
  526870: 4, // Satisfactory (default 4)
  3527290: 4, // PEAK
  // 6-player co-op max
  322330: 6, // Don't Starve Together (default 6)
  3241660: 6, // R.E.P.O.
  232090: 6, // Killing Floor 2
  // 8-player co-op max
  1621690: 8, // Core Keeper
  105600: 8, // Terraria
  477160: 8, // Human Fall Flat
  880940: 8, // Pummel Party
  285900: 8, // Gang Beasts
  251570: 8, // 7 Days to Die
  // 10+ player co-op / dedicated server
  892970: 10, // Valheim
  945360: 15, // Among Us
  1203620: 16, // Enshrouded
  602960: 16, // Barotrauma
  1623730: 32, // Palworld
  108600: 32, // Project Zomboid
  1604030: 40, // V Rising
  427520: 64, // Factorio
  252490: 100, // Rust
};

export function getKnownMaxPlayers(appid: number | undefined): number | null {
  if (!appid) return null;
  return KNOWN_MAX_PLAYERS[appid] ?? null;
}

export function isPlayableTonight(
  game: {
    appid?: number;
    playable: number | boolean;
    copyCount: number;
    onlineCoop: number | boolean;
    remotePlayTogether: number | boolean;
  },
  squadSize: number
): boolean {
  if (!game.playable) return false;
  if (squadSize <= 1) return game.copyCount >= 1;

  // Enforce known max player cap (e.g. Portal 2 = 2, It Takes Two = 2, Overcooked 2 = 4)
  const knownMax = getKnownMaxPlayers(game.appid);
  if (knownMax !== null && squadSize > knownMax) return false;

  const hasRemotePlay = Boolean(game.remotePlayTogether);
  const hasOnlineCoop = Boolean(game.onlineCoop);
  return (
    (game.copyCount >= 1 && hasRemotePlay) ||
    (game.copyCount >= squadSize && hasOnlineCoop)
  );
}

export function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function generateVoteCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

/**
 * Returns true only when `addr` is a routable public IPv4 address or public domain hostname
 * (optionally with `:port`). Rejects empty strings, localhost, loopback, RFC1918, link-local,
 * CGNAT/Tailscale (100.64.0.0/10), `.local`, and private IPv6 ranges.
 */
export function isPublicAddress(addr: string | null | undefined): boolean {
  if (!addr) return false;
  let host = addr.trim().toLowerCase();
  if (!host) return false;

  // Strip protocol if accidentally pasted (e.g., https://example.com:8080/path)
  host = host.replace(/^[a-z][a-z0-9+.-]*:\/\//, "");
  host = host.split("/")[0]?.trim() || "";
  if (!host) return false;

  // Bracketed IPv6 e.g. [::1]:27015
  if (host.startsWith("[")) {
    const closeIdx = host.indexOf("]");
    if (closeIdx === -1) return false;
    host = host.slice(1, closeIdx);
  } else if (host.includes(":")) {
    // Check if unbracketed IPv6 (multiple colons) vs host:port (single colon)
    const firstColon = host.indexOf(":");
    const lastColon = host.lastIndexOf(":");
    if (firstColon === lastColon) {
      host = host.slice(0, firstColon);
    }
  }

  host = host.replace(/\.+$/, "");
  if (!host) return false;

  if (
    host === "localhost" ||
    host === "0.0.0.0" ||
    host === "::1" ||
    host === "::" ||
    host.endsWith(".local") ||
    host.endsWith(".localhost") ||
    host.endsWith(".lan") ||
    host.endsWith(".home.arpa")
  ) {
    return false;
  }

  // Private / link-local IPv6 checks (fc00::/7, fe80::/10, IPv4-mapped loopback/private)
  if (host.includes(":")) {
    if (
      host.startsWith("fc") ||
      host.startsWith("fd") ||
      host.startsWith("fe80") ||
      host.startsWith("::ffff:")
    ) {
      return false;
    }
    return /^[0-9a-f:]+$/.test(host);
  }

  // Strict IPv4 check
  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const octets = ipv4Match.slice(1).map(Number);
    if (octets.some((n) => n < 0 || n > 255)) return false;
    const [a, b] = octets;
    if (a === 0 || a === 10 || a === 127) return false;
    if (a === 169 && b === 254) return false;
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && b === 168) return false;
    if (a === 100 && b >= 64 && b <= 127) return false; // CGNAT / Tailscale
    if (a >= 224) return false; // multicast / reserved
    return true;
  }

  // Require at least one dot for a public domain hostname (e.g. play.example.com)
  if (!host.includes(".")) return false;
  return /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(host);
}
