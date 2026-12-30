import { NextResponse } from "next/server";
import { db } from "@/db";
import { accounts } from "@/db/schema";
import { requireSessionOrGuest } from "@/lib/auth";
import { createBoundedCache, singleflight } from "@/lib/security";

const PLAYTIME_CACHE = createBoundedCache<string, Map<number, number>>({
  maxEntries: 500,
  ttlMs: 1000 * 60 * 30, // 30 minutes per account
});

async function getAccountPlaytimeMap(apiKey: string, steamId: string): Promise<Map<number, number>> {
  const cached = PLAYTIME_CACHE.get(steamId);
  if (cached) return cached;

  return singleflight(`playtime:${steamId}`, async () => {
    const url = `https://api.steampowered.com/IPlayerService/GetOwnedGames/v1/?key=${encodeURIComponent(
      apiKey
    )}&steamid=${steamId}&include_played_free_games=1`;
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    const map = new Map<number, number>();
    if (res.ok) {
      const data = (await res.json()) as {
        response?: { games?: Array<{ appid: number; playtime_forever?: number }> };
      };
      for (const g of data.response?.games || []) {
        map.set(g.appid, g.playtime_forever || 0);
      }
      PLAYTIME_CACHE.set(steamId, map);
    }
    return map;
  });
}

export async function GET(
  req: Request,
  context: { params: Promise<{ appid: string }> }
) {
  const auth = requireSessionOrGuest(req);
  if (auth.error) return auth.error;

  const { appid: rawAppId } = await context.params;
  const appid = Number(rawAppId);
  if (!Number.isFinite(appid) || appid <= 0) {
    return NextResponse.json({ error: "Invalid appid" }, { status: 400 });
  }

  const apiKey = (process.env.STEAM_WEB_API_KEY || "").trim();
  if (!apiKey) {
    return NextResponse.json({ ok: true, configured: false, players: [] });
  }

  const accRows = db
    .select({ steamId: accounts.steamId, displayName: accounts.displayName })
    .from(accounts)
    .all()
    .filter((a) => /^\d{17}$/.test(a.steamId) && !a.steamId.startsWith("7656119800000000"));

  const players = await Promise.all(
    accRows.map(async (acc) => {
      try {
        const pmap = await getAccountPlaytimeMap(apiKey, acc.steamId);
        const playtimeMinutes = pmap.get(appid) ?? null;
        return {
          steamId: acc.steamId,
          displayName: acc.displayName,
          playtimeMinutes,
        };
      } catch {
        return {
          steamId: acc.steamId,
          displayName: acc.displayName,
          playtimeMinutes: null,
        };
      }
    })
  );

  const ownedOrPlayed = players
    .filter((p) => p.playtimeMinutes !== null)
    .sort((a, b) => (b.playtimeMinutes || 0) - (a.playtimeMinutes || 0));

  return NextResponse.json({ ok: true, configured: true, players: ownedOrPlayed });
}
