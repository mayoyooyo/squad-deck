import { NextResponse } from "next/server";
import { and, asc, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { accounts, families, familyMembers, games, users } from "@/db/schema";
import {
  countOwnedGamesForSteamId,
  getSessionUser,
  isRequestAdminPinAuthenticated,
  requireHostAuth,
} from "@/lib/auth";
import { invalidateLibraryCache } from "@/lib/cache";
import { fetchSteamPlayerSummary, syncSingleSteamAccount } from "@/lib/steam/openid";
import { resolveVanityOrSteamId } from "@/lib/steam/public";
import { safeJsonParse } from "@/lib/utils";

const AddMembersSchema = z.object({
  input: z.string().trim().min(1).max(300).optional(),
  inputs: z.array(z.string().trim().min(1).max(300)).min(1).max(50).optional(),
  familyId: z.string().trim().optional().nullable(),
});

const PatchMemberSchema = z.object({
  action: z.enum(["sync", "transferHead"]).optional(),
  steamId: z.string().trim().optional(),
  userId: z.string().trim().optional(),
  transferHead: z.boolean().optional(),
});

function loadCombinedFamilyMembers(familyId: string) {
  const rows = db
    .select({
      userId: familyMembers.userId,
      role: familyMembers.role,
      joinedAt: familyMembers.joinedAt,
      username: users.username,
      displayName: users.displayName,
      steamId: users.steamId,
    })
    .from(familyMembers)
    .innerJoin(users, eq(users.id, familyMembers.userId))
    .where(eq(familyMembers.familyId, familyId))
    .orderBy(asc(familyMembers.joinedAt))
    .all();

  const familyAccounts = db
    .select()
    .from(accounts)
    .where(eq(accounts.familyGroupId, familyId))
    .all();

  const accountMap = new Map(familyAccounts.map((a) => [a.steamId, a]));
  const seenSteam = new Set<string>();

  const members: Array<{
    id: string;
    userId: string | null;
    username: string;
    displayName: string;
    role: "head" | "member";
    familyRole: "head" | "member";
    joinedAt: number;
    steamId: string | null;
    steamDisplayName: string | null;
    steamAvatarUrl: string | null;
    isVerified: boolean;
    hasLoggedIn: boolean;
    visibilityState: number | null;
    lastSyncedAt: number | null;
    ownedGameCount: number;
  }> = [];

  for (const m of rows) {
    const acc = m.steamId ? accountMap.get(m.steamId) : null;
    if (m.steamId) seenSteam.add(m.steamId);
    members.push({
      id: m.steamId || m.userId,
      userId: m.userId,
      username: m.steamId || m.username,
      displayName: acc?.displayName || m.displayName,
      role: m.role === "head" ? "head" : "member",
      familyRole: m.role === "head" ? "head" : "member",
      joinedAt: m.joinedAt,
      steamId: m.steamId,
      steamDisplayName: acc?.displayName ?? null,
      steamAvatarUrl: acc?.avatarUrl ?? null,
      isVerified: Boolean(acc?.isVerified),
      hasLoggedIn: true,
      visibilityState: acc?.visibilityState ?? null,
      lastSyncedAt: acc?.lastSyncedAt ?? null,
      ownedGameCount: countOwnedGamesForSteamId(m.steamId),
    });
  }

  // Include Host-added Steam accounts that have not signed in via OpenID yet
  for (const acc of familyAccounts) {
    if (seenSteam.has(acc.steamId)) continue;
    members.push({
      id: acc.steamId,
      userId: null,
      username: acc.steamId,
      displayName: acc.displayName,
      role: "member",
      familyRole: "member",
      joinedAt: acc.lastSyncedAt ?? 0,
      steamId: acc.steamId,
      steamDisplayName: acc.displayName,
      steamAvatarUrl: acc.avatarUrl ?? null,
      isVerified: Boolean(acc.isVerified),
      hasLoggedIn: false,
      visibilityState: acc.visibilityState ?? null,
      lastSyncedAt: acc.lastSyncedAt ?? null,
      ownedGameCount: countOwnedGamesForSteamId(acc.steamId),
    });
  }

  members.sort((a, b) => {
    if (a.role !== b.role) return a.role === "head" ? -1 : 1;
    if (a.hasLoggedIn !== b.hasLoggedIn) return a.hasLoggedIn ? -1 : 1;
    return b.ownedGameCount - a.ownedGameCount || a.displayName.localeCompare(b.displayName);
  });

  return members;
}

export async function GET(req: Request) {
  const user = getSessionUser(req);
  const isPinAdmin = isRequestAdminPinAuthenticated(req);
  if (!user && !isPinAdmin) {
    return NextResponse.json(
      { error: "Sign in required.", authRequired: true },
      { status: 401 }
    );
  }
  if (user?.isPending && !isPinAdmin) {
    return NextResponse.json({ ok: true, familyId: null, members: [] });
  }

  const url = new URL(req.url);
  const requestedFamilyId = url.searchParams.get("familyId")?.trim() || null;
  const familyId = isPinAdmin && requestedFamilyId ? requestedFamilyId : user?.familyId;

  if (!familyId) {
    return NextResponse.json({ ok: true, familyId: null, members: [] });
  }

  return NextResponse.json({
    ok: true,
    familyId,
    members: loadCombinedFamilyMembers(familyId),
  });
}

export async function POST(req: Request) {
  const { user, isPinAdmin, error } = requireHostAuth(req);
  if (error) return error;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const parsed = AddMembersSchema.safeParse(body);
  if (!parsed.success || (!parsed.data.input && !parsed.data.inputs?.length)) {
    return NextResponse.json(
      { error: "Provide a SteamID64, Steam profile URL, or vanity name." },
      { status: 400 }
    );
  }

  let targetFamilyId = (isPinAdmin && parsed.data.familyId) || user?.familyId || null;
  if (!targetFamilyId && isPinAdmin) {
    const firstFam = db.select({ id: families.id }).from(families).get();
    targetFamilyId = firstFam?.id || null;
  }
  if (!targetFamilyId) {
    return NextResponse.json(
      { error: "No active family found. Sign in as the Host first." },
      { status: 400 }
    );
  }

  const rawList = parsed.data.inputs?.length
    ? parsed.data.inputs
    : parsed.data.input
      ? parsed.data.input
          .split(/[\n,;]+/)
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

  if (rawList.length === 0) {
    return NextResponse.json({ error: "No valid Steam IDs provided." }, { status: 400 });
  }

  const apiKey = (process.env.STEAM_WEB_API_KEY || "").trim() || undefined;
  const now = Date.now();
  const added: Array<{ steamId: string; displayName: string; syncedCount: number; warning: string | null }> = [];
  const errors: Array<{ input: string; error: string }> = [];

  for (const raw of rawList) {
    let steamId: string;
    try {
      steamId = await resolveVanityOrSteamId(raw, apiKey);
    } catch (err) {
      errors.push({
        input: raw,
        error: err instanceof Error ? err.message : "Could not resolve Steam ID.",
      });
      continue;
    }

    const existingAcc = db
      .select()
      .from(accounts)
      .where(eq(accounts.steamId, steamId))
      .get();

    if (existingAcc?.familyGroupId && existingAcc.familyGroupId !== targetFamilyId) {
      errors.push({
        input: raw,
        error: `SteamID ${steamId} already belongs to another family.`,
      });
      continue;
    }

    const existingUser = db
      .select()
      .from(users)
      .where(eq(users.steamId, steamId))
      .get();

    const summary = await fetchSteamPlayerSummary(steamId);
    const displayName =
      summary?.displayName ||
      existingAcc?.displayName ||
      existingUser?.displayName ||
      `Steam ${steamId.slice(-6)}`;
    const avatarUrl = summary?.avatarUrl ?? existingAcc?.avatarUrl ?? null;
    const visibilityState =
      summary?.visibilityState ?? existingAcc?.visibilityState ?? null;

    if (existingAcc) {
      db.update(accounts)
        .set({
          displayName,
          avatarUrl,
          familyGroupId: targetFamilyId,
          linkedUserId: existingUser?.id ?? existingAcc.linkedUserId,
          visibilityState,
        })
        .where(eq(accounts.steamId, steamId))
        .run();
    } else {
      db.insert(accounts)
        .values({
          steamId,
          displayName,
          avatarUrl,
          isPrimary: 0,
          familyGroupId: targetFamilyId,
          linkedUserId: existingUser?.id ?? null,
          isVerified: 0,
          visibilityState,
          lastSyncedAt: null,
        })
        .run();
    }

    // If this Steam user already signed in as Pending Stranger, admit them automatically!
    if (existingUser) {
      const existingMem = db
        .select()
        .from(familyMembers)
        .where(eq(familyMembers.userId, existingUser.id))
        .get();
      if (!existingMem) {
        db.insert(familyMembers)
          .values({
            familyId: targetFamilyId,
            userId: existingUser.id,
            role: "member",
            joinedAt: now,
          })
          .run();
      }
      if (existingUser.role !== "host") {
        db.update(users)
          .set({ familyGroupId: targetFamilyId, updatedAt: now })
          .where(eq(users.id, existingUser.id))
          .run();
      }
    }

    let syncedCount = 0;
    let warning: string | null = null;
    try {
      const syncRes = await syncSingleSteamAccount(steamId, {
        userId: existingUser?.id ?? null,
        familyId: targetFamilyId,
      });
      syncedCount = syncRes.syncedCount;
      warning = syncRes.warning;
    } catch (err) {
      warning = err instanceof Error ? err.message : "Could not sync games.";
    }

    added.push({ steamId, displayName, syncedCount, warning });
  }

  invalidateLibraryCache();

  if (added.length === 0 && errors.length > 0) {
    return NextResponse.json(
      { error: errors[0].error, errors },
      { status: 400 }
    );
  }

  return NextResponse.json(
    {
      ok: true,
      added,
      errors,
      members: loadCombinedFamilyMembers(targetFamilyId),
    },
    { status: 201 }
  );
}

export async function PATCH(req: Request) {
  const { user, isPinAdmin, error } = requireHostAuth(req);
  if (error) return error;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const parsed = PatchMemberSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid payload" },
      { status: 400 }
    );
  }

  if (parsed.data.action === "sync" && parsed.data.steamId) {
    const acc = db
      .select()
      .from(accounts)
      .where(eq(accounts.steamId, parsed.data.steamId))
      .get();
    if (!acc) {
      return NextResponse.json({ error: "Member Steam account not found." }, { status: 404 });
    }
    if (!isPinAdmin && user?.familyId !== acc.familyGroupId) {
      return NextResponse.json({ error: "Permission denied." }, { status: 403 });
    }
    const syncRes = await syncSingleSteamAccount(acc.steamId, {
      userId: acc.linkedUserId,
      familyId: acc.familyGroupId,
    });
    return NextResponse.json({
      ok: syncRes.ok,
      syncedCount: syncRes.syncedCount,
      displayName: syncRes.displayName,
      warning: syncRes.warning,
    });
  }

  if ((parsed.data.transferHead || parsed.data.action === "transferHead") && parsed.data.userId) {
    const targetMembership = db
      .select()
      .from(familyMembers)
      .where(eq(familyMembers.userId, parsed.data.userId))
      .get();
    if (!targetMembership) {
      return NextResponse.json({ error: "Member has not signed in with Steam yet." }, { status: 404 });
    }
    if (!isPinAdmin && user?.familyId !== targetMembership.familyId) {
      return NextResponse.json({ error: "Permission denied." }, { status: 403 });
    }
    const familyId = targetMembership.familyId;
    const now = Date.now();
    const targetUser = db.select().from(users).where(eq(users.id, parsed.data.userId)).get();
    if (!targetUser) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }

    db.update(familyMembers)
      .set({ role: "member" })
      .where(and(eq(familyMembers.familyId, familyId), eq(familyMembers.role, "head")))
      .run();
    db.update(familyMembers)
      .set({ role: "head" })
      .where(eq(familyMembers.userId, targetUser.id))
      .run();
    db.update(families)
      .set({ ownerUserId: targetUser.id, updatedAt: now })
      .where(eq(families.id, familyId))
      .run();
    db.update(users)
      .set({ role: "member", updatedAt: now })
      .where(and(eq(users.familyGroupId, familyId), ne(users.id, targetUser.id)))
      .run();
    db.update(users)
      .set({ role: "host", updatedAt: now })
      .where(eq(users.id, targetUser.id))
      .run();
    db.update(accounts).set({ isPrimary: 0 }).where(eq(accounts.familyGroupId, familyId)).run();
    if (targetUser.steamId) {
      db.update(accounts)
        .set({ isPrimary: 1 })
        .where(eq(accounts.steamId, targetUser.steamId))
        .run();
    }
    invalidateLibraryCache();
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unsupported member update action." }, { status: 400 });
}

