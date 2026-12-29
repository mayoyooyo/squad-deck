import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { families, familyMembers, users } from "@/db/schema";
import {
  assertSameOrigin,
  checkPinRateLimit,
  createUserSession,
  generateUniqueInviteCode,
  getClientKey,
  getSessionUser,
  hashPassword,
  normalizeUsername,
  recordPinFailure,
  setUserSessionCookie,
  USER_COOKIE_NAME,
} from "@/lib/auth";

const RegisterSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, "Username must be at least 3 characters")
    .max(32, "Username must be at most 32 characters")
    .regex(/^[a-zA-Z0-9_.-]+$/, "Username may only contain letters, numbers, _, ., -"),
  displayName: z.string().trim().min(1, "Display name is required").max(60),
  password: z.string().min(8, "Password must be at least 8 characters").max(128),
  inviteCode: z.string().trim().max(16).optional().nullable(),
  familyName: z.string().trim().max(60).optional().nullable(),
});

export async function POST(req: Request) {
  const csrfError = assertSameOrigin(req);
  if (csrfError) return csrfError;

  const clientKey = `register:${getClientKey(req)}`;
  const limit = checkPinRateLimit(clientKey);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        error: `Too many registration attempts. Try again in ${limit.retryAfterSeconds}s.`,
        retryAfterSeconds: limit.retryAfterSeconds,
      },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const parsed = RegisterSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid registration payload" },
      { status: 400 }
    );
  }

  const username = normalizeUsername(parsed.data.username);
  const inviteCode = parsed.data.inviteCode?.trim().toUpperCase() || "";
  const familyName = parsed.data.familyName?.trim() || "";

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

  let joinFamily: { id: string; name: string } | null = null;
  if (inviteCode) {
    const fam = db
      .select({ id: families.id, name: families.name })
      .from(families)
      .where(eq(families.inviteCode, inviteCode))
      .get();
    if (!fam) {
      recordPinFailure(clientKey);
      return NextResponse.json(
        { error: "Invalid family invite code." },
        { status: 404 }
      );
    }
    joinFamily = fam;
  }

  try {
    const now = Date.now();
    const userId = randomUUID();
    let assignedFamilyId: string | null = null;
    let assignedRole: "host" | "member" = "member";
    let createdInviteCode: string | null = null;

    if (joinFamily) {
      assignedFamilyId = joinFamily.id;
      assignedRole = "member";
    } else if (familyName) {
      assignedFamilyId = randomUUID();
      assignedRole = "host";
      createdInviteCode = generateUniqueInviteCode();
    }

    db.insert(users)
      .values({
        id: userId,
        username,
        displayName: parsed.data.displayName,
        passwordHash: hashPassword(parsed.data.password),
        role: assignedRole,
        familyGroupId: assignedFamilyId,
        steamId: null,
        createdAt: now,
        updatedAt: now,
      })
      .run();

    if (joinFamily) {
      db.insert(familyMembers)
        .values({
          familyId: joinFamily.id,
          userId,
          role: "member",
          joinedAt: now,
        })
        .run();
    } else if (familyName && assignedFamilyId && createdInviteCode) {
      db.insert(families)
        .values({
          id: assignedFamilyId,
          name: familyName,
          inviteCode: createdInviteCode,
          ownerUserId: userId,
          steamFamilyGroupId: null,
          createdAt: now,
          updatedAt: now,
        })
        .run();
      db.insert(familyMembers)
        .values({
          familyId: assignedFamilyId,
          userId,
          role: "head",
          joinedAt: now,
        })
        .run();
    }

    const { token } = createUserSession(userId, now);
    const fakeReq = new Request(req.url, {
      headers: { cookie: `${USER_COOKIE_NAME}=${encodeURIComponent(token)}` },
    });
    const sessionUser = getSessionUser(fakeReq);

    const res = NextResponse.json(
      {
        ok: true,
        authenticated: true,
        user: sessionUser,
        inviteCode: createdInviteCode,
      },
      { status: 201 }
    );
    setUserSessionCookie(res, token, req);
    return res;
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to register account";
    if (msg.includes("UNIQUE")) {
      return NextResponse.json(
        { error: "Username is already taken." },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
