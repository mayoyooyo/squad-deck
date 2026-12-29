import { NextResponse } from "next/server";
import { isHttpsRequest } from "@/lib/auth";
import {
  buildSteamOpenIdRedirectUrl,
  createLoginStateCookie,
  resolvePublicOrigin,
  STEAM_LINK_STATE_TTL_MS,
  STEAM_LOGIN_STATE_COOKIE,
} from "@/lib/steam/openid";

export async function GET(req: Request) {
  const origin = resolvePublicOrigin(req);
  const { nonce, cookieValue } = createLoginStateCookie();
  const returnTo = `${origin}/api/auth/steam/callback?state=${encodeURIComponent(nonce)}`;
  const redirectUrl = buildSteamOpenIdRedirectUrl(returnTo, origin);

  const res = NextResponse.redirect(redirectUrl, 302);
  res.cookies.set(STEAM_LOGIN_STATE_COOKIE, cookieValue, {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttpsRequest(req) || origin.startsWith("https://"),
    path: "/",
    maxAge: Math.floor(STEAM_LINK_STATE_TTL_MS / 1000),
  });
  return res;
}