export async function DELETE(req: Request) {
  const { user, isPinAdmin, error } = requireHostAuth(req);
  if (error) return error;

  const url = new URL(req.url);
  let targetSteamId = url.searchParams.get("steamId")?.trim() || "";
  let targetUserId = url.searchParams.get("userId")?.trim() || "";

  if (!targetSteamId && !targetUserId) {
    const body = await req.json().catch(() => ({}));
    if (typeof body?.steamId === "string") targetSteamId = body.steamId.trim();
    if (typeof body?.userId === "string") targetUserId = body.userId.trim();
  }

  if (!targetSteamId && !targetUserId) {
    return NextResponse.json({ error: "steamId or userId is required." }, { status: 400 });
  }

  // Resolve both identifiers
  let acc = targetSteamId
    ? db.select().from(accounts).where(eq(accounts.steamId, targetSteamId)).get()
    : null;
  const targetUser = targetUserId
    ? db.select().from(users).where(eq(users.id, targetUserId)).get()
    : targetSteamId
      ? db.select().from(users).where(eq(users.steamId, targetSteamId)).get()
      : null;

  if (!acc && targetUser?.steamId) {
    acc = db.select().from(accounts).where(eq(accounts.steamId, targetUser.steamId)).get();
    targetSteamId = targetUser.steamId;
  }

  const membership = targetUser
    ? db.select().from(familyMembers).where(eq(familyMembers.userId, targetUser.id)).get()
    : null;

  const targetFamilyId = membership?.familyId || acc?.familyGroupId || null;
  if (!targetFamilyId) {
    return NextResponse.json({ error: "Member not found in family." }, { status: 404 });
  }

  if (!isPinAdmin && user?.familyId !== targetFamilyId) {
    return NextResponse.json(
      { error: "Cannot remove a member belonging to another family." },
      { status: 403 }
    );
  }

  if (membership?.role === "head") {
    return NextResponse.json(
      { error: "Cannot remove the Family Host." },
      { status: 400 }
    );
  }

  const now = Date.now();
  let removedGames = 0;

  db.transaction(() => {
    if (membership) {
      db.delete(familyMembers).where(eq(familyMembers.userId, membership.userId)).run();
    }
    if (targetUser) {
      // Keep user as pending if they ever sign back in
      db.update(users)
        .set({ familyGroupId: null, role: "member", updatedAt: now })
        .where(eq(users.id, targetUser.id))
        .run();
    }
    if (targetSteamId) {
      db.delete(accounts).where(eq(accounts.steamId, targetSteamId)).run();

      // Remove this steamId from games.owner_steamids_json; delete game row if 0 owners left
      const allGames = db
        .select({ appid: games.appid, ownerSteamidsJson: games.ownerSteamidsJson })
        .from(games)
        .all();

      for (const g of allGames) {
        const owners = safeJsonParse<string[]>(g.ownerSteamidsJson, []);
        if (!owners.includes(targetSteamId)) continue;
        const remaining = owners.filter((id) => id !== targetSteamId);
        if (remaining.length === 0) {
          db.delete(games).where(eq(games.appid, g.appid)).run();
          removedGames++;
        } else {
          db.update(games)
            .set({
              ownerSteamidsJson: JSON.stringify(remaining),
              copyCount: remaining.length,
            })
            .where(eq(games.appid, g.appid))
            .run();
        }
      }
    }
  });

  invalidateLibraryCache();
  return NextResponse.json({
    ok: true,
    removedSteamId: targetSteamId || null,
    removedUserId: targetUser?.id || null,
    removedGames,
  });
}
