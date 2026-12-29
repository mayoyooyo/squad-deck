import { NextResponse } from "next/server";
import { and, asc, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { accounts, families, familyMembers, users } from "@/db/schema";
import {
  countOwnedGamesForSteamId,
  getSessionUser,
  isRequestAdminPinAuthenticated,
  normalizeUsername,
  requireFamilyHeadAuth,
} from "@/lib/auth";
import { invalidateLibraryCache } from "@/lib/cache";
import { syncSingleSteamAccount } from "@/lib/steam/openid";

const AddMemberByUsernameSchema = z.object({
  username: z.string().trim().min(1, "Username is required").max(40),
  familyId: z.string().trim().optional().nullable(),
});

const PatchMemberSchema = z.object({
  userId: z.string().trim().min(1, "userId is required"),
  role: z.enum(["head", "member"]).optional(),
  transferHead: z.boolean().optional(),
});

export async function GET(req: Request) {
  const user = getSessionUser(req);
  const isPinAdmin = isRequestAdminPinAuthenticated(req);
  if (!user && !isPinAdmin) {
    return NextResponse.json(
      { error: "Sign in required.", authRequired: true },
      { status: 401 }
    );
  }

  const url = new URL(req.url);
  const requestedFamilyId = url.searchParams.get("familyId")?.trim() || null;
  const familyId = isPinAdmin && requestedFamilyId ? requestedFamilyId : user?.familyId;

  if (!familyId) {
    return NextResponse.json({ ok: true, members: [] });
  }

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

  const allAccounts = db.select().from(accounts).all();
  const accountMap = new Map(allAccounts.map((a) => [a.steamId, a]));

  const members = rows.map((m) => {
    const acc = m.steamId ? accountMap.get(m.steamId) : null;
    return {
      id: m.userId,
      userId: m.userId,
      username: m.username,
      displayName: m.displayName,
      role: m.role === "head" ? "head" : "member",
      familyRole: m.role === "head" ? "head" : "member",
      joinedAt: m.joinedAt,
      steamId: m.steamId,
      steamDisplayName: acc?.displayName ?? null,
      steamAvatarUrl: acc?.avatarUrl ?? null,
      isVerified: Boolean(acc?.isVerified),
      visibilityState: acc?.visibilityState ?? null,
      ownedGameCount: countOwnedGamesForSteamId(m.steamId),
    };
  });

  return NextResponse.json({ ok: true, familyId, members });
}

export async function POST(req: Request) {
  const { user, isPinAdmin, error } = requireFamilyHeadAuth(req);
  if (error) return error;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const parsed = AddMemberByUsernameSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid member payload" },
      { status: 400 }
    );
  }

  const targetFamilyId =
    (isPinAdmin && parsed.data.familyId) || user?.familyId || null;
  if (!targetFamilyId) {
    return NextResponse.json(
      { error: "Create a family first before adding members." },
      { status: 400 }
    );
  }

  const username = normalizeUsername(parsed.data.username.replace(/^@+/, ""));
  if (!username) {
    return NextResponse.json({ error: "Username is required." }, { status: 400 });
  }

  const targetUser = db
    .select()
    .from(users)
    .where(eq(users.username, username))
    .get();

  if (!targetUser) {
    return NextResponse.json(
      { error: `User "@${username}" is not registered yet. Ask them to create an account first.` },
      { status: 404 }
    );
  }

  const existingMembership = db
    .select()
    .from(familyMembers)
    .where(eq(familyMembers.userId, targetUser.id))
    .get();

  if (existingMembership) {
    if (existingMembership.familyId === targetFamilyId) {
      return NextResponse.json(
        { error: `@${username} is already in your family.` },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { error: `@${username} already belongs to another family.` },
      { status: 409 }
    );
  }

  const now = Date.now();
  db.insert(familyMembers)
    .values({
      familyId: targetFamilyId,
      userId: targetUser.id,
      role: "member",
      joinedAt: now,
    })
    .run();

  db.update(users)
    .set({ familyGroupId: targetFamilyId, role: "member", updatedAt: now })
    .where(eq(users.id, targetUser.id))
    .run();

  let syncedCount = 0;
  if (targetUser.steamId) {
    db.update(accounts)
      .set({ familyGroupId: targetFamilyId })
      .where(eq(accounts.steamId, targetUser.steamId))
      .run();

    // Quick sync if the member already linked their Steam account
    try {
      const syncRes = await syncSingleSteamAccount(targetUser.steamId, {
        userId: targetUser.id,
        familyId: targetFamilyId,
      });
      syncedCount = syncRes.syncedCount;
    } catch {
      // ignore sync error so adding member always succeeds
    }
  }

  invalidateLibraryCache();

  return NextResponse.json(
    {
      ok: true,
      userId: targetUser.id,
      username: targetUser.username,
      displayName: targetUser.displayName,
      steamId: targetUser.steamId,
      syncedCount,
    },
    { status: 201 }
  );
}

