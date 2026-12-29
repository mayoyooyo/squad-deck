import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import {
  discoverCache,
  games,
  gameTags,
  squadWishlist,
  tags,
} from "@/db/schema";
import { CURATED_DISCOVER_CATALOG } from "@/lib/steam/demo-seed";
import {
  rankDiscoverCandidates,
  type DiscoverCandidate,
} from "@/lib/steam/recommender";
import { safeJsonParse } from "@/lib/utils";

interface DealsCacheEntry {
  items: DiscoverCandidate[];
  fetchedAt: number;
}

let DEALS_CACHE: DealsCacheEntry | null = null;
const DEALS_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours (refresh once daily)


async function enrichDiscoverTags(items: DiscoverCandidate[]): Promise<void> {
  // Enrich up to 40 top deals in polite small chunks so discover_cache gets real SteamSpy genre tags
  const targets = items.slice(0, 40);
  const now = Date.now();
  for (const item of targets) {
    try {
      const r = await fetch(
        `https://steamspy.com/api.php?request=appdetails&appid=${item.appid}`,
        { signal: AbortSignal.timeout(6000) }
      );
      if (!r.ok) continue;
      const d = (await r.json()) as {
        tags?: Record<string, number> | unknown[];
        positive?: number;
        negative?: number;
      };
      const tagEntries =
        d.tags && !Array.isArray(d.tags) && typeof d.tags === "object"
          ? Object.entries(d.tags)
              .filter(([, v]) => typeof v === "number" && v > 0)
              .sort((a, b) => Number(b[1]) - Number(a[1]))
              .slice(0, 6)
              .map(([k]) => k)
          : [];
      const pos = Number(d.positive || 0);
      const neg = Number(d.negative || 0);
      const reviewPct = pos + neg > 0 ? Math.round((pos / (pos + neg)) * 1000) / 10 : item.reviewPct;
      if (tagEntries.length > 0) {
        item.tags = tagEntries;
        item.reviewPct = reviewPct;
        db.insert(discoverCache)
          .values({
            appid: item.appid,
            name: item.name,
            headerImage: item.headerImage,
            remotePlayTogether: item.remotePlayTogether ? 1 : 0,
            onlineCoop: item.onlineCoop ? 1 : 0,
            reviewPct: reviewPct,
            priceThb: item.priceThb,
            discountPct: item.discountPct,
            tagsJson: JSON.stringify(tagEntries),
            fetchedAt: now,
          })
          .onConflictDoUpdate({
            target: discoverCache.appid,
            set: {
              tagsJson: JSON.stringify(tagEntries),
              reviewPct: reviewPct,
              priceThb: item.priceThb,
              discountPct: item.discountPct,
              fetchedAt: now,
            },
          })
          .run();
      }
      await new Promise((res) => setTimeout(res, 180));
    } catch {
      // ignore individual SteamSpy errors
    }
  }
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const q = (searchParams.get("q") || "").trim();
    const forceRefresh = searchParams.get("refresh") === "1";
    const customTags = (searchParams.get("tags") || "")
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);
    const onSaleOnly = searchParams.get("onSaleOnly") === "true";
    const maxPriceParam = searchParams.get("maxPriceThb");
    const maxPriceThb =
      maxPriceParam && Number(maxPriceParam) > 0 ? Number(maxPriceParam) : null;
    const remotePlayOnly = searchParams.get("remotePlayOnly") === "true";
    const onlineCoopOnly = searchParams.get("onlineCoopOnly") === "true";
    const minReviewParam = searchParams.get("minReviewPct");
    const minReviewPct =
      minReviewParam && Number(minReviewParam) > 0
        ? Number(minReviewParam)
        : null;

    const ownedRows = db.select().from(games).all();
    const ownedAppIds = new Set(ownedRows.map((g) => g.appid));

    const tagWeights = new Map<string, number>();
    const gamePlaytimeMap = new Map(
      ownedRows.map((g) => [g.appid, Math.max(60, g.playtimeMinutes)])
    );

    const allTagRows = db
      .select({
        appid: gameTags.appid,
        tagName: tags.name,
        votes: gameTags.votes,
      })
      .from(gameTags)
      .innerJoin(tags, eq(gameTags.tagId, tags.id))
      .all();

    for (const row of allTagRows) {
      const playtimeBoost = Math.log1p(gamePlaytimeMap.get(row.appid) ?? 60);
      const contribution = Math.log1p(Math.max(1, row.votes)) * playtimeBoost;
      tagWeights.set(row.tagName, (tagWeights.get(row.tagName) ?? 0) + contribution);
    }

    const libraryProfile = Array.from(tagWeights.entries())
      .map(([tagName, weight]) => ({ tagName, weight }))
      .sort((a, b) => b.weight - a.weight);

    const candidateMap = new Map<number, DiscoverCandidate>();

    for (const c of CURATED_DISCOVER_CATALOG) {
      candidateMap.set(c.appid, c);
    }

    const cachedRows = db.select().from(discoverCache).all();
    for (const row of cachedRows) {
      candidateMap.set(row.appid, {
        appid: row.appid,
        name: row.name,
        headerImage:
          row.headerImage ||
          `https://cdn.cloudflare.steamstatic.com/steam/apps/${row.appid}/header.jpg`,
        remotePlayTogether: row.remotePlayTogether === 1,
        onlineCoop: row.onlineCoop === 1,
        reviewPct: row.reviewPct,
        priceThb: row.priceThb,
        discountPct: row.discountPct,
        tags: safeJsonParse<string[]>(row.tagsJson, []),
      });
    }

    // 24-hour cached multi-source deals aggregator (Steam TH + CheapShark multi-store)
    let liveDeals: DiscoverCandidate[] = [];
    if (!forceRefresh && DEALS_CACHE && Date.now() - DEALS_CACHE.fetchedAt < DEALS_TTL_MS) {
      liveDeals = DEALS_CACHE.items;
    } else {
      const freshMap = new Map<number, DiscoverCandidate>();
      const [steamFeatRes, csRatingRes, csSavingsRes, csMetaRes] = await Promise.all([
        fetch("https://store.steampowered.com/api/featuredcategories?cc=TH&l=english", {
          headers: { "User-Agent": "SquadDeck/0.9.4" },
          signal: AbortSignal.timeout(7000),
        }).catch(() => null),
        fetch(
          "https://www.cheapshark.com/api/1.0/deals?storeID=1,7,11,15,25&sortBy=Deal%20Rating&pageSize=60&onSale=1&metacritic=70",
          {
            headers: { "User-Agent": "SquadDeck/0.9.4" },
            signal: AbortSignal.timeout(7000),
          }
        ).catch(() => null),
        fetch(
          "https://www.cheapshark.com/api/1.0/deals?storeID=1,7,11,15,25&sortBy=Savings&pageSize=40&onSale=1&metacritic=75",
          {
            headers: { "User-Agent": "SquadDeck/0.9.4" },
            signal: AbortSignal.timeout(7000),
          }
        ).catch(() => null),
        fetch(
          "https://www.cheapshark.com/api/1.0/deals?storeID=1,7,11,15,25&sortBy=Metacritic&pageSize=40&onSale=1&steamRating=80",
          {
            headers: { "User-Agent": "SquadDeck/0.9.4" },
            signal: AbortSignal.timeout(7000),
          }
        ).catch(() => null),
      ]);

      if (steamFeatRes && steamFeatRes.ok) {
        const fd = (await steamFeatRes.json()) as {
          specials?: {
            items?: Array<{
              id: number;
              name: string;
              header_image?: string;
              large_capsule_image?: string;
              final_price?: number;
              discount_percent?: number;
            }>;
          };
          top_sellers?: {
            items?: Array<{
              id: number;
              name: string;
              header_image?: string;
              large_capsule_image?: string;
              final_price?: number;
              discount_percent?: number;
            }>;
          };
        };
        for (const item of [...(fd.specials?.items || []), ...(fd.top_sellers?.items || [])]) {
          if (!item?.id || freshMap.has(item.id)) continue;
          freshMap.set(item.id, {
            appid: item.id,
            name: item.name,
            headerImage:
              item.header_image ||
              item.large_capsule_image ||
              `https://cdn.cloudflare.steamstatic.com/steam/apps/${item.id}/header.jpg`,
            remotePlayTogether: false,
            onlineCoop: true,
            reviewPct: null,
            priceThb: typeof item.final_price === "number" ? item.final_price : null,
            discountPct: item.discount_percent ?? 0,
            tags: item.discount_percent ? ["Steam TH", "On Sale"] : ["Top Seller"],
          });
        }
      }

      for (const r of [csRatingRes, csSavingsRes, csMetaRes]) {
        if (!r || !r.ok) continue;
        const deals = (await r.json().catch(() => [])) as Array<{
          title?: string;
          steamAppID?: string | null;
          salePrice?: string;
          savings?: string;
          steamRatingPercent?: string;
        }>;
        for (const d of deals) {
          const appid = d.steamAppID ? Number(d.steamAppID) : 0;
          if (!appid || !d.title || freshMap.has(appid)) continue;
          const usd = Number(d.salePrice || "0");
          const discountPct = Math.round(Number(d.savings || "0"));
          const rating = d.steamRatingPercent ? Number(d.steamRatingPercent) : null;
          freshMap.set(appid, {
            appid,
            name: d.title,
            headerImage: `https://cdn.cloudflare.steamstatic.com/steam/apps/${appid}/header.jpg`,
            remotePlayTogether: false,
            onlineCoop: true,
            reviewPct: Number.isFinite(rating) && rating! > 0 ? rating : null,
            priceThb: Number.isFinite(usd) && usd > 0 ? Math.round(usd * 34 * 100) : null,
            discountPct,
            tags: discountPct >= 60 ? ["Hot Deal", "Steam Sale"] : ["Global Deal"],
          });
        }
      }

      if (freshMap.size > 0) {
        const list = Array.from(freshMap.values());
        DEALS_CACHE = { items: list, fetchedAt: Date.now() };
        // Kick off polite background SteamSpy tag enrichment once every 24h
        void enrichDiscoverTags(list);
      }
      liveDeals = Array.from(freshMap.values());
    }

    for (const d of liveDeals) {
      if (!candidateMap.has(d.appid)) candidateMap.set(d.appid, d);
    }

    // Live Steam Store search when query is provided
    let liveSearchResults: Array<
      DiscoverCandidate & { score: number; matchedTags: string[]; reason: string }
    > = [];
    if (q.length >= 2) {
      try {
        const sr = await fetch(
          `https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(
            q
          )}&l=english&cc=TH`,
          {
            headers: { "User-Agent": "SquadDeck/0.9.4" },
            signal: AbortSignal.timeout(7000),
          }
        );
        if (sr.ok) {
          const sd = (await sr.json()) as {
            items?: Array<{
              id: number;
              name: string;
              tiny_image?: string;
              price?: { final?: number; discount_percent?: number };
            }>;
          };
          liveSearchResults = (sd.items || [])
            .filter((item) => !ownedAppIds.has(item.id))
            .map((item) => ({
              appid: item.id,
              name: item.name,
              headerImage:
                item.tiny_image ||
                `https://cdn.cloudflare.steamstatic.com/steam/apps/${item.id}/header.jpg`,
              remotePlayTogether: false,
              onlineCoop: true,
              reviewPct: null,
              priceThb: item.price?.final ?? null,
              discountPct: item.price?.discount_percent ?? 0,
              tags: ["Steam Search"],
              score: 95,
              matchedTags: [q],
              reason: `Steam Store search for "${q}"`,
            }))
            .filter((c) => {
              if (onSaleOnly && c.discountPct <= 0) return false;
              if (maxPriceThb !== null && c.priceThb !== null && c.priceThb > maxPriceThb * 100) {
                return false;
              }
              return true;
            });
        }
      } catch {
        // fallback to local filtering
      }
    }

    const recommendations = rankDiscoverCandidates(
      Array.from(candidateMap.values()),
      ownedAppIds,
      libraryProfile,
      {
        customTags,
        onSaleOnly,
        maxPriceThb,
        remotePlayOnly,
        onlineCoopOnly,
        minReviewPct,
      }
    );

    const singleCopyAdvisor = ownedRows
      .filter(
        (g) =>
          g.playable === 1 &&
          g.copyCount === 1 &&
          g.onlineCoop === 1 &&
          g.remotePlayTogether === 0
      )
      .map((g) => ({
        appid: g.appid,
        name: g.name,
        headerImage: g.headerImage,
        copyCount: g.copyCount,
        reviewPct: g.reviewPct,
        playtimeMinutes: g.playtimeMinutes,
        source: g.source,
      }));

    const wishlistRows = db.select().from(squadWishlist).all();
    const wishlistMap = new Map(wishlistRows.map((w) => [w.appid, w]));

    const finalRecs =
      q.length >= 2 && liveSearchResults.length > 0
        ? liveSearchResults
        : q.length >= 2
          ? recommendations.filter((r) => r.name.toLowerCase().includes(q.toLowerCase()))
          : recommendations;

    return NextResponse.json({
      topLibraryTags: libraryProfile.slice(0, 8).map((p) => p.tagName),
      dealsCachedAt: DEALS_CACHE?.fetchedAt ?? null,
      recommendations: finalRecs.map((r) => ({
        ...r,
        inWishlist: wishlistMap.has(r.appid),
      })),
      singleCopyAdvisor: singleCopyAdvisor.map((g) => ({
        ...g,
        inWishlist: wishlistMap.has(g.appid),
      })),
      wishlistCount: wishlistRows.length,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Discover query failed" },
      { status: 500 }
    );
  }
}
