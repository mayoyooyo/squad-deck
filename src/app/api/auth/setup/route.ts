import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { accounts, users } from "@/db/schema";
import {
  assertSameOrigin,
  checkPinRateLimit,
  clearPinFailures,
  createUserSession,
  getClientKey,
  getSessionUser,
  hasAnyUsers,
  hashPassword,
  isAdminPinConfigured,
  normalizeUsername,
  recordPinFailure,
  setUserSessionCookie,
  USER_COOKIE_NAME,
  verifyAdminPinValue,
} from "@/lib/auth";

const SetupSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, "Username must be at least 3 characters")
    .max(32, "Username must be at most 32 characters")
    .regex(/^[a-zA-Z0-9_.-]+$/, "Username may only contain letters, numbers, _, ., -"),
  displayName: z.string().trim().min(1, "Display name is required").max(60),
  password: z.string().min(8, "Password must be at least 8 characters").max(128),
  adminPin: z.string().max(64).optional(),
  steamId: z.string().trim().optional().nullable(),
  familyGroupId: z.string().trim().max(64).optional().nullable(),
});

export async function POST(req: Request) {
  const csrfError = assertSameOrigin(req);
  if (csrfError) return csrfError;

  if (hasAnyUsers()) {
    return NextResponse.json(
      { error: "Host account is already initialized. Please sign in instead." },
      { status: 409 }
    );
  }

  const clientKey = `setup:${getClientKey(req)}`;
  const limit = checkPinRateLimit(clientKey);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        error: `Too many failed attempts. Try again in ${limit.retryAfterSeconds}s.`,
        retryAfterSeconds: limit.retryAfterSeconds,
      },
      { status: 429 }
    );
  }

  try {
    const body = await req.json();
    const parsed = SetupSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid setup payload" },
        { status: 400 }
      );
    }

    if (isAdminPinConfigured()) {
      if (!parsed.data.adminPin || !verifyAdminPinValue(parsed.data.adminPin)) {
        recordPinFailure(clientKey);
        return NextResponse.json(
          { error: "Valid Admin PIN is required to create the first Host account." },
          { status: 401 }
        );
      }
    }

    const username = normalizeUsername(parsed.data.username);
    const requestedSteamId = parsed.data.steamId ? parsed.data.steamId.trim() : null;
    let resolvedFamilyGroupId = parsed.data.familyGroupId?.trim() || null;

    if (requestedSteamId) {
      const acc = db
        .select()
        .from(accounts)
        .where(eq(accounts.steamId, requestedSteamId))
        .get();
      if (!acc) {
        return NextResponse.json(
          { error: "Selected SteamID64 was not found in synced accounts." },
          { status: 400 }
        );
      }
      if (!resolvedFamilyGroupId && acc.familyGroupId) {
        resolvedFamilyGroupId = acc.familyGroupId;
      }
      // Mark the host's Steam account as the Family Head (primary)
      db.update(accounts).set({ isPrimary: 0 }).run();
      db.update(accounts)
        .set({ isPrimary: 1 })
        .where(eq(accounts.steamId, requestedSteamId))
        .run();
    } else if (!resolvedFamilyGroupId) {
      const primaryAcc = db
        .select({ familyGroupId: accounts.familyGroupId })
        .from(accounts)
        .where(eq(accounts.isPrimary, 1))
        .get();
      resolvedFamilyGroupId = primaryAcc?.familyGroupId || "default";
    }

    const now = Date.now();
    const userId = randomUUID();
    db.insert(users)
      .values({
        id: userId,
        username,
        displayName: parsed.data.displayName,
        passwordHash: hashPassword(parsed.data.password),
        role: "host",
        familyGroupId: resolvedFamilyGroupId || "default",
        steamId: requestedSteamId || null,
        createdAt: now,
        updatedAt: now,
      })
      .run();

    clearPinFailures(clientKey);
    const { token } = createUserSession(userId, now);
    const res = NextResponse.json(
      { ok: true, userId, role: "host" },
      { status: 201 }
    );
    setUserSessionCookie(res, token, req);

    // Hydrate user profile using synthetic request with new cookie
    const fakeReq = new Request(req.url, {
      headers: { cookie: `${USER_COOKIE_NAME}=${encodeURIComponent(token)}` },
    });
    const sessionUser = getSessionUser(fakeReq);
    if (sessionUser) {
      const hydrated = NextResponse.json(
        { ok: true, authenticated: true, user: sessionUser },
        { status: 201 }
      );
      setUserSessionCookie(hydrated, token, req);
      return hydrated;
    }
    return res;
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to initialize host account";
    if (msg.includes("UNIQUE")) {
      return NextResponse.json(
        { error: "Username or Steam account is already in use." },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
