import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { accounts, users } from "@/db/schema";
import {
  countOwnedGamesForSteamId,
  getSessionUser,
  hashPassword,
  normalizeUsername,
  requireFamilyHeadAuth,
} from "@/lib/auth";

const CreateUserSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, "Username must be at least 3 characters")
    .max(32, "Username must be at most 32 characters")
    .regex(/^[a-zA-Z0-9_.-]+$/, "Username may only contain letters, numbers, _, ., -"),
  displayName: z.string().trim().min(1, "Display name is required").max(60),
  password: z.string().min(8, "Password must be at least 8 characters").max(128),
  role: z.enum(["host", "member"]).default("member"),
  steamId: z.string().trim().optional().nullable(),
});

export async function GET(req: Request) {
  const { error: authError } = requireFamilyHeadAuth(req);
  if (authError) return authError;

  const allAccounts = db.select().from(accounts).all();
  const accountMap = new Map(allAccounts.map((a) => [a.steamId, a]));

  const rows = db
    .select({
      id: users.id,
      username: users.username,
      displayName: users.displayName,
      role: users.role,
      familyGroupId: users.familyGroupId,
      steamId: users.steamId,
      createdAt: users.createdAt,
      updatedAt: users.updatedAt,
    })
    .from(users)
    .orderBy(asc(users.createdAt))
    .all();

  const items = rows.map((u) => {
    const acc = u.steamId ? accountMap.get(u.steamId) : null;
    return {
      ...u,
      steamDisplayName: acc?.displayName ?? null,
      steamAvatarUrl: acc?.avatarUrl ?? null,
      steamIsPrimary: Boolean(acc?.isPrimary),
      ownedGameCount: countOwnedGamesForSteamId(u.steamId),
    };
  });

  const accountItems = allAccounts
    .map((a) => ({
      steamId: a.steamId,
      displayName: a.displayName,
      avatarUrl: a.avatarUrl,
      isPrimary: Boolean(a.isPrimary),
      familyGroupId: a.familyGroupId,
      gameCount: countOwnedGamesForSteamId(a.steamId),
    }))
    .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary) || b.gameCount - a.gameCount);

  return NextResponse.json({
    ok: true,
    users: items,
    accounts: accountItems,
  });
}

export async function POST(req: Request) {
  const { error: authError } = requireFamilyHeadAuth(req);
  if (authError) return authError;

  try {
    const body = await req.json();
    const parsed = CreateUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid user payload" },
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

    const steamId = parsed.data.steamId?.trim() || null;
    let familyGroupId: string | null = getSessionUser(req)?.familyGroupId ?? null;

    if (steamId) {
      const acc = db
        .select()
        .from(accounts)
        .where(eq(accounts.steamId, steamId))
        .get();
      if (!acc) {
        return NextResponse.json(
          { error: "Selected SteamID64 does not exist in synced accounts." },
          { status: 400 }
        );
      }
      const mapped = db
        .select({ username: users.username })
        .from(users)
        .where(eq(users.steamId, steamId))
        .get();
      if (mapped) {
        return NextResponse.json(
          { error: `This Steam account is already mapped to "${mapped.username}".` },
          { status: 409 }
        );
      }
      if (!familyGroupId && acc.familyGroupId) familyGroupId = acc.familyGroupId;
    }

    if (!familyGroupId) {
      const primary = db
        .select({ familyGroupId: accounts.familyGroupId })
        .from(accounts)
        .where(eq(accounts.isPrimary, 1))
        .get();
      familyGroupId = primary?.familyGroupId || "default";
    }

    const now = Date.now();
    const id = randomUUID();
    db.insert(users)
      .values({
        id,
        username,
        displayName: parsed.data.displayName,
        passwordHash: hashPassword(parsed.data.password),
        role: parsed.data.role,
        familyGroupId,
        steamId,
        createdAt: now,
        updatedAt: now,
      })
      .run();

    return NextResponse.json({ ok: true, id, username }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to create user";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
