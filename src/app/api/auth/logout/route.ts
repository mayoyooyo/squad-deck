import { NextResponse } from "next/server";
import {
  assertSameOrigin,
  clearGuestSessionCookie,
  clearUserSessionCookie,
  deleteUserSession,
  extractCookieValue,
  USER_COOKIE_NAME,
} from "@/lib/auth";

export async function POST(req: Request) {
  const csrfError = assertSameOrigin(req);
  if (csrfError) return csrfError;

  const rawToken = extractCookieValue(req.headers.get("cookie"), USER_COOKIE_NAME);
  deleteUserSession(rawToken);

  const res = NextResponse.json({ ok: true, authenticated: false });
  clearUserSessionCookie(res, req);
  clearGuestSessionCookie(res, req);
  return res;
}
