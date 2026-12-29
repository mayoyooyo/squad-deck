import { NextResponse } from "next/server";
import { z } from "zod";
import {
  ADMIN_COOKIE_NAME,
  assertSameOrigin,
  checkPinRateLimit,
  clearPinFailures,
  getClientKey,
  isAdminAuthRequired,
  isAdminPinConfigured,
  isHttpsRequest,
  isRequestAdminAuthenticated,
  recordPinFailure,
  signAdminSessionToken,
} from "@/lib/auth";

const UnlockSchema = z.object({
  pin: z.string().min(1, "Please enter your Admin PIN").max(64),
});

export async function GET(req: Request) {
  return NextResponse.json({
    pinConfigured: isAdminPinConfigured(),
    authRequired: isAdminAuthRequired(),
    authenticated: isRequestAdminAuthenticated(req),
  });
}

export async function POST(req: Request) {
  const csrfError = assertSameOrigin(req);
  if (csrfError) return csrfError;
  if (!isAdminPinConfigured()) {
    return NextResponse.json(
      {
        error:
          "SQUAD_DECK_ADMIN_PIN is not configured on the server. Set it in .env / docker-compose.yml first.",
        pinConfigured: false,
      },
      { status: isAdminAuthRequired() ? 503 : 400 }
    );
  }

  const clientKey = getClientKey(req);
  const limit = checkPinRateLimit(clientKey);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        error: `Too many wrong PIN attempts. Try again in ${limit.retryAfterSeconds}s.`,
        retryAfterSeconds: limit.retryAfterSeconds,
      },
      { status: 429 }
    );
  }

  try {
    const body = await req.json();
    const parsed = UnlockSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid PIN payload" },
        { status: 400 }
      );
    }

    const { verifyAdminPinValue } = await import("@/lib/auth");
    if (!verifyAdminPinValue(parsed.data.pin)) {
      recordPinFailure(clientKey);
      return NextResponse.json(
        { error: "Incorrect Admin PIN." },
        { status: 401 }
      );
    }

    clearPinFailures(clientKey);
    const token = signAdminSessionToken();
    const res = NextResponse.json({ ok: true, authenticated: true });
    res.cookies.set(ADMIN_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: isHttpsRequest(req),
      path: "/",
      maxAge: 60 * 60 * 24,
    });
    return res;
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true, authenticated: false });
  res.cookies.set(ADMIN_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return res;
}
