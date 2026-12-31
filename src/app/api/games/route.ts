import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  accounts,
  familyMembers,
  games,
  gameTags,
  hostedServers,
  nightHistory,
  tags,
  userGameMeta,
  users,
} from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { isPlayableTonight, safeJsonParse } from "@/lib/utils";
import { getEnrichProgress } from "@/lib/steam/sync-service";
import { getCatalogByAppId } from "@/lib/servers/catalog";
import { getLibraryCacheVersion } from "@/lib/cache";

interface CachedGameEntry {
  appid: number;
  name: string;
  headerImage: string | null;
  source: string;
  ownerSteamids: string[];
  ownerNames: string[];
  owners: Array<{
    steamId: string;
    displayName: string;
    avatarUrl: string | null;
    isPrimary: boolean;
    userDisplayName: string | null;
    userRole: "host" | "member" | null;
  }>;
  copyCount: number;
  playable: boolean;
  excludeReason: string | null;
  remotePlayTogether: boolean;
  onlineCoop: boolean;
  localCoop: boolean;
  playtimeMinutes: number;
  lastPlayedAt: number | null;
  acquiredAt: number | null;
  releaseDate: string | null;
  releaseTs: number;
  reviewPct: number | null;
  medianPlaytimeMinutes: number | null;
  platforms: { windows: boolean; mac: boolean; linux: boolean };
  genres: string[];
  isFree: boolean;
  tags: Array<{ name: string; votes: number }>;
  tagVoteMap: Map<string, number>;
  searchHaystack: string;
  status: string;
  sessionLength: string | null;
  notes: string;
  hostableServer: {
    catalogId: string;
    recommendedRamMb: number;
    defaultPort: number;
  } | null;
  activeServer: {
    id: string;
    name: string;
    status: string;
    hostPort: number;
  } | null;
}

interface SnapshotCache {
  key: string;
  version: number;
  enriched: CachedGameEntry[];
  accounts: Array<{
    steamId: string;
    displayName: string;
    avatarUrl: string | null;
    isPrimary: boolean;
    gameCount: number;
    userDisplayName: string | null;
    userRole: "host" | "member" | null;
  }>;
}

let snapshotCache: SnapshotCache | null = null;

function parseReleaseTimestamp(raw: string | null | undefined): number {
  if (!raw) return 0;
  const trimmed = raw.trim();
  if (!trimmed || /to be announced|coming soon|tba|tbd/i.test(trimmed)) return 0;
  const ms = Date.parse(trimmed);
  if (Number.isFinite(ms)) return ms;
  const yearMatch = trimmed.match(/\b(19|20)\d{2}\b/);
  return yearMatch ? Date.UTC(Number(yearMatch[0]), 0, 1) : 0;
}

