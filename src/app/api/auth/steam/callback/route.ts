import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { accounts, families, familyMembers, users } from "@/db/schema";
import {
  clearGuestSessionCookie,
  createUserSession,
  extractCookieValue,
  generateUniqueInviteCode,
  hasHost,
  isHttpsRequest,
  setUserSessionCookie,
} from "@/lib/auth";
import { invalidateLibraryCache } from "@/lib/cache";
import {
  fetchSteamPlayerSummary,
  resolvePublicOrigin,
  STEAM_LOGIN_STATE_COOKIE,
  syncSingleSteamAccount,
  verifyLoginStateCookie,
  verifySteamOpenIdCallback,
} from "@/lib/steam/openid";

function clearStateCookie(res: NextResponse, req: Request, origin: string) {
  res.cookies.set(STEAM_LOGIN_STATE_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttpsRequest(req) || origin.startsWith("https://"),
    path: "/",
    maxAge: 0,
  });
}

export async function GET(req: Request) {
  const origin = resolvePublicOrigin(req);
  const url = new URL(req.url);

  const openIdMode = url.searchParams.get("openid.mode");
  if (openIdMode === "cancel") {
    const res = NextResponse.redirect(`${origin}/login?error=cancelled`, 302);
    clearStateCookie(res, req, origin);
    return res;
  }

  const stateCookie = extractCookieValue(
    req.headers.get("cookie"),
    STEAM_LOGIN_STATE_COOKIE
  );
  const queryState = url.searchParams.get("state");

  if (!verifyLoginStateCookie(stateCookie, queryState)) {
    const res = NextResponse.json(
      { error: "Invalid or expired Steam login state (CSRF check failed)." },
      { status: 403 }
    );
    clearStateCookie(res, req, origin);
    return res;
  }

  const verification = await verifySteamOpenIdCallback(url.searchParams);
  if (!verification.ok) {
    const res = NextResponse.json(
      { error: verification.error || "Invalid Steam OpenID callback." },
      { status: 400 }
    );
    clearStateCookie(res, req, origin);
    return res;
  }

  const steamId = verification.steamId;
  const now = Date.now();
  const summary = await fetchSteamPlayerSummary(steamId);

  const existingUser = db
    .select()
    .from(users)
    .where(eq(users.steamId, steamId))
    .get();

  const existingAcc = db
    .select()
    .from(accounts)
    .where(eq(accounts.steamId, steamId))
    .get();

  const displayName =
    summary?.displayName ||
    existingAcc?.displayName ||
    existingUser?.displayName ||
    `Steam ${steamId.slice(-6)}`;
  const avatarUrl = summary?.avatarUrl ?? existingAcc?.avatarUrl ?? null;
  const visibilityState =
    summary?.visibilityState ?? existingAcc?.visibilityState ?? null;

  let userId: string;
  let assignedFamilyId: string | null = null;
  let isHostAccount = false;

  if (existingUser) {
    userId = existingUser.id;
    const membership = db
      .select()
      .from(familyMembers)
      .where(eq(familyMembers.userId, userId))
      .get();

    if (membership) {
      assignedFamilyId = membership.familyId;
      isHostAccount = membership.role === "head";
    } else if (existingAcc?.familyGroupId) {
      // Host pre-added this SteamID while user was pending
      const fam = db
        .select({ id: families.id })
        .from(families)
        .where(eq(families.id, existingAcc.familyGroupId))
        .get();
      if (fam) {
        assignedFamilyId = fam.id;
        db.insert(familyMembers)
          .values({
            familyId: fam.id,
            userId,
            role: "member",
            joinedAt: now,
          })
          .onConflictDoNothing()
          .run();
      }
    }

    db.update(users)
      .set({
        displayName,
        familyGroupId: assignedFamilyId,
        role: isHostAccount ? "host" : "member",
        updatedAt: now,
      })
      .where(eq(users.id, userId))
      .run();
  } else if (!hasHost()) {
    // First person ever to Sign in with Steam becomes the Host!
    userId = randomUUID();
    assignedFamilyId = randomUUID();
    isHostAccount = true;
    const inviteCode = generateUniqueInviteCode();

    db.insert(families)
      .values({
        id: assignedFamilyId,
        name: `${displayName}'s Family`,
        inviteCode,
        ownerUserId: userId,
        steamFamilyGroupId: null,
        createdAt: now,
        updatedAt: now,
      })
      .run();

    db.insert(users)
      .values({
        id: userId,
        username: `steam_${steamId}`,
        displayName,
        passwordHash: "steam-openid-only",
        role: "host",
        familyGroupId: assignedFamilyId,
        steamId,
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
  } else if (existingAcc?.familyGroupId) {
    // Host pre-added this SteamID64 to the family -> join automatically as verified Member!
    const fam = db
      .select({ id: families.id })
      .from(families)
      .where(eq(families.id, existingAcc.familyGroupId))
      .get();

    userId = randomUUID();
    assignedFamilyId = fam ? fam.id : null;

    db.insert(users)
      .values({
        id: userId,
        username: `steam_${steamId}`,
        displayName,
        passwordHash: "steam-openid-only",
        role: "member",
        familyGroupId: assignedFamilyId,
        steamId,
        createdAt: now,
        updatedAt: now,
      })
      .run();

    if (fam) {
      db.insert(familyMembers)
        .values({
          familyId: fam.id,
          userId,
          role: "member",
          joinedAt: now,
        })
        .run();
    }
  } else {
    // Stranger not added to family yet -> create pending account
    userId = randomUUID();
    assignedFamilyId = null;

    db.insert(users)
      .values({
        id: userId,
        username: `steam_${steamId}`,
        displayName,
        passwordHash: "steam-openid-only",
        role: "member",
        familyGroupId: null,
        steamId,
        createdAt: now,
        updatedAt: now,
      })
      .run();
  }

  // Upsert accounts row (verified!)
  if (existingAcc) {
    db.update(accounts)
      .set({
        displayName,
        avatarUrl,
        linkedUserId: userId,
        isVerified: 1,
        visibilityState,
        familyGroupId: assignedFamilyId ?? existingAcc.familyGroupId,
        isPrimary: isHostAccount ? 1 : existingAcc.isPrimary,
      })
      .where(eq(accounts.steamId, steamId))
      .run();
  } else {
    db.insert(accounts)
      .values({
        steamId,
        displayName,
        avatarUrl,
        isPrimary: isHostAccount ? 1 : 0,
        familyGroupId: assignedFamilyId,
        linkedUserId: userId,
        isVerified: 1,
        visibilityState,
        lastSyncedAt: null,
      })
      .run();
  }

  // Auto-sync Steam games only for Host / Family Members (never pollute library for pending strangers)
  if (assignedFamilyId) {
    try {
      await syncSingleSteamAccount(steamId, {
        userId,
        familyId: assignedFamilyId,
        isPrimary: isHostAccount,
      });
    } catch {
      // fail gracefully so login always succeeds
    }
  }

  invalidateLibraryCache();

  const { token } = createUserSession(userId, now);
  const redirectTarget = assignedFamilyId ? `${origin}/` : `${origin}/profile?pending=1`;
  const res = NextResponse.redirect(redirectTarget, 302);
  setUserSessionCookie(res, token, req);
  clearGuestSessionCookie(res, req);
  clearStateCookie(res, req, origin);
  return res;
}
