import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { and, asc, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { accounts, families, familyMembers, users } from "@/db/schema";
import {
  countOwnedGamesForSteamId,
  deleteAllUserSessions,
  getSessionUser,
  hashPassword,
  isRequestAdminPinAuthenticated,
  normalizeUsername,
  requireFamilyHeadAuth,
} from "@/lib/auth";
import { fetchSteamPlayerSummary } from "@/lib/steam/openid";

const STEAM_ID_RE = /^\d{17}$/;

const AddMemberSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, "Username must be at least 3 characters")
    .max(32, "Username must be at most 32 characters")
    .regex(/^[a-zA-Z0-9_.-]+$/, "Username may only contain letters, numbers, _, ., -"),
  displayName: z.string().trim().min(1, "Display name is required").max(60),
  password: z.string().min(8, "Password must be at least 8 characters").max(128),
  steamId: z.string().trim().optional().nullable(),
  familyId: z.string().trim().optional().nullable(),
});

const PatchMemberSchema = z.object({
  userId: z.string().trim().min(1, "userId is required"),
  displayName: z.string().trim().min(1).max(60).optional(),
  steamId: z.string().trim().nullable().optional(),
  role: z.enum(["head", "member"]).optional(),
  transferHead: z.boolean().optional(),
  newPassword: z.string().min(8, "Password must be at least 8 characters").max(128).optional(),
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

  const parsed = AddMemberSchema.safeParse(body);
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

  const username = normalizeUsername(parsed.data.username);
  const existing = db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.username, username))
    .get();
  if (existing) {
    return NextResponse.json(
      { error: `Username "${username}" is already taken.` },
      { status: 409 }
    );
  }

  const rawSteamId = parsed.data.steamId?.trim() || "";
  if (rawSteamId && !STEAM_ID_RE.test(rawSteamId)) {
    return NextResponse.json(
      { error: "SteamID64 must be a 17-digit numeric ID." },
      { status: 400 }
    );
  }

  if (rawSteamId) {
    const steamConflict = db
      .select({ username: users.username })
      .from(users)
      .where(eq(users.steamId, rawSteamId))
      .get();
    if (steamConflict) {
      return NextResponse.json(
        { error: `This SteamID64 is already attached to "${steamConflict.username}".` },
        { status: 409 }
      );
    }
  }

  const now = Date.now();
  const newUserId = randomUUID();

  db.insert(users)
    .values({
      id: newUserId,
      username,
      displayName: parsed.data.displayName,
      passwordHash: hashPassword(parsed.data.password),
      role: "member",
      familyGroupId: targetFamilyId,
      steamId: rawSteamId || null,
      createdAt: now,
      updatedAt: now,
    })
    .run();

  db.insert(familyMembers)
    .values({
      familyId: targetFamilyId,
      userId: newUserId,
      role: "member",
      joinedAt: now,
    })
    .run();

  if (rawSteamId) {
    const summary = await fetchSteamPlayerSummary(rawSteamId);
    const existingAcc = db
      .select()
      .from(accounts)
      .where(eq(accounts.steamId, rawSteamId))
      .get();
    if (existingAcc) {
      db.update(accounts)
        .set({
          displayName: summary?.displayName || existingAcc.displayName,
          avatarUrl: summary?.avatarUrl ?? existingAcc.avatarUrl,
          linkedUserId: newUserId,
          isVerified: 0, // manual head attach stays unverified until OpenID proof
          visibilityState: summary?.visibilityState ?? existingAcc.visibilityState,
          familyGroupId: targetFamilyId,
        })
        .where(eq(accounts.steamId, rawSteamId))
        .run();
    } else {
      db.insert(accounts)
        .values({
          steamId: rawSteamId,
          displayName: summary?.displayName || parsed.data.displayName,
          avatarUrl: summary?.avatarUrl ?? null,
          isPrimary: 0,
          familyGroupId: targetFamilyId,
          linkedUserId: newUserId,
          isVerified: 0,
          visibilityState: summary?.visibilityState ?? null,
          lastSyncedAt: null,
        })
        .run();
    }
  }

  return NextResponse.json(
    {
      ok: true,
      userId: newUserId,
      username,
      steamId: rawSteamId || null,
      isVerified: false,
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

  // Manual SteamID64 attach / edit / detach
  if (parsed.data.steamId !== undefined) {
    const raw = parsed.data.steamId ? parsed.data.steamId.trim() : "";
    if (raw && !STEAM_ID_RE.test(raw)) {
      return NextResponse.json(
        { error: "SteamID64 must be a 17-digit numeric ID." },
        { status: 400 }
      );
    }

    if (raw) {
      const conflict = db
        .select({ username: users.username })
        .from(users)
        .where(and(eq(users.steamId, raw), ne(users.id, targetUser.id)))
        .get();
      if (conflict) {
        return NextResponse.json(
          { error: `This SteamID64 is already attached to "${conflict.username}".` },
          { status: 409 }
        );
      }

      // If changing away from a previous SteamID64, clear old account link
      if (targetUser.steamId && targetUser.steamId !== raw) {
        db.update(accounts)
          .set({ linkedUserId: null, isVerified: 0 })
          .where(
            and(
              eq(accounts.steamId, targetUser.steamId),
              eq(accounts.linkedUserId, targetUser.id)
            )
          )
          .run();
      }

      const existingAcc = db
        .select()
        .from(accounts)
        .where(eq(accounts.steamId, raw))
        .get();
      const summary = await fetchSteamPlayerSummary(raw);
      const keepVerified =
        targetUser.steamId === raw && existingAcc?.isVerified === 1 ? 1 : 0;

      if (existingAcc) {
        db.update(accounts)
          .set({
            displayName: summary?.displayName || existingAcc.displayName,
            avatarUrl: summary?.avatarUrl ?? existingAcc.avatarUrl,
            linkedUserId: targetUser.id,
            isVerified: keepVerified,
            visibilityState: summary?.visibilityState ?? existingAcc.visibilityState,
            familyGroupId: familyId,
          })
          .where(eq(accounts.steamId, raw))
          .run();
      } else {
        db.insert(accounts)
          .values({
            steamId: raw,
            displayName: summary?.displayName || targetUser.displayName,
            avatarUrl: summary?.avatarUrl ?? null,
            isPrimary: 0,
            familyGroupId: familyId,
            linkedUserId: targetUser.id,
            isVerified: 0,
            visibilityState: summary?.visibilityState ?? null,
            lastSyncedAt: null,
          })
          .run();
      }

      db.update(users)
        .set({ steamId: raw, updatedAt: now })
        .where(eq(users.id, targetUser.id))
        .run();
    } else {
      if (targetUser.steamId) {
        db.update(accounts)
          .set({ linkedUserId: null, isVerified: 0 })
          .where(
            and(
              eq(accounts.steamId, targetUser.steamId),
              eq(accounts.linkedUserId, targetUser.id)
            )
          )
          .run();
      }
      db.update(users)
        .set({ steamId: null, updatedAt: now })
        .where(eq(users.id, targetUser.id))
        .run();
    }
  }

  // Display name / password updates
  const userUpdates: {
    displayName?: string;
    passwordHash?: string;
    updatedAt: number;
  } = { updatedAt: now };
  if (parsed.data.displayName !== undefined) {
    userUpdates.displayName = parsed.data.displayName;
  }
  if (parsed.data.newPassword) {
    userUpdates.passwordHash = hashPassword(parsed.data.newPassword);
  }
  db.update(users).set(userUpdates).where(eq(users.id, targetUser.id)).run();
  if (parsed.data.newPassword) {
    deleteAllUserSessions(targetUser.id);
  }

  // Transfer Family Head role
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
      // Sync isPrimary on accounts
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
  let deleteAccount = url.searchParams.get("deleteAccount") === "true";

  if (!targetUserId) {
    const body = await req.json().catch(() => ({}));
    if (typeof body?.userId === "string") targetUserId = body.userId.trim();
    if (body?.deleteAccount === true) deleteAccount = true;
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
  if (deleteAccount) {
    deleteAllUserSessions(targetUserId);
    db.delete(users).where(eq(users.id, targetUserId)).run();
  } else {
    db.update(users)
      .set({ familyGroupId: null, role: "member", updatedAt: now })
      .where(eq(users.id, targetUserId))
      .run();
  }

  return NextResponse.json({ ok: true, removedUserId: targetUserId });
}
