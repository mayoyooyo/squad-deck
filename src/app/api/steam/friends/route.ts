import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { accounts } from "@/db/schema";
import { requireHostAuth } from "@/lib/auth";

export async function GET(req: Request) {
  const { user, isPinAdmin, error } = requireHostAuth(req);
  if (error) return error;

  const apiKey = (process.env.STEAM_WEB_API_KEY || "").trim();
  if (!apiKey) {
    return NextResponse.json(
      { error: "STEAM_WEB_API_KEY is not configured on the server." },
      { status: 503 }
    );
  }

  let hostSteamId = user?.steamId || null;
  let targetFamilyId = user?.familyId || null;

  if (!hostSteamId && isPinAdmin) {
    const primary = db
      .select({ steamId: accounts.steamId, familyGroupId: accounts.familyGroupId })
      .from(accounts)
      .where(eq(accounts.isPrimary, 1))
      .get();
    hostSteamId = primary?.steamId || null;
    targetFamilyId = targetFamilyId || primary?.familyGroupId || null;
  }

  if (!hostSteamId) {
    return NextResponse.json(
      { error: "Sign in with the Host Steam account first to load Steam Friends." },
      { status: 400 }
    );
  }

  try {
    const listUrl = new URL("https://api.steampowered.com/ISteamUser/GetFriendList/v1/");
    listUrl.searchParams.set("key", apiKey);
    listUrl.searchParams.set("steamid", hostSteamId);
    listUrl.searchParams.set("relationship", "friend");

    const listRes = await fetch(listUrl.toString(), {
      signal: AbortSignal.timeout(10000),
      cache: "no-store",
    });

    if (listRes.status === 401 || listRes.status === 403) {
      return NextResponse.json(
        {
          error:
            "Your Steam Friends List is set to Private. Set Friends List to Public in Steam Privacy Settings, or paste SteamID64 / profile URLs below.",
          privateList: true,
        },
        { status: 403 }
      );
    }

    if (!listRes.ok) {
      return NextResponse.json(
        { error: `Steam GetFriendList returned HTTP ${listRes.status}.` },
        { status: 502 }
      );
    }

    const listData = (await listRes.json()) as {
      friendslist?: {
        friends?: Array<{ steamid?: string; friend_since?: number }>;
      };
    };

    const friendIds = (listData.friendslist?.friends || [])
      .map((f) => f.steamid || "")
      .filter((id) => /^\d{17}$/.test(id));

    if (friendIds.length === 0) {
      return NextResponse.json({ ok: true, friends: [], total: 0 });
    }

    // Check which Steam IDs are already in this family
    const existingRows = targetFamilyId
      ? db
          .select({ steamId: accounts.steamId })
          .from(accounts)
          .where(eq(accounts.familyGroupId, targetFamilyId))
          .all()
      : [];
    const familySet = new Set(existingRows.map((r) => r.steamId));

    // Fetch persona summaries in chunks of 100 (Steam API limit)
    const summaries: Array<{
      steamId: string;
      displayName: string;
      avatarUrl: string | null;
      visibilityState: number | null;
      alreadyInFamily: boolean;
    }> = [];

    for (let i = 0; i < friendIds.length; i += 100) {
      const chunk = friendIds.slice(i, i + 100);
      const sumUrl = new URL("https://api.steampowered.com/ISteamUser/GetPlayerSummaries/v2/");
      sumUrl.searchParams.set("key", apiKey);
      sumUrl.searchParams.set("steamids", chunk.join(","));

      const sumRes = await fetch(sumUrl.toString(), {
        signal: AbortSignal.timeout(10000),
        cache: "no-store",
      });
      if (!sumRes.ok) continue;
      const sumData = (await sumRes.json()) as {
        response?: {
          players?: Array<{
            steamid?: string;
            personaname?: string;
            avatarmedium?: string;
            avatarfull?: string;
            communityvisibilitystate?: number;
          }>;
        };
      };
      for (const p of sumData.response?.players || []) {
        if (!p.steamid) continue;
        summaries.push({
          steamId: p.steamid,
          displayName: p.personaname?.trim() || `Steam ${p.steamid.slice(-6)}`,
          avatarUrl: p.avatarmedium || p.avatarfull || null,
          visibilityState:
            typeof p.communityvisibilitystate === "number"
              ? p.communityvisibilitystate
              : null,
          alreadyInFamily: familySet.has(p.steamid),
        });
      }
    }

    summaries.sort((a, b) => {
      if (a.alreadyInFamily !== b.alreadyInFamily) return a.alreadyInFamily ? 1 : -1;
      return a.displayName.localeCompare(b.displayName);
    });

    return NextResponse.json({
      ok: true,
      total: summaries.length,
      friends: summaries,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to fetch Steam Friends." },
      { status: 500 }
    );
  }
}
