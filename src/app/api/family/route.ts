import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { accounts, families, familyMembers, users } from "@/db/schema";
import {
  countOwnedGamesForSteamId,
  generateUniqueInviteCode,
  getSessionUser,
  isRequestAdminPinAuthenticated,
  requireHostAuth,
  requireUserAuth,
} from "@/lib/auth";

const CreateFamilySchema = z.object({
  name: z.string().trim().min(1, "Family name is required").max(60),
});

const UpdateFamilySchema = z.object({
  name: z.string().trim().min(1).max(60).optional(),
});

function loadFamilyDetail(familyId: string) {
  const fam = db
    .select()
    .from(families)
    .where(eq(families.id, familyId))
    .get();
  if (!fam) return null;

  const memberships = db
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

  const famAccounts = db
    .select()
    .from(accounts)
    .where(eq(accounts.familyGroupId, familyId))
    .all();
  const accountMap = new Map(famAccounts.map((a) => [a.steamId, a]));
  const seenSteam = new Set<string>();

  const members = memberships.map((m) => {
    const acc = m.steamId ? accountMap.get(m.steamId) : null;
    if (m.steamId) seenSteam.add(m.steamId);
    return {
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
    };
  });

  for (const acc of famAccounts) {
    if (seenSteam.has(acc.steamId)) continue;
    members.push({
      id: acc.steamId,
      userId: "",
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

  return {
    id: fam.id,
    name: fam.name,
    ownerUserId: fam.ownerUserId,
    createdAt: fam.createdAt,
    updatedAt: fam.updatedAt,
    memberCount: members.length,
    members,
  };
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

  if (user?.familyId) {
    return NextResponse.json({
      ok: true,
      family: loadFamilyDetail(user.familyId),
      myRole: user.familyRole,
      isPinAdmin,
      isGuest: user.isGuest,
      isPending: user.isPending,
    });
  }

  if (isPinAdmin) {
    const firstFam = db.select().from(families).orderBy(asc(families.createdAt)).get();
    return NextResponse.json({
      ok: true,
      family: firstFam ? loadFamilyDetail(firstFam.id) : null,
      myRole: null,
      isPinAdmin: true,
      isGuest: false,
      isPending: false,
    });
  }

  return NextResponse.json({
    ok: true,
    family: null,
    myRole: null,
    isPinAdmin: false,
    isGuest: Boolean(user?.isGuest),
    isPending: Boolean(user?.isPending),
  });
}

export async function POST(req: Request) {
  const { user, error } = requireUserAuth(req);
  if (error) return error;

  if (user.familyId) {
    return NextResponse.json(
      { error: "You already belong to a family." },
      { status: 409 }
    );
  }

  const body = await req.json().catch(() => ({}));
  const parsed = CreateFamilySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid family name" },
      { status: 400 }
    );
  }

  const now = Date.now();
  const familyId = randomUUID();
  db.insert(families)
    .values({
      id: familyId,
      name: parsed.data.name,
      inviteCode: generateUniqueInviteCode(),
      ownerUserId: user.id,
      steamFamilyGroupId: null,
      createdAt: now,
      updatedAt: now,
    })
    .run();

  db.insert(familyMembers)
    .values({ familyId, userId: user.id, role: "head", joinedAt: now })
    .run();

  db.update(users)
    .set({ familyGroupId: familyId, role: "host", updatedAt: now })
    .where(eq(users.id, user.id))
    .run();

  if (user.steamId) {
    db.update(accounts)
      .set({ familyGroupId: familyId, isPrimary: 1 })
      .where(eq(accounts.steamId, user.steamId))
      .run();
  }

  return NextResponse.json({ ok: true, family: loadFamilyDetail(familyId) }, { status: 201 });
}

export async function PATCH(req: Request) {
  const { user, error } = requireHostAuth(req);
  if (error) return error;
  const body = await req.json().catch(() => ({}));
  const parsed = UpdateFamilySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid update payload" }, { status: 400 });
  }
  const familyId = user?.familyId;
  if (!familyId) {
    return NextResponse.json({ error: "No active family found." }, { status: 404 });
  }
  if (parsed.data.name) {
    db.update(families)
      .set({ name: parsed.data.name, updatedAt: Date.now() })
      .where(eq(families.id, familyId))
      .run();
  }
  return NextResponse.json({ ok: true, family: loadFamilyDetail(familyId) });
}
