import { APP_CONFIG } from "@/lib/config";

export interface ParsedSteamSpyApp {
  appid: number;
  name: string;
  positive: number;
  negative: number;
  reviewPct: number | null;
  medianPlaytimeMinutes: number | null;
  tags: Array<{ name: string; votes: number }>;
}

export interface RawSteamSpyApp {
  appid?: number;
  name?: string;
  positive?: number;
  negative?: number;
  median_forever?: number;
  tags?: Record<string, number> | unknown[];
}

export function parseSteamSpyAppDetails(
  raw: RawSteamSpyApp
): ParsedSteamSpyApp | null {
  if (!raw || typeof raw.appid !== "number") return null;
  const positive = Math.max(0, Number(raw.positive ?? 0));
  const negative = Math.max(0, Number(raw.negative ?? 0));
  const total = positive + negative;
  const reviewPct =
    total > 0 ? Math.round((positive / total) * 1000) / 10 : null;

  const tags: Array<{ name: string; votes: number }> = [];
  if (raw.tags && !Array.isArray(raw.tags) && typeof raw.tags === "object") {
    for (const [name, votes] of Object.entries(raw.tags)) {
      if (typeof votes === "number" && votes > 0) {
        tags.push({ name, votes });
      }
    }
    tags.sort((a, b) => b.votes - a.votes);
  }

  return {
    appid: raw.appid,
    name: raw.name?.trim() || `Steam App ${raw.appid}`,
    positive,
    negative,
    reviewPct,
    medianPlaytimeMinutes:
      typeof raw.median_forever === "number" && raw.median_forever > 0
        ? raw.median_forever
        : null,
    tags,
  };
}

let lastSteamSpyRequestAt = 0;

async function throttleSteamSpy(): Promise<void> {
  const now = Date.now();
  const elapsed = now - lastSteamSpyRequestAt;
  if (elapsed < APP_CONFIG.STEAMSPY_MIN_INTERVAL_MS) {
    await new Promise((r) =>
      setTimeout(r, APP_CONFIG.STEAMSPY_MIN_INTERVAL_MS - elapsed)
    );
  }
  lastSteamSpyRequestAt = Date.now();
}

function getSteamSpyEndpoint(): string | null {
  const base = process.env.STEAMSPY_API_ENDPOINT?.trim();
  return base || "https://steamspy.com/api.php";
}

export async function fetchSteamSpyAppDetails(
  appid: number
): Promise<ParsedSteamSpyApp | null> {
  const endpoint = getSteamSpyEndpoint();
  if (!endpoint) return null;
  await throttleSteamSpy();
  const url = `${endpoint}?request=appdetails&appid=${appid}`;
  const res = await fetch(url, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(10000),
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`SteamSpy HTTP ${res.status} for appid ${appid}`);
  }
  const raw = (await res.json()) as RawSteamSpyApp;
  return parseSteamSpyAppDetails(raw);
}

export async function fetchSteamSpyByTag(
  tag: string,
  limit = 30
): Promise<ParsedSteamSpyApp[]> {
  const endpoint = getSteamSpyEndpoint();
  if (!endpoint) return [];
  await throttleSteamSpy();
  const url = `${endpoint}?request=tag&tag=${encodeURIComponent(tag)}`;
  const res = await fetch(url, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(10000),
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`SteamSpy tag HTTP ${res.status} for tag "${tag}"`);
  }
  const raw = (await res.json()) as Record<string, RawSteamSpyApp>;
  const items: ParsedSteamSpyApp[] = [];
  for (const val of Object.values(raw)) {
    const parsed = parseSteamSpyAppDetails(val);
    if (parsed) items.push(parsed);
  }
  items.sort((a, b) => b.positive - a.positive);
  return items.slice(0, limit);
}
