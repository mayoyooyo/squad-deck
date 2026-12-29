import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { users } from "@/db/schema";
import {
  assertSameOrigin,
  checkPinRateLimit,
  clearPinFailures,
  createUserSession,
  getClientKey,
  getSessionUser,
  normalizeUsername,
  recordPinFailure,
  setUserSessionCookie,
  USER_COOKIE_NAME,
  verifyPassword,
} from "@/lib/auth";

const LoginSchema = z.object({
  username: z.string().trim().min(1, "Username is required").max(64),
  password: z.string().min(1, "Password is required").max(128),
});

export async function POST(req: Request) {
  const csrfError = assertSameOrigin(req);
  if (csrfError) return csrfError;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const parsed = LoginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid login payload" },
      { status: 400 }
    );
  }

  const username = normalizeUsername(parsed.data.username);
  const clientKey = `login:${getClientKey(req)}:${username}`;
  const limit = checkPinRateLimit(clientKey);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        error: `Too many failed login attempts. Try again in ${limit.retryAfterSeconds}s.`,
        retryAfterSeconds: limit.retryAfterSeconds,
      },
      { status: 429 }
    );
  }

  const user = db
    .select({
      id: users.id,
      username: users.username,
      passwordHash: users.passwordHash,
    })
    .from(users)
    .where(eq(users.username, username))
    .get();

  if (!user || !verifyPassword(parsed.data.password, user.passwordHash)) {
    recordPinFailure(clientKey);
    return NextResponse.json(
      { error: "Invalid username or password." },
      { status: 401 }
    );
  }

  clearPinFailures(clientKey);
  const { token } = createUserSession(user.id);
  const fakeReq = new Request(req.url, {
    headers: { cookie: `${USER_COOKIE_NAME}=${encodeURIComponent(token)}` },
  });
  const sessionUser = getSessionUser(fakeReq);

  const res = NextResponse.json({
    ok: true,
    authenticated: true,
    user: sessionUser,
  });
  setUserSessionCookie(res, token, req);
  return res;
}
