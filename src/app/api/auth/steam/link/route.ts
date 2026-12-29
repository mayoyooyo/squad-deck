import { NextResponse } from "next/server";
import { getSessionUser, isHttpsRequest } from "@/lib/auth";
import {
  buildSteamOpenIdRedirectUrl,
  createSteamLinkState,
  resolvePublicOrigin,
  STEAM_LINK_STATE_COOKIE,
  STEAM_LINK_STATE_TTL_MS,
} from "@/lib/steam/openid";

export async function GET(req: Request) {
  const origin = resolvePublicOrigin(req);
  const user = getSessionUser(req);

  if (!user) {
    const accept = req.headers.get("accept") || "";
    if (accept.includes("application/json") && !accept.includes("text/html")) {
      return NextResponse.json(
        { error: "Please sign in before linking a Steam account.", authRequired: true },
        { status: 401 }
      );
    }
    return NextResponse.redirect(`${origin}/login?next=/profile&error=auth_required`, 302);
  }

  const { nonce, cookieValue } = createSteamLinkState(user.id);
  const returnTo = `${origin}/api/auth/steam/callback?state=${encodeURIComponent(nonce)}`;
  const redirectUrl = buildSteamOpenIdRedirectUrl(returnTo, origin);

  const res = NextResponse.redirect(redirectUrl, 302);
  res.cookies.set(STEAM_LINK_STATE_COOKIE, cookieValue, {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttpsRequest(req) || origin.startsWith("https://"),
    path: "/",
    maxAge: Math.floor(STEAM_LINK_STATE_TTL_MS / 1000),
  });
  return res;
}
