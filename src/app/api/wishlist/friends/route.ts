import { NextResponse } from "next/server";
import { db } from "@/db";
import { accounts } from "@/db/schema";

interface FriendsWishlistItem {
  appid: number;
  name: string;
  headerImage: string;
  friends: Array<{ steamId: string; displayName: string }>;
  friendCount: number;
}

let CACHE: { items: FriendsWishlistItem[]; fetchedAt: number; scannedAccounts: number } | null = null;
const TTL_MS = 1000 * 60 * 30; // 30 minutes

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const force = searchParams.get("refresh") === "1";

  if (!force && CACHE && Date.now() - CACHE.fetchedAt < TTL_MS) {
    return NextResponse.json({ ok: true, ...CACHE, cached: true });
  }

  try {
    const accRows = db
      .select({ steamId: accounts.steamId, displayName: accounts.displayName })
      .from(accounts)
      .all()
      .filter((a) => /^\d{17}$/.test(a.steamId) && !a.steamId.startsWith("7656119800000000"));

    const byAppId = new Map<number, Array<{ steamId: string; displayName: string }>>();
    let scannedAccounts = 0;

    await Promise.all(
      accRows.map(async (acc) => {
        try {
          const r = await fetch(
            `https://api.steampowered.com/IWishlistService/GetWishlist/v1/?steamid=${acc.steamId}`,
            { signal: AbortSignal.timeout(7000) }
          );
          if (!r.ok) return;
          const d = (await r.json()) as { response?: { items?: Array<{ appid: number }> } };
          const items = d.response?.items || [];
          if (items.length === 0) return;
          scannedAccounts += 1;
          for (const it of items.slice(0, 80)) {
            const list = byAppId.get(it.appid) || [];
            list.push(acc);
            byAppId.set(it.appid, list);
          }
        } catch {
          // skip private/failed wishlist
        }
      })
    );

    const topIds = Array.from(byAppId.entries())
      .sort((a, b) => b[1].length - a[1].length)
      .slice(0, 24);

    // Fetch names for top shared wishlisted games via Steam appdetails (lightweight batch)
    const enriched: FriendsWishlistItem[] = await Promise.all(
      topIds.map(async ([appid, friends]) => {
        let name = `App ${appid}`;
        try {
          const dr = await fetch(
            `https://store.steampowered.com/api/appdetails?appids=${appid}&filters=basic&cc=TH&l=english`,
            { signal: AbortSignal.timeout(4500) }
          );
          if (dr.ok) {
            const dd = (await dr.json()) as Record<string, { success?: boolean; data?: { name?: string } }>;
            const found = dd[String(appid)]?.data?.name;
            if (found) name = found;
          }
        } catch {
          // keep fallback name
        }
        return {
          appid,
          name,
          headerImage: `https://cdn.cloudflare.steamstatic.com/steam/apps/${appid}/header.jpg`,
          friends,
          friendCount: friends.length,
        };
      })
    );

    CACHE = { items: enriched, fetchedAt: Date.now(), scannedAccounts };
    return NextResponse.json({ ok: true, ...CACHE, cached: false });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to fetch friends wishlists" },
      { status: 500 }
    );
  }
}
