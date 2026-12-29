import { APP_CONFIG, STEAM_CATEGORIES } from "@/lib/config";
import { steamHeaderUrl } from "@/lib/utils";

export interface ParsedAppDetails {
  appid: number;
  name: string;
  headerImage: string;
  isFree: boolean;
  releaseDate: string | null;
  platforms: { windows: boolean; mac: boolean; linux: boolean };
  categories: Array<{ id: number; description: string }>;
  genres: string[];
  remotePlayTogether: boolean;
  onlineCoop: boolean;
  localCoop: boolean;
  priceThb: number | null; // satang (minor units)
  discountPct: number;
}

export interface RawStoreAppDetailsResponse {
  [appid: string]: {
    success: boolean;
    data?: {
      steam_appid?: number;
      name?: string;
      header_image?: string;
      is_free?: boolean;
      release_date?: { coming_soon?: boolean; date?: string };
      platforms?: { windows?: boolean; mac?: boolean; linux?: boolean };
      categories?: Array<{ id: number; description: string }>;
      genres?: Array<{ id: string; description: string }>;
      price_overview?: {
        currency?: string;
        initial?: number;
        final?: number;
        discount_percent?: number;
      };
    };
  };
}

export function parseStoreAppDetails(
  appid: number,
  raw: RawStoreAppDetailsResponse
): ParsedAppDetails | null {
  const entry = raw[String(appid)];
  if (!entry?.success || !entry.data) return null;

  const d = entry.data;
  const categories = Array.isArray(d.categories) ? d.categories : [];
  const catIds = new Set(categories.map((c) => c.id));

  const remotePlayTogether = catIds.has(STEAM_CATEGORIES.REMOTE_PLAY_TOGETHER);
  const onlineCoop =
    catIds.has(STEAM_CATEGORIES.ONLINE_CO_OP) ||
    catIds.has(STEAM_CATEGORIES.LAN_CO_OP);
  const localCoop = catIds.has(STEAM_CATEGORIES.LOCAL_CO_OP);

  const isFree = Boolean(d.is_free);
  const priceThb = isFree
    ? 0
    : typeof d.price_overview?.final === "number"
      ? d.price_overview.final
      : null;
  const discountPct =
    typeof d.price_overview?.discount_percent === "number"
      ? d.price_overview.discount_percent
      : 0;

  return {
    appid: d.steam_appid ?? appid,
    name: d.name?.trim() || `Steam App ${appid}`,
    headerImage: d.header_image || steamHeaderUrl(appid),
    isFree,
    releaseDate: d.release_date?.date ?? null,
    platforms: {
      windows: Boolean(d.platforms?.windows),
      mac: Boolean(d.platforms?.mac),
      linux: Boolean(d.platforms?.linux),
    },
    categories,
    genres: (d.genres ?? []).map((g) => g.description),
    remotePlayTogether,
    onlineCoop,
    localCoop,
    priceThb,
    discountPct,
  };
}

export async function fetchStoreAppDetails(
  appid: number
): Promise<ParsedAppDetails | null> {
  const url = `https://store.steampowered.com/api/appdetails?appids=${appid}&cc=${APP_CONFIG.STORE_CURRENCY_CC}&l=${APP_CONFIG.STORE_LANGUAGE}`;
  const res = await fetch(url, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(10000),
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Store appdetails HTTP ${res.status} for ${appid}`);
  }
  const raw = (await res.json()) as RawStoreAppDetailsResponse;
  return parseStoreAppDetails(appid, raw);
}
