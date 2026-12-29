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

export function isPlayableTonight(
  game: {
    playable: number | boolean;
    copyCount: number;
    onlineCoop: number | boolean;
    remotePlayTogether: number | boolean;
  },
  squadSize: number
): boolean {
  if (!game.playable) return false;
  if (squadSize <= 1) return game.copyCount >= 1;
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
