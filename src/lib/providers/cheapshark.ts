import type { FreeGameEntry } from "./epic-free";

const STORE_MAP: Record<string, { slug: FreeGameEntry["store"]; label: string }> = {
  "1": { slug: "steam", label: "Steam" },
  "7": { slug: "gog", label: "GOG" },
  "11": { slug: "other", label: "Humble" },
  "15": { slug: "other", label: "Fanatical" },
  "25": { slug: "epic", label: "Epic" },
};

interface RawCheapSharkDeal {
  dealID?: string;
  title?: string;
  storeID?: string;
  salePrice?: string;
  normalPrice?: string;
  savings?: string;
  thumb?: string;
  steamAppID?: string | null;
}

export interface CrossStoreDeal {
  title: string;
  storeName: string;
  salePriceUsd: number;
  normalPriceUsd: number;
  savingsPct: number;
  url: string;
  steamAppId: number | null;
}

export function parseCheapSharkFreeDeals(raw: unknown): FreeGameEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: FreeGameEntry[] = [];
  for (const d of raw as RawCheapSharkDeal[]) {
    if (!d.dealID || !d.title) continue;
    const sale = Number(d.salePrice ?? "99");
    if (!Number.isFinite(sale) || sale > 0) continue;
    const normal = Number(d.normalPrice ?? "0");
    if (normal <= 0) continue; // skip permanently free-to-play titles
    const storeInfo = STORE_MAP[d.storeID || ""] || { slug: "other" as const, label: "Store" };
    out.push({
      id: `shark:${d.dealID}`,
      title: d.title.trim(),
      store: storeInfo.slug,
      url: `https://www.cheapshark.com/redirect?dealID=${encodeURIComponent(d.dealID)}`,
      imageUrl: d.thumb || null,
      isCoop: false,
      originalPriceText: `$${normal.toFixed(2)}`,
      startsAt: null,
      expiresAt: null,
    });
  }
  return out;
}

export async function fetchCheapSharkFreeDeals(): Promise<FreeGameEntry[]> {
  const url =
    "https://www.cheapshark.com/api/1.0/deals?storeID=1,7,11,15,25&upperPrice=0&pageSize=20&sortBy=Savings";
  const res = await fetch(url, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(8000),
    cache: "no-store",
  });
  if (!res.ok) return [];
  const raw = await res.json();
  return parseCheapSharkFreeDeals(raw);
}

export function parseCheapSharkCrossStoreDeals(raw: unknown): CrossStoreDeal[] {
  if (!Array.isArray(raw)) return [];
  const out: CrossStoreDeal[] = [];
  for (const d of raw as RawCheapSharkDeal[]) {
    if (!d.dealID || !d.title) continue;
    const sale = Number(d.salePrice);
    const normal = Number(d.normalPrice);
    const savings = Math.round(Number(d.savings ?? 0));
    if (!Number.isFinite(sale) || !Number.isFinite(normal)) continue;
    const storeInfo = STORE_MAP[d.storeID || ""] || { slug: "other" as const, label: "Store" };
    out.push({
      title: d.title,
      storeName: storeInfo.label,
      salePriceUsd: sale,
      normalPriceUsd: normal,
      savingsPct: savings,
      url: `https://www.cheapshark.com/redirect?dealID=${encodeURIComponent(d.dealID)}`,
      steamAppId: d.steamAppID ? Number(d.steamAppID) : null,
    });
  }
  return out;
}

export async function fetchCrossStoreDealsByTitle(
  steamAppId: number
): Promise<CrossStoreDeal | null> {
  try {
    const url = `https://www.cheapshark.com/api/1.0/deals?steamAppID=${steamAppId}&sortBy=Price&pageSize=3`;
    const res = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(5000),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const parsed = parseCheapSharkCrossStoreDeals(await res.json());
    return parsed[0] ?? null;
  } catch {
    return null;
  }
}
