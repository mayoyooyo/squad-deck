import { NextResponse } from "next/server";
import { z } from "zod";
import {
  assertSameOrigin,
  checkPinRateLimit,
  clearPinFailures,
  FRIEND_COOKIE_NAME,
  getClientKey,
  isFriendPinConfigured,
  isHttpsRequest,
  isRequestAdminAuthenticated,
  isRequestFriendWakeAllowed,
  recordPinFailure,
  signRoleSessionToken,
  verifyFriendPinValue,
} from "@/lib/auth";

const UnlockSchema = z.object({
  pin: z.string().min(1, "Please enter the Friend PIN").max(64),
});

export async function GET(req: Request) {
  return NextResponse.json({
    friendPinConfigured: isFriendPinConfigured(),
    canWake: isRequestFriendWakeAllowed(req),
    isAdmin: isRequestAdminAuthenticated(req),
  });
}

export async function POST(req: Request) {
  const csrfError = assertSameOrigin(req);
  if (csrfError) return csrfError;
  if (!isFriendPinConfigured()) {
    return NextResponse.json(
      {
        error: "Friend Wake PIN is not configured yet (set SQUAD_DECK_FRIEND_PIN).",
        friendPinConfigured: false,
      },
      { status: 503 }
    );
  }

  const clientKey = `friend:${getClientKey(req)}`;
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

    if (!verifyFriendPinValue(parsed.data.pin)) {
      recordPinFailure(clientKey);
      return NextResponse.json({ error: "Incorrect Friend PIN." }, { status: 401 });
    }

    clearPinFailures(clientKey);
    const token = signRoleSessionToken("friend");
    const res = NextResponse.json({ ok: true, canWake: true });
    res.cookies.set(FRIEND_COOKIE_NAME, token, {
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
  const res = NextResponse.json({ ok: true, canWake: false });
  res.cookies.set(FRIEND_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return res;
}
