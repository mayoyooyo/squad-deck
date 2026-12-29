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

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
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
    const q = (searchParams.get("q") || "").trim();
    const minReviewParam = searchParams.get("minReviewPct");
    const minReviewPct =
      minReviewParam && Number(minReviewParam) > 0
        ? Number(minReviewParam)
        : null;

    const ownedRows = db.select().from(games).all();
    const ownedAppIds = new Set(ownedRows.map((g) => g.appid));

    // Fetch live Steam Store featured categories (specials + top sellers in THB)
    let steamFeatured: DiscoverCandidate[] = [];
    try {
      const fr = await fetch(
        "https://store.steampowered.com/api/featuredcategories?cc=TH&l=english",
        {
          headers: { "User-Agent": "SquadDeck/0.9.3" },
          signal: AbortSignal.timeout(7000),
        }
      );
      if (fr.ok) {
        const fd = (await fr.json()) as {
          specials?: { items?: Array<{ id: number; name: string; header_image?: string; large_capsule_image?: string; final_price?: number; discount_percent?: number }> };
          top_sellers?: { items?: Array<{ id: number; name: string; header_image?: string; large_capsule_image?: string; final_price?: number; discount_percent?: number }> };
        };
        const raw = [...(fd.specials?.items || []), ...(fd.top_sellers?.items || [])];
        const seen = new Set<number>();
        for (const item of raw) {
          if (!item?.id || seen.has(item.id) || ownedAppIds.has(item.id)) continue;
          seen.add(item.id);
          steamFeatured.push({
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
            tags: item.discount_percent ? ["On Sale", "Co-op"] : ["Top Seller"],
          });
        }
      }
    } catch {
      // keep curated catalog if Steam featured API is unavailable
    }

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
      const playBoost = Math.log10((gamePlaytimeMap.get(row.appid) ?? 60) + 10);
      const prev = tagWeights.get(row.tagName) ?? 0;
      tagWeights.set(row.tagName, prev + row.votes * playBoost);
    }

    const libraryProfile = Array.from(tagWeights.entries())
      .map(([tagName, weight]) => ({ tagName, weight }))
      .sort((a, b) => b.weight - a.weight)
      .slice(0, 15);

    const cachedRows = db.select().from(discoverCache).all();
    const candidateMap = new Map<number, DiscoverCandidate>();

    for (const c of CURATED_DISCOVER_CATALOG) {
      candidateMap.set(c.appid, c);
    }
    for (const row of cachedRows) {
      candidateMap.set(row.appid, {
        appid: row.appid,
        name: row.name,
        headerImage: row.headerImage || "",
        remotePlayTogether: Boolean(row.remotePlayTogether),
        onlineCoop: Boolean(row.onlineCoop),
        reviewPct: row.reviewPct,
        priceThb: row.priceThb,
        discountPct: row.discountPct,
        tags: safeJsonParse<string[]>(row.tagsJson, []),
      });
    }

    // Live Steam Store search when query is provided
    let liveSearchResults: Array<DiscoverCandidate & { score: number; matchedTags: string[]; reason: string }> = [];
    if (q.length >= 2) {
      try {
        const searchUrl = `https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(
          q
        )}&l=english&cc=TH`;
        const sr = await fetch(searchUrl, {
          headers: { "User-Agent": "SquadDeck/0.9.2" },
          signal: AbortSignal.timeout(7000),
        });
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
            .map((item) => {
              const priceThb = item.price?.final ?? null;
              const discountPct = item.price?.discount_percent ?? 0;
              return {
                appid: item.id,
                name: item.name,
                headerImage:
                  item.tiny_image ||
                  `https://cdn.cloudflare.steamstatic.com/steam/apps/${item.id}/header.jpg`,
                remotePlayTogether: false,
                onlineCoop: true,
                reviewPct: null,
                priceThb,
                discountPct,
                tags: ["Steam Search"],
                score: 95,
                matchedTags: [q],
                reason: `Live Steam Store search for "${q}"`,
              };
            })
            .filter((c) => {
              if (onSaleOnly && c.discountPct <= 0) return false;
              if (maxPriceThb !== null && c.priceThb !== null && c.priceThb > maxPriceThb * 100) return false;
              return true;
            });
        }
      } catch {
        // fall back to local catalog filtering
      }
    }

    // Pull top-rated live Steam deals globally from CheapShark (converts rough USD -> THB satang for consistent UI)
    try {
      const csr = await fetch(
        "https://www.cheapshark.com/api/1.0/deals?storeID=1,7,11,15,25&sortBy=Deal%20Rating&pageSize=50&onSale=1&metacritic=70",
        {
          headers: { "User-Agent": "SquadDeck/0.9.4" },
          signal: AbortSignal.timeout(7000),
        }
      );
      if (csr.ok) {
        const deals = (await csr.json()) as Array<{
          title?: string;
          steamAppID?: string | null;
          salePrice?: string;
          savings?: string;
          steamRatingPercent?: string;
          thumb?: string;
        }>;
        for (const d of deals) {
          const appid = d.steamAppID ? Number(d.steamAppID) : 0;
          if (!appid || !d.title || ownedAppIds.has(appid) || candidateMap.has(appid)) continue;
          const usd = Number(d.salePrice || "0");
          const priceThbSatang = Number.isFinite(usd) && usd > 0 ? Math.round(usd * 34 * 100) : null;
          const discountPct = Math.round(Number(d.savings || "0"));
          const rating = d.steamRatingPercent ? Number(d.steamRatingPercent) : null;
          candidateMap.set(appid, {
            appid,
            name: d.title,
            headerImage: `https://cdn.cloudflare.steamstatic.com/steam/apps/${appid}/header.jpg`,
            remotePlayTogether: false,
            onlineCoop: true,
            reviewPct: Number.isFinite(rating) && rating! > 0 ? rating : null,
            priceThb: priceThbSatang,
            discountPct,
            tags: discountPct >= 50 ? ["Hot Deal", "Steam Sale"] : ["Steam Deal"],
          });
        }
      }
    } catch {
      // ignore if CheapShark is temporarily unavailable
    }

    for (const sf of steamFeatured) {
      if (!candidateMap.has(sf.appid)) candidateMap.set(sf.appid, sf);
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

    return NextResponse.json({
      topLibraryTags: libraryProfile.slice(0, 8).map((p) => p.tagName),
      recommendations: (q.length >= 2 && liveSearchResults.length > 0 ? liveSearchResults : q.length >= 2 ? recommendations.filter((r) => r.name.toLowerCase().includes(q.toLowerCase())) : recommendations).map((r) => ({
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
