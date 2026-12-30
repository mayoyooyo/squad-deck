import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  accounts,
  games,
  gameTags,
  hostedServers,
  tags,
  userGameMeta,
  users,
} from "@/db/schema";
import { safeJsonParse } from "@/lib/utils";
import { getCatalogByAppId } from "@/lib/servers/catalog";
import { invalidateLibraryCache } from "@/lib/cache";
import { requireMemberAuth } from "@/lib/auth";

const PatchMetaSchema = z.object({
  status: z
    .enum(["none", "want", "active", "installed", "done", "skip"])
    .optional(),
  sessionLength: z.enum(["quick", "medium", "deep"]).nullable().optional(),
  notes: z.string().max(10000).optional(),
});

export async function GET(
  _req: Request,
  context: { params: Promise<{ appid: string }> }
) {
  const { appid: appidStr } = await context.params;
  const appid = Number(appidStr);
  if (!Number.isFinite(appid) || appid <= 0) {
    return NextResponse.json({ error: "Invalid appid" }, { status: 400 });
  }

  const game = db.select().from(games).where(eq(games.appid, appid)).get();
  if (!game) {
    return NextResponse.json({ error: "Game not found" }, { status: 404 });
  }

  const meta = db
    .select()
    .from(userGameMeta)
    .where(eq(userGameMeta.appid, appid))
    .get();

  const tagRows = db
    .select({ name: tags.name, votes: gameTags.votes })
    .from(gameTags)
    .innerJoin(tags, eq(gameTags.tagId, tags.id))
    .where(eq(gameTags.appid, appid))
    .all()
    .sort((a, b) => b.votes - a.votes);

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
  const accountMap = new Map(allAccounts.map((a) => [a.steamId, a.displayName]));
  const ownerSteamids = safeJsonParse<string[]>(game.ownerSteamidsJson, []);
  const owners = ownerSteamids
    .map((id) => {
      const acc = accountObjMap.get(id);
      const mapped = userBySteam.get(id);
      return {
        steamId: id,
        displayName: acc?.displayName || id,
        avatarUrl: acc?.avatarUrl || null,
        isPrimary: Boolean(acc?.isPrimary),
        userDisplayName: mapped?.displayName || null,
        userRole: mapped ? (mapped.role === "host" ? "host" : "member") : null,
      };
    })
    .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary));
  const catalogEntry = getCatalogByAppId(appid);
  const provisionedServer = db
    .select()
    .from(hostedServers)
    .where(eq(hostedServers.appid, appid))
    .get();

  return NextResponse.json({
    game: {
      ...game,
      playable: Boolean(game.playable),
      remotePlayTogether: Boolean(game.remotePlayTogether),
      onlineCoop: Boolean(game.onlineCoop),
      localCoop: Boolean(game.localCoop),
      isFree: Boolean(game.isFree),
      ownerSteamids,
      ownerNames: ownerSteamids.map((id) => accountMap.get(id) || id),
      owners,
      platforms: safeJsonParse(game.platformsJson, {
        windows: true,
        mac: false,
        linux: false,
      }),
      categories: safeJsonParse(game.categoriesJson, []),
      genres: safeJsonParse<string[]>(game.genresJson, []),
      tags: tagRows,
      status: meta?.status || "none",
      sessionLength: meta?.sessionLength || null,
      notes: meta?.notes || "",
      hostableServer: catalogEntry
        ? {
            catalogId: catalogEntry.id,
            recommendedRamMb: catalogEntry.recommendedRamMb,
            defaultPort: catalogEntry.defaultPort,
          }
        : null,
      activeServer: provisionedServer
        ? {
            id: provisionedServer.id,
            name: provisionedServer.name,
            status: provisionedServer.status,
            hostPort: provisionedServer.hostPort,
          }
        : null,
    },
  });
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ appid: string }> }
) {
  const auth = requireMemberAuth(req);
  if (auth.error) return auth.error;

  const { appid: appidStr } = await context.params;
  const appid = Number(appidStr);
  if (!Number.isFinite(appid) || appid <= 0) {
    return NextResponse.json({ error: "Invalid appid" }, { status: 400 });
  }

  const body = await req.json();
  const parsed = PatchMetaSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid update payload" },
      { status: 400 }
    );
  }

  const existing = db
    .select()
    .from(userGameMeta)
    .where(eq(userGameMeta.appid, appid))
    .get();

  const now = Date.now();
  const nextStatus = parsed.data.status ?? existing?.status ?? "none";
  const nextSession =
    parsed.data.sessionLength !== undefined
      ? parsed.data.sessionLength
      : existing?.sessionLength ?? null;
  const nextNotes =
    parsed.data.notes !== undefined ? parsed.data.notes : existing?.notes ?? "";

  db.insert(userGameMeta)
    .values({
      appid,
      status: nextStatus,
      sessionLength: nextSession,
      notes: nextNotes,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: userGameMeta.appid,
      set: {
        status: nextStatus,
        sessionLength: nextSession,
        notes: nextNotes,
        updatedAt: now,
      },
    })
    .run();

  invalidateLibraryCache();
  return NextResponse.json({
    ok: true,
    meta: {
      appid,
      status: nextStatus,
      sessionLength: nextSession,
      notes: nextNotes,
      updatedAt: now,
    },
  });
}