export async function PATCH(req: Request) {
  const { user, isPinAdmin, error } = requireFamilyHeadAuth(req);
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
      { error: parsed.error.issues[0]?.message || "Invalid member update payload" },
      { status: 400 }
    );
  }

  const targetMembership = db
    .select()
    .from(familyMembers)
    .where(eq(familyMembers.userId, parsed.data.userId))
    .get();

  if (!targetMembership) {
    return NextResponse.json({ error: "Member not found in family." }, { status: 404 });
  }

  if (!isPinAdmin && user?.familyId !== targetMembership.familyId) {
    return NextResponse.json(
      { error: "Cannot edit a member belonging to another family." },
      { status: 403 }
    );
  }

  const targetUser = db
    .select()
    .from(users)
    .where(eq(users.id, parsed.data.userId))
    .get();
  if (!targetUser) {
    return NextResponse.json({ error: "User not found." }, { status: 404 });
  }

  const familyId = targetMembership.familyId;
  const now = Date.now();

  if (parsed.data.transferHead || parsed.data.role === "head") {
    if (targetMembership.role !== "head") {
      db.update(familyMembers)
        .set({ role: "member" })
        .where(
          and(
            eq(familyMembers.familyId, familyId),
            eq(familyMembers.role, "head")
          )
        )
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
      db.update(accounts)
        .set({ isPrimary: 0 })
        .where(eq(accounts.familyGroupId, familyId))
        .run();
      if (targetUser.steamId) {
        db.update(accounts)
          .set({ isPrimary: 1 })
          .where(eq(accounts.steamId, targetUser.steamId))
          .run();
      }
      invalidateLibraryCache();
    }
  } else if (parsed.data.role === "member" && targetMembership.role === "head") {
    return NextResponse.json(
      { error: "Transfer Head role to another member instead of demoting the sole Head." },
      { status: 400 }
    );
  }

  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const { user, isPinAdmin, error } = requireFamilyHeadAuth(req);
  if (error) return error;

  const url = new URL(req.url);
  let targetUserId = url.searchParams.get("userId")?.trim() || "";

  if (!targetUserId) {
    const body = await req.json().catch(() => ({}));
    if (typeof body?.userId === "string") targetUserId = body.userId.trim();
  }

  if (!targetUserId) {
    return NextResponse.json({ error: "userId is required." }, { status: 400 });
  }

  const membership = db
    .select()
    .from(familyMembers)
    .where(eq(familyMembers.userId, targetUserId))
    .get();
  if (!membership) {
    return NextResponse.json({ error: "Member not found in family." }, { status: 404 });
  }

  if (!isPinAdmin && user?.familyId !== membership.familyId) {
    return NextResponse.json(
      { error: "Cannot remove a member belonging to another family." },
      { status: 403 }
    );
  }

  if (membership.role === "head") {
    return NextResponse.json(
      { error: "Transfer Head role before removing the Family Head." },
      { status: 400 }
    );
  }

  const now = Date.now();
  db.delete(familyMembers).where(eq(familyMembers.userId, targetUserId)).run();
  db.update(users)
    .set({ familyGroupId: null, role: "member", updatedAt: now })
    .where(eq(users.id, targetUserId))
    .run();

  invalidateLibraryCache();
  return NextResponse.json({ ok: true, removedUserId: targetUserId });
}
