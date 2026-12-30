import { NextResponse } from "next/server";
import { desc, inArray } from "drizzle-orm";
import { db } from "@/db";
import { freeGameClaims, freeGames, games } from "@/db/schema";
import { fetchEpicFreeGamesTH } from "@/lib/providers/epic-free";
import { fetchCheapSharkFreeDeals } from "@/lib/providers/cheapshark";
import { fetchGamerPowerFreeGames } from "@/lib/providers/gamerpower";
import { checkRateLimit, singleflight } from "@/lib/security";

const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const FREE_GAMES_CACHE_HEADER = "public, max-age=60, stale-while-revalidate=300";

function normalizeTitle(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, "");
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const forceRefresh = searchParams.get("refresh") === "1";

    const existing = db.select().from(freeGames).all();
    const newestFetch = existing.reduce((max, r) => Math.max(max, r.fetchedAt), 0);
    let refreshCooldown = false;
    let shouldFetch = existing.length === 0 || Date.now() - newestFetch > CACHE_TTL_MS;

    if (forceRefresh) {
      const rl = checkRateLimit("free-games-refresh", "global", {
        limit: 1,
        windowMs: 60_000,
      });
      if (rl.ok) {
        shouldFetch = true;
      } else {
        refreshCooldown = true;
        shouldFetch = false;
      }
    }

    if (shouldFetch) {
      await singleflight("free-games-refresh", async () => {
        const [epicItems, sharkItems, gpItems] = await Promise.all([
          fetchEpicFreeGamesTH().catch(() => []),
          fetchCheapSharkFreeDeals().catch(() => []),
          fetchGamerPowerFreeGames().catch(() => []),
        ]);
        const seenTitles = new Set<string>();
        const merged = [...epicItems, ...sharkItems, ...gpItems].filter((item) => {
          const key = `${item.store}:${item.title.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 28)}`;
          if (seenTitles.has(key)) return false;
          seenTitles.add(key);
          return true;
        });
        const now = Date.now();

        if (merged.length > 0) {
          db.transaction(() => {
            for (const item of merged) {
              db.insert(freeGames)
                .values({
                  id: item.id,
                  title: item.title,
                  store: item.store,
                  url: item.url,
                  imageUrl: item.imageUrl,
                  isCoop: item.isCoop ? 1 : 0,
                  originalPriceText: item.originalPriceText,
                  startsAt: item.startsAt,
                  expiresAt: item.expiresAt,
                  fetchedAt: now,
                })
                .onConflictDoUpdate({
                  target: freeGames.id,
                  set: {
                    title: item.title,
                    url: item.url,
                    imageUrl: item.imageUrl,
                    isCoop: item.isCoop ? 1 : 0,
                    originalPriceText: item.originalPriceText,
                    startsAt: item.startsAt,
                    expiresAt: item.expiresAt,
                    fetchedAt: now,
                  },
                })
                .run();
            }
          });
        }
      });
    }

    const rows = db
      .select()
      .from(freeGames)
      .orderBy(desc(freeGames.fetchedAt))
      .all();

    const now = Date.now();
    const visibleRows = rows.filter(
      (r) => r.expiresAt === null || r.expiresAt > now - 24 * 60 * 60 * 1000
    );

    const ids = visibleRows.map((r) => r.id);
    const claimRows =
      ids.length > 0
        ? db
            .select()
            .from(freeGameClaims)
            .where(inArray(freeGameClaims.freeGameId, ids))
            .all()
        : [];
    const claimsByGame = new Map<string, string[]>();
    for (const c of claimRows) {
      const list = claimsByGame.get(c.freeGameId) ?? [];
      list.push(c.claimerName);
      claimsByGame.set(c.freeGameId, list);
    }

    const ownedTitles = new Set(
      db
        .select({ name: games.name })
        .from(games)
        .all()
        .map((g) => normalizeTitle(g.name))
    );

    const items = visibleRows.map((r) => ({
      id: r.id,
      title: r.title,
      store: r.store,
      url: r.url,
      imageUrl: r.imageUrl,
      isCoop: Boolean(r.isCoop),
      originalPriceText: r.originalPriceText,
      startsAt: r.startsAt,
      expiresAt: r.expiresAt,
      isUpcoming: Boolean(r.startsAt && r.startsAt > now),
      ownedOnSteam: ownedTitles.has(normalizeTitle(r.title)),
      claimedBy: claimsByGame.get(r.id) ?? [],
    }));

    const headers: Record<string, string> = {
      "Cache-Control": FREE_GAMES_CACHE_HEADER,
    };
    if (refreshCooldown) {
      headers["X-Refresh-Cooldown"] = "1";
    }
    return NextResponse.json(
      {
        items,
        lastFetchedAt: newestFetch || Date.now(),
      },
      { headers }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load free games" },
      { status: 500 }
    );
  }
}
