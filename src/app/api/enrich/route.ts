import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { enrichQueue, games } from "@/db/schema";
import { fetchStoreAppDetails } from "@/lib/steam/appdetails";
import { fetchSteamSpyAppDetails } from "@/lib/steam/steamspy";
import { getEnrichProgress, upsertGameTags } from "@/lib/steam/sync-service";
import { invalidateLibraryCache } from "@/lib/cache";
import { requireHostAuth } from "@/lib/auth";
import { checkRateLimit, getTrustedClientIp } from "@/lib/security";

export async function GET() {
  return NextResponse.json({
    progress: getEnrichProgress(),
  });
}

export async function POST(req: Request) {
  const auth = requireHostAuth(req);
  if (auth.error) return auth.error;

  const rl = checkRateLimit("enrich", getTrustedClientIp(req), {
    limit: 15,
    windowMs: 60_000,
  });
  if (!rl.ok) {
    return NextResponse.json(
      { error: `Rate limit exceeded. Try again in ${rl.retryAfterSec}s.` },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  try {
    const body = (await req.json().catch(() => ({}))) as { batchSize?: number };
    const batchSize = Math.min(10, Math.max(1, Number(body.batchSize ?? 5)));

    const pendingRows = db
      .select()
      .from(enrichQueue)
      .where(eq(enrichQueue.status, "pending"))
      .limit(batchSize)
      .all();

    let processed = 0;
    let failed = 0;

    for (const item of pendingRows) {
      try {
        const [storeData, spyData] = await Promise.all([
          fetchStoreAppDetails(item.appid).catch(() => null),
          fetchSteamSpyAppDetails(item.appid).catch(() => null),
        ]);

        const now = Date.now();
        const updates: Record<string, unknown> = {
          enrichedAt: now,
        };

        if (storeData) {
          updates.name = storeData.name;
          updates.headerImage = storeData.headerImage;
          updates.isFree = storeData.isFree ? 1 : 0;
          updates.releaseDate = storeData.releaseDate;
          updates.platformsJson = JSON.stringify(storeData.platforms);
          updates.categoriesJson = JSON.stringify(storeData.categories);
          updates.genresJson = JSON.stringify(storeData.genres);
          updates.remotePlayTogether = storeData.remotePlayTogether ? 1 : 0;
          updates.onlineCoop = storeData.onlineCoop ? 1 : 0;
          updates.localCoop = storeData.localCoop ? 1 : 0;
        }

        if (spyData) {
          updates.positiveReviews = spyData.positive;
          updates.negativeReviews = spyData.negative;
          updates.reviewPct = spyData.reviewPct;
          updates.medianPlaytimeMinutes = spyData.medianPlaytimeMinutes;
          if (spyData.tags.length > 0) {
            upsertGameTags(item.appid, spyData.tags);
          }
        }

        db.update(games)
          .set(updates)
          .where(eq(games.appid, item.appid))
          .run();

        db.update(enrichQueue)
          .set({
            status: "done",
            attempts: item.attempts + 1,
            lastError: null,
          })
          .where(eq(enrichQueue.appid, item.appid))
          .run();

        processed++;
      } catch (err) {
        failed++;
        const nextAttempts = item.attempts + 1;
        db.update(enrichQueue)
          .set({
            status: nextAttempts >= 3 ? "failed" : "pending",
            attempts: nextAttempts,
            lastError: err instanceof Error ? err.message : "Enrichment error",
            nextRetryAt: Date.now() + 60_000 * nextAttempts,
          })
          .where(eq(enrichQueue.appid, item.appid))
          .run();
      }
    }

    if (processed > 0) invalidateLibraryCache();
    return NextResponse.json({
      ok: true,
      processed,
      failed,
      progress: getEnrichProgress(),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Enrichment batch failed" },
      { status: 500 }
    );
  }
}
