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
  requireFamilyHeadAuth,
  requireUserAuth,
} from "@/lib/auth";

const CreateFamilySchema = z.object({
  name: z.string().trim().min(1, "Family name is required").max(60),
  steamFamilyGroupId: z.string().trim().max(64).optional().nullable(),
});

const UpdateFamilySchema = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  regenerateInvite: z.boolean().optional(),
  steamFamilyGroupId: z.string().trim().max(64).nullable().optional(),
});

function loadFamilyDetail(familyId: string, includeInviteCode: boolean) {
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
      createdAt: users.createdAt,
    })
    .from(familyMembers)
    .innerJoin(users, eq(users.id, familyMembers.userId))
    .where(eq(familyMembers.familyId, familyId))
    .orderBy(asc(familyMembers.joinedAt))
    .all();

  const allAccounts = db.select().from(accounts).all();
  const accountMap = new Map(allAccounts.map((a) => [a.steamId, a]));

  const members = memberships
    .map((m) => {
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
        lastSyncedAt: acc?.lastSyncedAt ?? null,
        ownedGameCount: countOwnedGamesForSteamId(m.steamId),
      };
    })
    .sort((a, b) => {
      if (a.role !== b.role) return a.role === "head" ? -1 : 1;
      return a.joinedAt - b.joinedAt;
    });

  return {
    id: fam.id,
    name: fam.name,
    ownerUserId: fam.ownerUserId,
    steamFamilyGroupId: fam.steamFamilyGroupId,
    inviteCode: includeInviteCode ? fam.inviteCode : null,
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
    const canSeeInvite = user.familyRole === "head" || isPinAdmin;
    const detail = loadFamilyDetail(user.familyId, canSeeInvite);
    return NextResponse.json({
      ok: true,
      family: detail,
      myRole: user.familyRole,
      isPinAdmin,
    });
  }

  if (isPinAdmin) {
    const allFamilies = db.select().from(families).orderBy(asc(families.createdAt)).all();
    return NextResponse.json({
      ok: true,
      family: allFamilies[0] ? loadFamilyDetail(allFamilies[0].id, true) : null,
      families: allFamilies.map((f) => loadFamilyDetail(f.id, true)).filter(Boolean),
      myRole: null,
      isPinAdmin: true,
    });
  }

  return NextResponse.json({
    ok: true,
    family: null,
    myRole: null,
    isPinAdmin: false,
  });
}

export async function POST(req: Request) {
  const { user, error } = requireUserAuth(req);
  if (error) return error;

  if (user.familyId) {
    return NextResponse.json(
      { error: "You already belong to a family. Leave your current family first." },
      { status: 409 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const parsed = CreateFamilySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid family payload" },
      { status: 400 }
    );
  }

  const now = Date.now();
  const familyId = randomUUID();
  const inviteCode = generateUniqueInviteCode();

  db.insert(families)
    .values({
      id: familyId,
      name: parsed.data.name,
      inviteCode,
      ownerUserId: user.id,
      steamFamilyGroupId: parsed.data.steamFamilyGroupId?.trim() || null,
      createdAt: now,
      updatedAt: now,
    })
    .run();

  db.insert(familyMembers)
    .values({
      familyId,
      userId: user.id,
      role: "head",
      joinedAt: now,
    })
    .run();

  db.update(users)
    .set({
      familyGroupId: familyId,
      role: "host",
      updatedAt: now,
    })
    .where(eq(users.id, user.id))
    .run();

  if (user.steamId) {
    db.update(accounts)
      .set({ familyGroupId: familyId, isPrimary: 1 })
      .where(eq(accounts.steamId, user.steamId))
      .run();
  }

  return NextResponse.json(
    {
      ok: true,
      family: loadFamilyDetail(familyId, true),
    },
    { status: 201 }
  );
}

export async function PATCH(req: Request) {
  const { user, error } = requireFamilyHeadAuth(req);
  if (error) return error;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const parsed = UpdateFamilySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid update payload" },
      { status: 400 }
    );
  }

  const familyId = user?.familyId;
  if (!familyId) {
    return NextResponse.json({ error: "No active family found." }, { status: 404 });
  }

  const updates: {
    name?: string;
    inviteCode?: string;
    steamFamilyGroupId?: string | null;
    updatedAt: number;
  } = { updatedAt: Date.now() };

  if (parsed.data.name !== undefined) updates.name = parsed.data.name;
  if (parsed.data.regenerateInvite) updates.inviteCode = generateUniqueInviteCode();
  if (parsed.data.steamFamilyGroupId !== undefined) {
    updates.steamFamilyGroupId = parsed.data.steamFamilyGroupId?.trim() || null;
  }

  db.update(families).set(updates).where(eq(families.id, familyId)).run();

  return NextResponse.json({
    ok: true,
    family: loadFamilyDetail(familyId, true),
  });
}

export async function DELETE(req: Request) {
  const { user, error } = requireUserAuth(req);
  if (error) return error;

  if (!user.familyId) {
    return NextResponse.json({ ok: true, left: false });
  }

  const familyId = user.familyId;
  const members = db
    .select({ userId: familyMembers.userId, role: familyMembers.role })
    .from(familyMembers)
    .where(eq(familyMembers.familyId, familyId))
    .all();

  const now = Date.now();

  if (user.familyRole === "head") {
    const others = members.filter((m) => m.userId !== user.id);
    if (others.length > 0) {
      return NextResponse.json(
        {
          error:
            "Transfer Family Head role or remove other members before dissolving this family.",
        },
        { status: 400 }
      );
    }
    db.delete(familyMembers).where(eq(familyMembers.familyId, familyId)).run();
    db.delete(families).where(eq(families.id, familyId)).run();
  } else {
    db.delete(familyMembers).where(eq(familyMembers.userId, user.id)).run();
  }

  db.update(users)
    .set({ familyGroupId: null, role: "member", updatedAt: now })
    .where(eq(users.id, user.id))
    .run();

  return NextResponse.json({ ok: true, left: true });
}
