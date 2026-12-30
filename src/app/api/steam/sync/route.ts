import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { accounts } from "@/db/schema";
import { requireHostAuth } from "@/lib/auth";
import { checkRateLimit, getTrustedClientIp } from "@/lib/security";
import { LiveSteamFamilyProvider } from "@/lib/steam/family";
import {
  fetchPublicOwnedGames,
  mergeSquadOwnedGames,
  resolveVanityOrSteamId,
} from "@/lib/steam/public";
import {
  getEnrichProgress,
  seedDemoLibrary,
  upsertLibraryApps,
} from "@/lib/steam/sync-service";

const SyncRequestSchema = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("demo"),
  }),
  z.object({
    mode: z.literal("family"),
    webapiToken: z.string().min(20, "Please paste a valid Steam webapi_token"),
  }),
  z.object({
    mode: z.literal("squad"),
    steamIds: z.array(z.string().min(1)).min(1, "Provide at least one SteamID64 or vanity URL"),
    apiKey: z.string().optional(),
  }),
]);

export async function POST(req: Request) {
  const auth = requireHostAuth(req);
  if (auth.error) return auth.error;

  const rl = checkRateLimit("steam-sync", getTrustedClientIp(req), {
    limit: 5,
    windowMs: 60_000,
  });
  if (!rl.ok) {
    return NextResponse.json(
      { error: `Rate limit exceeded. Try again in ${rl.retryAfterSec}s.` },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  try {
    const body = await req.json();
    const parsed = SyncRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid sync payload" },
        { status: 400 }
      );
    }

    const payload = parsed.data;

    if (payload.mode === "demo") {
      const seeded = seedDemoLibrary();
      return NextResponse.json({
        ok: true,
        mode: "demo",
        ...seeded,
        enrichProgress: getEnrichProgress(),
      });
    }

    if (payload.mode === "family") {
      // Security: token is strictly memory-only and never logged or persisted.
      const provider = new LiveSteamFamilyProvider();
      const group = await provider.getFamilyGroup(payload.webapiToken.trim());
      const apps = await provider.getSharedLibraryApps(
        payload.webapiToken.trim(),
        group.familyGroupId,
        group.ownerSteamId
      );

      const now = Date.now();
      for (const m of group.members) {
        if (!m.steamId) continue;
        db.insert(accounts)
          .values({
            steamId: m.steamId,
            displayName: m.displayName,
            avatarUrl: null,
            isPrimary: m.steamId === group.ownerSteamId ? 1 : 0,
            familyGroupId: group.familyGroupId,
            lastSyncedAt: now,
          })
          .onConflictDoUpdate({
            target: accounts.steamId,
            set: {
              familyGroupId: group.familyGroupId,
              lastSyncedAt: now,
            },
          })
          .run();
      }

      const result = upsertLibraryApps(apps);
      return NextResponse.json({
        ok: true,
        mode: "family",
        familyName: group.familyName,
        memberCount: group.members.length,
        ...result,
        enrichProgress: getEnrichProgress(),
      });
    }

    // Squad Mode (public GetOwnedGames fallback)
    const apiKey = payload.apiKey?.trim() || process.env.STEAM_WEB_API_KEY?.trim();
    if (!apiKey) {
      return NextResponse.json(
        {
          error:
            "Squad Mode requires a Steam Web API key (paste one in Settings or set STEAM_WEB_API_KEY in .env).",
        },
        { status: 400 }
      );
    }

    const memberGames = [];
    const now = Date.now();
    let primarySteamId: string | undefined;

    for (let i = 0; i < payload.steamIds.length; i++) {
      const rawId = payload.steamIds[i];
      const steamId = await resolveVanityOrSteamId(rawId, apiKey);
      if (i === 0) primarySteamId = steamId;
      const owned = await fetchPublicOwnedGames(steamId, apiKey);
      memberGames.push({ steamId, games: owned });

      db.insert(accounts)
        .values({
          steamId,
          displayName: i === 0 ? "Primary Squad Account" : `Squad Member ${i + 1}`,
          avatarUrl: null,
          isPrimary: i === 0 ? 1 : 0,
          familyGroupId: null,
          lastSyncedAt: now,
        })
        .onConflictDoUpdate({
          target: accounts.steamId,
          set: { lastSyncedAt: now },
        })
        .run();
    }

    const mergedApps = mergeSquadOwnedGames(memberGames, primarySteamId);
    const result = upsertLibraryApps(mergedApps);

    return NextResponse.json({
      ok: true,
      mode: "squad",
      memberCount: memberGames.length,
      ...result,
      enrichProgress: getEnrichProgress(),
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Steam sync failed unexpectedly";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
