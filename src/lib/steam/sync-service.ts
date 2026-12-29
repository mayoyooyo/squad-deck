import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  accounts,
  enrichQueue,
  games,
  gameTags,
  tags,
  userGameMeta,
} from "@/db/schema";
import { APP_CONFIG } from "@/lib/config";
import { invalidateLibraryCache } from "@/lib/cache";
import { steamHeaderUrl } from "@/lib/utils";
import type { NormalizedLibraryApp } from "./family";
import { DEMO_ACCOUNTS, DEMO_GAMES } from "./demo-seed";

export function upsertLibraryApps(apps: NormalizedLibraryApp[]): {
  syncedCount: number;
  queuedForEnrichment: number;
} {
  return db.transaction(() => {
    const now = Date.now();
    let queued = 0;

    for (const app of apps) {
      const existing = db
        .select({ enrichedAt: games.enrichedAt })
        .from(games)
        .where(eq(games.appid, app.appid))
        .get();

      db.insert(games)
        .values({
          appid: app.appid,
          name: app.name,
          headerImage: app.headerImage,
          source: app.source,
          ownerSteamidsJson: JSON.stringify(app.ownerSteamids),
          copyCount: app.copyCount,
          playable: app.playable ? 1 : 0,
          excludeReason: app.excludeReason,
          playtimeMinutes: app.playtimeMinutes,
          lastPlayedAt: app.lastPlayedAt,
          acquiredAt: app.acquiredAt,
        })
        .onConflictDoUpdate({
          target: games.appid,
          set: {
            name: app.name,
            headerImage: app.headerImage,
            source: app.source,
            ownerSteamidsJson: JSON.stringify(app.ownerSteamids),
            copyCount: app.copyCount,
            playable: app.playable ? 1 : 0,
            excludeReason: app.excludeReason,
            playtimeMinutes: app.playtimeMinutes,
            lastPlayedAt: app.lastPlayedAt,
            acquiredAt: app.acquiredAt,
          },
        })
        .run();

      const needsEnrich =
        !existing?.enrichedAt || now - existing.enrichedAt > APP_CONFIG.ENRICH_TTL_MS;

      if (needsEnrich) {
        db.insert(enrichQueue)
          .values({
            appid: app.appid,
            status: "pending",
            attempts: 0,
            lastError: null,
            nextRetryAt: null,
          })
          .onConflictDoUpdate({
            target: enrichQueue.appid,
            set: {
              status: "pending",
              lastError: null,
              nextRetryAt: null,
            },
          })
          .run();
        queued++;
      }
    }

    invalidateLibraryCache();
    return { syncedCount: apps.length, queuedForEnrichment: queued };
  });
}

export function upsertGameTags(
  appid: number,
  tagList: Array<{ name: string; votes: number }>
): void {
  for (const t of tagList) {
    const cleanName = t.name.trim();
    if (!cleanName) continue;

    db.insert(tags)
      .values({ name: cleanName })
      .onConflictDoNothing({ target: tags.name })
      .run();

    const tagRow = db
      .select({ id: tags.id })
      .from(tags)
      .where(eq(tags.name, cleanName))
      .get();

    if (!tagRow) continue;

    db.insert(gameTags)
      .values({
        appid,
        tagId: tagRow.id,
        votes: t.votes,
      })
      .onConflictDoUpdate({
        target: [gameTags.appid, gameTags.tagId],
        set: { votes: t.votes },
      })
      .run();
  }
}

