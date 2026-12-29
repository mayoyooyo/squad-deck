import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { accounts, users } from "@/db/schema";
import { countOwnedGamesForSteamId, requireAdminAuth } from "@/lib/auth";
import { invalidateLibraryCache } from "@/lib/cache";

const PatchSchema = z.object({
  steamId: z.string().min(5),
  displayName: z.string().trim().min(1).max(60).optional(),
  isPrimary: z.boolean().optional(),
});

export async function GET() {
  try {
    const rows = db
      .select({
        steamId: accounts.steamId,
        displayName: accounts.displayName,
        avatarUrl: accounts.avatarUrl,
        isPrimary: accounts.isPrimary,
        familyGroupId: accounts.familyGroupId,
        lastSyncedAt: accounts.lastSyncedAt,
      })
      .from(accounts)
      .all();

    const mappedUsers = db
      .select({
        id: users.id,
        username: users.username,
        displayName: users.displayName,
        role: users.role,
        steamId: users.steamId,
      })
      .from(users)
      .all();

    const userBySteam = new Map(
      mappedUsers.filter((u) => u.steamId).map((u) => [u.steamId!, u])
    );

    const enriched = rows
      .map((r) => {
        const mapped = userBySteam.get(r.steamId);
        return {
          ...r,
          isPrimary: Boolean(r.isPrimary),
          gameCount: countOwnedGamesForSteamId(r.steamId),
          mappedUser: mapped
            ? {
                id: mapped.id,
                username: mapped.username,
                displayName: mapped.displayName,
                role: mapped.role === "host" ? "host" : "member",
              }
            : null,
        };
      })
      .sort(
        (a, b) =>
          Number(b.isPrimary) - Number(a.isPrimary) ||
          b.gameCount - a.gameCount ||
          a.displayName.localeCompare(b.displayName)
      );

    return NextResponse.json({
      ok: true,
      hasEnvApiKey: Boolean(process.env.STEAM_WEB_API_KEY),
      accounts: enriched,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load accounts" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const body = await req.json();
    const parsed = PatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid name or SteamID64" }, { status: 400 });
    }

    if (parsed.data.isPrimary !== undefined) {
      const authError = requireAdminAuth(req);
      if (authError) return authError;
    }

    const exists = db
      .select({ steamId: accounts.steamId })
      .from(accounts)
      .where(eq(accounts.steamId, parsed.data.steamId))
      .get();
    if (!exists) {
      return NextResponse.json({ error: "Steam account not found" }, { status: 404 });
    }

    if (parsed.data.displayName) {
      db.update(accounts)
        .set({ displayName: parsed.data.displayName })
        .where(eq(accounts.steamId, parsed.data.steamId))
        .run();
    }

    if (parsed.data.isPrimary === true) {
      db.update(accounts).set({ isPrimary: 0 }).run();
      db.update(accounts)
        .set({ isPrimary: 1 })
        .where(eq(accounts.steamId, parsed.data.steamId))
        .run();
    } else if (parsed.data.isPrimary === false) {
      db.update(accounts)
        .set({ isPrimary: 0 })
        .where(eq(accounts.steamId, parsed.data.steamId))
        .run();
    }

    invalidateLibraryCache();
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update account" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const apiKey = (body?.apiKey || process.env.STEAM_WEB_API_KEY || "").trim();
    if (!apiKey) {
      return NextResponse.json(
        { error: "Steam Web API Key is required to fetch persona names" },
        { status: 400 }
      );
    }

    const rows = db.select().from(accounts).all();
    const steamIds = rows.map((r) => r.steamId).filter((id) => /^\d{17}$/.test(id));
    if (steamIds.length === 0) {
      return NextResponse.json({ ok: true, updated: 0 });
    }

    const url = `https://api.steampowered.com/ISteamUser/GetPlayerSummaries/v2/?key=${encodeURIComponent(
      apiKey
    )}&steamids=${steamIds.join(",")}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
    if (!res.ok) {
      return NextResponse.json(
        { error: `Steam API returned HTTP ${res.status}` },
        { status: 502 }
      );
    }
    const data = (await res.json()) as {
      response?: {
        players?: Array<{
          steamid: string;
          personaname?: string;
          avatarmedium?: string;
          communityvisibilitystate?: number;
        }>;
      };
    };
    const players = data.response?.players || [];
    let updated = 0;
    for (const p of players) {
      if (!p.steamid || !p.personaname) continue;
      db.update(accounts)
        .set({ displayName: p.personaname, avatarUrl: p.avatarmedium || null })
        .where(eq(accounts.steamId, p.steamid))
        .run();
      updated += 1;
    }

    invalidateLibraryCache();
    return NextResponse.json({ ok: true, updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to fetch Steam names" },
      { status: 500 }
    );
  }
}