function getLibrarySnapshot(): SnapshotCache {
  const dbKey = process.env.DATABASE_PATH || "default";
  const version = getLibraryCacheVersion();
  if (snapshotCache && snapshotCache.key === dbKey && snapshotCache.version === version) {
    return snapshotCache;
  }

  const allGames = db.select().from(games).all();
  const allMeta = db.select().from(userGameMeta).all();
  const metaByApp = new Map(allMeta.map((m) => [m.appid, m]));

  const allAccounts = db.select().from(accounts).all();
  const allUsers = db
    .select({
      displayName: users.displayName,
      role: users.role,
      steamId: users.steamId,
    })
    .from(users)
    .all();
  const userBySteam = new Map(
    allUsers.filter((u) => u.steamId).map((u) => [u.steamId!, u])
  );
  const accountObjMap = new Map(allAccounts.map((a) => [a.steamId, a]));
  const accountNameMap = new Map(allAccounts.map((a) => [a.steamId, a.displayName]));
  const gameCountBySteam = new Map<string, number>();

  const allServers = db.select().from(hostedServers).all();
  const serverByApp = new Map<number, (typeof allServers)[number]>();
  for (const srv of allServers) {
    if (srv.appid !== null && !serverByApp.has(srv.appid)) {
      serverByApp.set(srv.appid, srv);
    }
  }

  const tagRows = db
    .select({
      appid: gameTags.appid,
      tagName: tags.name,
      votes: gameTags.votes,
    })
    .from(gameTags)
    .innerJoin(tags, eq(gameTags.tagId, tags.id))
    .all();

  const tagsByApp = new Map<number, Array<{ name: string; votes: number }>>();
  for (const row of tagRows) {
    const list = tagsByApp.get(row.appid) ?? [];
    list.push({ name: row.tagName, votes: row.votes });
    tagsByApp.set(row.appid, list);
  }
  for (const list of tagsByApp.values()) {
    list.sort((a, b) => b.votes - a.votes);
  }

  const enriched: CachedGameEntry[] = allGames.map((g) => {
    const catalogEntry = getCatalogByAppId(g.appid);
    const meta = metaByApp.get(g.appid);
    const appTags = tagsByApp.get(g.appid) ?? [];
    const ownerSteamids = safeJsonParse<string[]>(g.ownerSteamidsJson, []);
    const platforms = safeJsonParse<{
      windows: boolean;
      mac: boolean;
      linux: boolean;
    }>(g.platformsJson, { windows: true, mac: false, linux: false });
    const genres = safeJsonParse<string[]>(g.genresJson, []);
    const srv = serverByApp.get(g.appid);
    const notes = meta?.notes || "";
    const tagVoteMap = new Map(appTags.map((t) => [t.name.toLowerCase(), t.votes]));

    return {
      appid: g.appid,
      name: g.name,
      headerImage: g.headerImage,
      source: g.source,
      ownerSteamids,
      ownerNames: ownerSteamids.map((id) => accountNameMap.get(id) || id),
      owners: ownerSteamids
        .map((id) => {
          gameCountBySteam.set(id, (gameCountBySteam.get(id) ?? 0) + 1);
          const acc = accountObjMap.get(id);
          const mapped = userBySteam.get(id);
          return {
            steamId: id,
            displayName: acc?.displayName || id,
            avatarUrl: acc?.avatarUrl || null,
            isPrimary: Boolean(acc?.isPrimary),
            userDisplayName: mapped?.displayName || null,
            userRole: mapped
              ? ((mapped.role === "host" ? "host" : "member") as "host" | "member")
              : null,
          };
        })
        .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary)),
      copyCount: g.copyCount,
      playable: Boolean(g.playable),
      excludeReason: g.excludeReason,
      remotePlayTogether: Boolean(g.remotePlayTogether),
      onlineCoop: Boolean(g.onlineCoop),
      localCoop: Boolean(g.localCoop),
      playtimeMinutes: g.playtimeMinutes,
      lastPlayedAt: g.lastPlayedAt,
      acquiredAt: g.acquiredAt,
      releaseDate: g.releaseDate,
      releaseTs: parseReleaseTimestamp(g.releaseDate),
      reviewPct: g.reviewPct,
      medianPlaytimeMinutes: g.medianPlaytimeMinutes,
      platforms,
      genres,
      isFree: Boolean(g.isFree),
      tags: appTags,
      tagVoteMap,
      searchHaystack: [g.name, notes, ...genres, ...appTags.map((t) => t.name)]
        .join(" ")
        .toLowerCase(),
      status: meta?.status || "none",
      sessionLength: meta?.sessionLength || null,
      notes,
      hostableServer: catalogEntry
        ? {
            catalogId: catalogEntry.id,
            recommendedRamMb: catalogEntry.recommendedRamMb,
            defaultPort: catalogEntry.defaultPort,
          }
        : null,
      activeServer: srv
        ? {
            id: srv.id,
            name: srv.name,
            status: srv.status,
            hostPort: srv.hostPort,
          }
        : null,
    };
  });

  const accountSummaries = allAccounts
    .map((a) => {
      const mapped = userBySteam.get(a.steamId);
      return {
        steamId: a.steamId,
        displayName: a.displayName,
        avatarUrl: a.avatarUrl || null,
        isPrimary: Boolean(a.isPrimary),
        gameCount: gameCountBySteam.get(a.steamId) ?? 0,
        userDisplayName: mapped?.displayName || null,
        userRole: mapped
          ? ((mapped.role === "host" ? "host" : "member") as "host" | "member")
          : null,
      };
    })
    .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary) || b.gameCount - a.gameCount);

  snapshotCache = {
    key: dbKey,
    version,
    enriched,
    accounts: accountSummaries,
  };
  return snapshotCache;
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const limitParam = Number(searchParams.get("limit") || "48");
    const limit = Number.isFinite(limitParam)
      ? Math.min(500, Math.max(1, Math.floor(limitParam)))
      : 48;
    const offsetParam = Number(searchParams.get("offset") || "0");
    const offset = Number.isFinite(offsetParam) ? Math.max(0, Math.floor(offsetParam)) : 0;

    // v2.1.0: Steam-only auth + Guest Quick View + Pending Stranger handling
    const sessionUser = getSessionUser(req);
    const emptyStats = {
      totalLibrary: 0,
      remotePlayCount: 0,
      onlineCoopCount: 0,
      familySharedCount: 0,
      hostableCount: 0,
      filteredCount: 0,
    };
    const emptyPagination = {
      limit,
      offset: 0,
      total: 0,
      hasMore: false,
    };

    if (!sessionUser) {
      return NextResponse.json({
        games: [],
        pagination: emptyPagination,
        accounts: [],
        stats: emptyStats,
        authRequired: true,
        waitingForHost: false,
        needsSteamLink: false,
        familyMemberSteamIds: 0,
      });
    }

    // Pending Stranger: signed in via Steam, not yet added to a Family by the Host
    if (!sessionUser.familyId && !sessionUser.isGuest) {
      return NextResponse.json({
        games: [],
        pagination: emptyPagination,
        accounts: [],
        stats: emptyStats,
        authRequired: false,
        waitingForHost: true,
        steamId: sessionUser.steamId ?? null,
        needsSteamLink: false,
        familyMemberSteamIds: 0,
      });
    }

    const allowedSteamIds = new Set<string>();
    if (sessionUser.familyId) {
      // 1) Registered/verified family members linked via family_members -> users
      const famRows = db
        .select({ steamId: users.steamId })
        .from(familyMembers)
        .innerJoin(users, eq(users.id, familyMembers.userId))
        .where(eq(familyMembers.familyId, sessionUser.familyId))
        .all();
      for (const r of famRows) {
        if (r.steamId) allowedSteamIds.add(r.steamId);
      }

      // 2) Host-added Steam accounts that may not have logged in yet
      const accRows = db
        .select({ steamId: accounts.steamId })
        .from(accounts)
        .where(eq(accounts.familyGroupId, sessionUser.familyId))
        .all();
      for (const a of accRows) {
        if (a.steamId) allowedSteamIds.add(a.steamId);
      }
    }
    if (sessionUser.familyId && sessionUser.steamId) {
      allowedSteamIds.add(sessionUser.steamId);
    }

    if (allowedSteamIds.size === 0) {
      return NextResponse.json({
        games: [],
        pagination: emptyPagination,
        accounts: [],
        stats: emptyStats,
        authRequired: false,
        waitingForHost: !sessionUser.familyId,
        needsSteamLink: !sessionUser.steamId,
        familyMemberSteamIds: 0,
        enrichProgress: getEnrichProgress(),
      });
    }

    const q = (searchParams.get("q") || "").trim().toLowerCase();
    const source = searchParams.get("source") || "all";
    const owner = (searchParams.get("owner") || "").trim();
    const mode = searchParams.get("mode") || "all";
    const squadSize = Math.max(0, Number(searchParams.get("squadSize") || "0"));
    const platform = searchParams.get("platform") || "all";
    const sessionLength = searchParams.get("sessionLength") || "all";
    const hideExcluded = searchParams.get("hideExcluded") !== "false";
    const hideFree = searchParams.get("hideFree") === "true";
    const unplayedOnly = searchParams.get("unplayedOnly") === "true";
    const hostableOnly = searchParams.get("hostableOnly") === "true";
    const cooldownSessions = Math.max(0, Number(searchParams.get("cooldownSessions") || "0"));
    const includeTags = (searchParams.get("includeTags") || "")
      .split(",")
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);
    const excludeTags = (searchParams.get("excludeTags") || "")
      .split(",")
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);
    const tagMode = searchParams.get("tagMode") === "or" ? "or" : "and";
    const sort = searchParams.get("sort") || "review_desc";

    const snapshot = getLibrarySnapshot();

    const mutedAppIds = new Set<number>();
    if (cooldownSessions > 0) {
      const recent = db
        .select({ appid: nightHistory.appid })
        .from(nightHistory)
        .orderBy(desc(nightHistory.playedAt))
        .limit(cooldownSessions)
        .all();
      for (const r of recent) mutedAppIds.add(r.appid);
    }

    let totalLibrary = 0;
    let remotePlayCount = 0;
    let onlineCoopCount = 0;
    let familySharedCount = 0;
    let hostableCount = 0;
    const scopedGameCountBySteam = new Map<string, number>();

    const filtered: Array<
      Omit<CachedGameEntry, "tagVoteMap" | "searchHaystack"> & { tagRelevanceScore: number }
    > = [];

    for (const g of snapshot.enriched) {
      const scopedOwnerSteamids = g.ownerSteamids.filter((id) => allowedSteamIds.has(id));
      if (scopedOwnerSteamids.length === 0) continue;

      totalLibrary++;
      if (g.remotePlayTogether) remotePlayCount++;
      if (g.onlineCoop) onlineCoopCount++;
      if (g.hostableServer) hostableCount++;
      const ownedByMe = Boolean(
        sessionUser.steamId && scopedOwnerSteamids.includes(sessionUser.steamId)
      );
      if (!ownedByMe) familySharedCount++;
      for (const id of scopedOwnerSteamids) {
        scopedGameCountBySteam.set(id, (scopedGameCountBySteam.get(id) ?? 0) + 1);
      }

      if (hideExcluded && !g.playable) continue;
      if (hideFree && g.isFree) continue;
      if (unplayedOnly && g.playtimeMinutes > 0) continue;
      if (hostableOnly && !g.hostableServer) continue;
      if (mutedAppIds.has(g.appid)) continue;

      if (source === "own" && !ownedByMe) continue;
      if (source === "family" && ownedByMe) continue;
      if (source === "playable" && !g.playable) continue;
      if (owner && owner !== "all" && !scopedOwnerSteamids.includes(owner)) continue;

      if (mode === "remote_play" && !g.remotePlayTogether) continue;
      if (mode === "online_coop" && !g.onlineCoop) continue;
      if (mode === "local_coop" && !g.localCoop) continue;
      if (mode === "single" && (g.onlineCoop || g.localCoop || g.remotePlayTogether)) continue;

      const scopedOwners = g.owners.filter((o) => allowedSteamIds.has(o.steamId));
      const scopedCopyCount = scopedOwnerSteamids.length;
      const scopedGame = {
        ...g,
        ownerSteamids: scopedOwnerSteamids,
        ownerNames: scopedOwners.map((o) => o.displayName),
        owners: scopedOwners,
        copyCount: scopedCopyCount,
        source: ownedByMe ? "own" : "family",
      };

      if (squadSize > 0 && !isPlayableTonight(scopedGame, squadSize)) continue;

      if (platform === "windows" && !g.platforms.windows) continue;
      if (platform === "mac" && !g.platforms.mac) continue;
      if (platform === "linux" && !g.platforms.linux) continue;

      if (sessionLength !== "all" && g.sessionLength !== sessionLength) continue;
      if (q && !g.searchHaystack.includes(q)) continue;

      let excluded = false;
      for (const ex of excludeTags) {
        if (g.tagVoteMap.has(ex)) {
          excluded = true;
          break;
        }
      }
      if (excluded) continue;

      let tagRelevanceScore = 0;
      if (includeTags.length > 0) {
        if (tagMode === "and") {
          let allMatch = true;
          for (const inc of includeTags) {
            if (!g.tagVoteMap.has(inc)) {
              allMatch = false;
              break;
            }
          }
          if (!allMatch) continue;
        } else if (!includeTags.some((inc) => g.tagVoteMap.has(inc))) {
          continue;
        }
        tagRelevanceScore = includeTags.reduce(
          (sum, inc) => sum + (g.tagVoteMap.get(inc) ?? 0),
          0
        );
      }

      const { tagVoteMap: _tv, searchHaystack: _sh, ...publicGame } = scopedGame;
      filtered.push({ ...publicGame, tagRelevanceScore });
    }

    filtered.sort((a, b) => {
      switch (sort) {
        case "name_desc":
          return b.name.localeCompare(a.name);
        case "most_played":
          return (
            b.playtimeMinutes - a.playtimeMinutes ||
            (b.reviewPct ?? -1) - (a.reviewPct ?? -1) ||
            a.name.localeCompare(b.name)
          );
        case "least_played":
          return (
            a.playtimeMinutes - b.playtimeMinutes ||
            (b.reviewPct ?? -1) - (a.reviewPct ?? -1) ||
            a.name.localeCompare(b.name)
          );
        case "recently_acquired":
          return (b.acquiredAt ?? 0) - (a.acquiredAt ?? 0) || a.name.localeCompare(b.name);
        case "copies_desc":
          return (
            b.copyCount - a.copyCount ||
            (b.reviewPct ?? -1) - (a.reviewPct ?? -1) ||
            a.name.localeCompare(b.name)
          );
        case "review_desc":
          return (
            (b.reviewPct ?? -1) - (a.reviewPct ?? -1) ||
            b.playtimeMinutes - a.playtimeMinutes ||
            a.name.localeCompare(b.name)
          );
        case "release_desc":
          return (b.releaseTs ?? 0) - (a.releaseTs ?? 0) || a.name.localeCompare(b.name);
        case "session_asc": {
          const order = { quick: 1, medium: 2, deep: 3 };
          const av = a.sessionLength ? order[a.sessionLength as keyof typeof order] ?? 4 : 4;
          const bv = b.sessionLength ? order[b.sessionLength as keyof typeof order] ?? 4 : 4;
          return (
            av - bv ||
            (b.reviewPct ?? -1) - (a.reviewPct ?? -1) ||
            a.name.localeCompare(b.name)
          );
        }
        case "relevance":
          return (
            b.tagRelevanceScore - a.tagRelevanceScore ||
            (b.reviewPct ?? -1) - (a.reviewPct ?? -1) ||
            a.name.localeCompare(b.name)
          );
        case "name_asc":
        default:
          return a.name.localeCompare(b.name);
      }
    });

    const pagedGames = filtered.slice(offset, offset + limit);
    const scopedAccounts = snapshot.accounts
      .filter((a) => allowedSteamIds.has(a.steamId))
      .map((a) => ({
        ...a,
        gameCount: scopedGameCountBySteam.get(a.steamId) ?? 0,
      }));

    return NextResponse.json({
      games: pagedGames,
      pagination: {
        limit,
        offset,
        total: filtered.length,
        hasMore: offset + pagedGames.length < filtered.length,
      },
      accounts: scopedAccounts,
      stats: {
        totalLibrary,
        remotePlayCount,
        onlineCoopCount,
        familySharedCount,
        hostableCount,
        filteredCount: filtered.length,
      },
      authRequired: false,
      waitingForHost: false,
      needsSteamLink: !sessionUser.steamId,
      familyMemberSteamIds: allowedSteamIds.size,
      enrichProgress: getEnrichProgress(),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to query games" },
      { status: 500 }
    );
  }
}