export function seedDemoLibrary(): { gamesSeeded: number; accountsSeeded: number } {
  return db.transaction(() => {
    const now = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;

    for (const acc of DEMO_ACCOUNTS) {
      db.insert(accounts)
        .values({
          steamId: acc.steamId,
          displayName: acc.displayName,
          avatarUrl: null,
          isPrimary: acc.isPrimary,
          familyGroupId: acc.familyGroupId,
          lastSyncedAt: now,
        })
        .onConflictDoUpdate({
          target: accounts.steamId,
          set: {
            displayName: acc.displayName,
            isPrimary: acc.isPrimary,
            familyGroupId: acc.familyGroupId,
            lastSyncedAt: now,
          },
        })
        .run();
    }

    for (const g of DEMO_GAMES) {
      const totalReviews = g.positiveReviews + g.negativeReviews;
      const reviewPct =
        totalReviews > 0
          ? Math.round((g.positiveReviews / totalReviews) * 1000) / 10
          : null;

      const categories: Array<{ id: number; description: string }> = [];
      if (g.remotePlayTogether)
        categories.push({ id: 44, description: "Remote Play Together" });
      if (g.onlineCoop) categories.push({ id: 38, description: "Online Co-op" });
      if (g.localCoop)
        categories.push({ id: 39, description: "Shared/Split Screen Co-op" });
      if (g.onlineCoop || g.localCoop)
        categories.push({ id: 9, description: "Co-op" });

      db.insert(games)
        .values({
          appid: g.appid,
          name: g.name,
          headerImage: steamHeaderUrl(g.appid),
          source: g.source,
          ownerSteamidsJson: JSON.stringify(g.ownerSteamids),
          copyCount: g.copyCount,
          playable: g.playable ? 1 : 0,
          excludeReason: g.excludeReason,
          remotePlayTogether: g.remotePlayTogether ? 1 : 0,
          onlineCoop: g.onlineCoop ? 1 : 0,
          localCoop: g.localCoop ? 1 : 0,
          playtimeMinutes: g.playtimeMinutes,
          lastPlayedAt:
            g.lastPlayedDaysAgo !== null ? now - g.lastPlayedDaysAgo * dayMs : null,
          acquiredAt: now - g.acquiredDaysAgo * dayMs,
          releaseDate: g.releaseDate,
          positiveReviews: g.positiveReviews,
          negativeReviews: g.negativeReviews,
          reviewPct,
          medianPlaytimeMinutes: g.medianPlaytimeMinutes,
          platformsJson: JSON.stringify(g.platforms),
          categoriesJson: JSON.stringify(categories),
          genresJson: JSON.stringify(g.genres),
          isFree: g.isFree ? 1 : 0,
          enrichedAt: now,
        })
        .onConflictDoUpdate({
          target: games.appid,
          set: {
            name: g.name,
            source: g.source,
            ownerSteamidsJson: JSON.stringify(g.ownerSteamids),
            copyCount: g.copyCount,
            playable: g.playable ? 1 : 0,
            remotePlayTogether: g.remotePlayTogether ? 1 : 0,
            onlineCoop: g.onlineCoop ? 1 : 0,
            localCoop: g.localCoop ? 1 : 0,
            playtimeMinutes: g.playtimeMinutes,
            lastPlayedAt:
              g.lastPlayedDaysAgo !== null ? now - g.lastPlayedDaysAgo * dayMs : null,
            acquiredAt: now - g.acquiredDaysAgo * dayMs,
            positiveReviews: g.positiveReviews,
            negativeReviews: g.negativeReviews,
            reviewPct,
            enrichedAt: now,
          },
        })
        .run();

      upsertGameTags(g.appid, g.tags);

      // Only insert default meta if user hasn't customized it yet (preserves notes across resyncs!)
      const existingMeta = db
        .select({ appid: userGameMeta.appid })
        .from(userGameMeta)
        .where(eq(userGameMeta.appid, g.appid))
        .get();

      if (!existingMeta) {
        db.insert(userGameMeta)
          .values({
            appid: g.appid,
            status: g.playtimeMinutes === 0 ? "want" : "installed",
            sessionLength: g.defaultSessionLength,
            notes: g.defaultNotes ?? "",
            updatedAt: now,
          })
          .run();
      }

      db.insert(enrichQueue)
        .values({
          appid: g.appid,
          status: "done",
          attempts: 1,
          lastError: null,
          nextRetryAt: null,
        })
        .onConflictDoUpdate({
          target: enrichQueue.appid,
          set: { status: "done", lastError: null },
        })
        .run();
    }

    invalidateLibraryCache();
    return {
      gamesSeeded: DEMO_GAMES.length,
      accountsSeeded: DEMO_ACCOUNTS.length,
    };
  });
}

export function getEnrichProgress() {
  const rows = db
    .select({
      status: enrichQueue.status,
      count: sql<number>`count(*)`,
    })
    .from(enrichQueue)
    .groupBy(enrichQueue.status)
    .all();

  let done = 0;
  let pending = 0;
  let failed = 0;
  for (const r of rows) {
    if (r.status === "done") done = Number(r.count);
    if (r.status === "pending") pending = Number(r.count);
    if (r.status === "failed") failed = Number(r.count);
  }
  return {
    done,
    pending,
    failed,
    total: done + pending + failed,
  };
}
