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
      recommendations: recommendations.map((r) => ({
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
