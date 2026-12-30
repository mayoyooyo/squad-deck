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

  let userId: string;
  let assignedFamilyId: string | null = null;
  let isHostAccount = false;

  try {
    const result = db.transaction((tx) => {
      const existingUser = tx
        .select()
        .from(users)
        .where(eq(users.steamId, steamId))
        .get();

      const existingAcc = tx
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

      // Ensure accounts row exists BEFORE inserting/updating users (users.steam_id FK references accounts.steam_id)
      if (existingAcc) {
        tx.update(accounts)
          .set({
            displayName,
            avatarUrl,
            isVerified: 1,
            visibilityState,
          })
          .where(eq(accounts.steamId, steamId))
          .run();
      } else {
        tx.insert(accounts)
          .values({
            steamId,
            displayName,
            avatarUrl,
            isPrimary: 0,
            familyGroupId: null,
            linkedUserId: null,
            isVerified: 1,
            visibilityState,
            lastSyncedAt: null,
          })
          .run();
      }

      let txUserId: string;
      let txFamilyId: string | null = null;
      let txIsHost = false;

      if (existingUser) {
        txUserId = existingUser.id;
        const membership = tx
          .select()
          .from(familyMembers)
          .where(eq(familyMembers.userId, txUserId))
          .get();

        if (membership) {
          txFamilyId = membership.familyId;
          txIsHost = membership.role === "head";
        } else if (existingAcc?.familyGroupId) {
          // Host pre-added this SteamID while user was pending
          const fam = tx
            .select({ id: families.id })
            .from(families)
            .where(eq(families.id, existingAcc.familyGroupId))
            .get();
          if (fam) {
            txFamilyId = fam.id;
            tx.insert(familyMembers)
              .values({
                familyId: fam.id,
                userId: txUserId,
                role: "member",
                joinedAt: now,
              })
              .onConflictDoNothing()
              .run();
          }
        }

        tx.update(users)
          .set({
            displayName,
            familyGroupId: txFamilyId,
            role: txIsHost ? "host" : "member",
            updatedAt: now,
          })
          .where(eq(users.id, txUserId))
          .run();
      } else if (!hasHost()) {
        // First person ever to Sign in with Steam becomes the Host!
        txUserId = randomUUID();
        txFamilyId = randomUUID();
        txIsHost = true;
        const inviteCode = generateUniqueInviteCode();

        tx.insert(families)
          .values({
            id: txFamilyId,
            name: `${displayName}'s Family`,
            inviteCode,
            ownerUserId: txUserId,
            steamFamilyGroupId: null,
            createdAt: now,
            updatedAt: now,
          })
          .run();

        tx.insert(users)
          .values({
            id: txUserId,
            username: `steam_${steamId}`,
            displayName,
            passwordHash: "steam-openid-only",
            role: "host",
            familyGroupId: txFamilyId,
            steamId,
            createdAt: now,
            updatedAt: now,
          })
          .run();

        tx.insert(familyMembers)
          .values({
            familyId: txFamilyId,
            userId: txUserId,
            role: "head",
            joinedAt: now,
          })
          .run();
      } else if (existingAcc?.familyGroupId) {
        // Host pre-added this SteamID64 to the family -> join automatically as verified Member!
        const fam = tx
          .select({ id: families.id })
          .from(families)
          .where(eq(families.id, existingAcc.familyGroupId))
          .get();

        txUserId = randomUUID();
        txFamilyId = fam ? fam.id : null;

        tx.insert(users)
          .values({
            id: txUserId,
            username: `steam_${steamId}`,
            displayName,
            passwordHash: "steam-openid-only",
            role: "member",
            familyGroupId: txFamilyId,
            steamId,
            createdAt: now,
            updatedAt: now,
          })
          .run();

        if (fam) {
          tx.insert(familyMembers)
            .values({
              familyId: fam.id,
              userId: txUserId,
              role: "member",
              joinedAt: now,
            })
            .run();
        }
      } else {
        // Stranger not added to family yet -> create pending account
        txUserId = randomUUID();
        txFamilyId = null;

        tx.insert(users)
          .values({
            id: txUserId,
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

      tx.update(accounts)
        .set({
          linkedUserId: txUserId,
          familyGroupId: txFamilyId ?? existingAcc?.familyGroupId ?? null,
          isPrimary: txIsHost ? 1 : (existingAcc?.isPrimary ?? 0),
        })
        .where(eq(accounts.steamId, steamId))
        .run();

      return {
        userId: txUserId,
        assignedFamilyId: txFamilyId,
        isHostAccount: txIsHost,
      };
    });

    userId = result.userId;
    assignedFamilyId = result.assignedFamilyId;
    isHostAccount = result.isHostAccount;
  } catch (err) {
    console.error("[steam/callback] failed to persist Steam login:", err);
    const res = NextResponse.redirect(`${origin}/login?error=callback_failed`, 302);
    clearStateCookie(res, req, origin);
    return res;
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
