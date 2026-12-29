import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { accounts, users } from "@/db/schema";
import { extractCookieValue, getSessionUser, isHttpsRequest } from "@/lib/auth";
import {
  fetchSteamPlayerSummary,
  resolvePublicOrigin,
  STEAM_LINK_STATE_COOKIE,
  syncSingleSteamAccount,
  verifySteamLinkState,
  verifySteamOpenIdCallback,
} from "@/lib/steam/openid";

function clearStateCookie(res: NextResponse, req: Request, origin: string) {
  res.cookies.set(STEAM_LINK_STATE_COOKIE, "", {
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
  const user = getSessionUser(req);

  if (!user) {
    const res = NextResponse.json(
      { error: "Authentication required to complete Steam link.", authRequired: true },
      { status: 401 }
    );
    clearStateCookie(res, req, origin);
    return res;
  }

  const openIdMode = url.searchParams.get("openid.mode");
  if (openIdMode === "cancel") {
    const res = NextResponse.redirect(`${origin}/profile?steam=cancelled`, 302);
    clearStateCookie(res, req, origin);
    return res;
  }

  const stateCookie = extractCookieValue(
    req.headers.get("cookie"),
    STEAM_LINK_STATE_COOKIE
  );
  const queryState = url.searchParams.get("state");

  if (!verifySteamLinkState(stateCookie, queryState, user.id)) {
    const res = NextResponse.json(
      { error: "Invalid or expired Steam link state (CSRF check failed)." },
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

  const existingAcc = db
    .select()
    .from(accounts)
    .where(eq(accounts.steamId, steamId))
    .get();

  const existingUserWithSteam = db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.steamId, steamId))
    .get();

  if (existingUserWithSteam && existingUserWithSteam.id !== user.id) {
    if (existingAcc?.isVerified === 1) {
      const res = NextResponse.redirect(
        `${origin}/profile?steam=error&reason=already_linked`,
        302
      );
      clearStateCookie(res, req, origin);
      return res;
    }
    db.update(users)
      .set({ steamId: null, updatedAt: now })
      .where(eq(users.id, existingUserWithSteam.id))
      .run();
  }

  const summary = await fetchSteamPlayerSummary(steamId);
  const displayName =
    summary?.displayName ||
    existingAcc?.displayName ||
    user.displayName ||
    `Steam ${steamId.slice(-6)}`;
  const avatarUrl = summary?.avatarUrl ?? existingAcc?.avatarUrl ?? null;
  const visibilityState =
    summary?.visibilityState ?? existingAcc?.visibilityState ?? null;

  if (user.steamId && user.steamId !== steamId) {
    db.update(accounts)
      .set({ linkedUserId: null, isVerified: 0 })
      .where(eq(accounts.steamId, user.steamId))
      .run();
  }

  if (existingAcc) {
    db.update(accounts)
      .set({
        displayName,
        avatarUrl,
        linkedUserId: user.id,
        isVerified: 1,
        visibilityState,
        familyGroupId: user.familyId ?? existingAcc.familyGroupId,
        isPrimary: user.familyRole === "head" ? 1 : existingAcc.isPrimary,
      })
      .where(eq(accounts.steamId, steamId))
      .run();
  } else {
    db.insert(accounts)
      .values({
        steamId,
        displayName,
        avatarUrl,
        isPrimary: user.familyRole === "head" ? 1 : 0,
        familyGroupId: user.familyId,
        linkedUserId: user.id,
        isVerified: 1,
        visibilityState,
        lastSyncedAt: null,
      })
      .run();
  }

  // Update user steamId and sync displayName with Steam persona name
  db.update(users)
    .set({
      steamId,
      displayName: summary?.displayName || user.displayName,
      updatedAt: now,
    })
    .where(eq(users.id, user.id))
    .run();

  // Auto-sync user's Steam games immediately (fail gracefully so linking always succeeds)
  let syncedParam = "";
  try {
    const syncRes = await syncSingleSteamAccount(steamId, {
      userId: user.id,
      familyId: user.familyId,
      isPrimary: user.familyRole === "head",
    });
    if (syncRes.ok) {
      syncedParam = `&synced=${syncRes.syncedCount}`;
    } else {
      syncedParam = "&synced=0";
    }
  } catch {
    syncedParam = "&synced=0";
  }

  const res = NextResponse.redirect(`${origin}/profile?steam=linked${syncedParam}`, 302);
  clearStateCookie(res, req, origin);
  return res;
}
