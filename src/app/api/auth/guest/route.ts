import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { accounts, families } from "@/db/schema";
import {
  assertSameOrigin,
  checkPinRateLimit,
  getClientKey,
  recordPinFailure,
  setGuestSessionCookie,
  signGuestSessionToken,
} from "@/lib/auth";
import { resolveVanityOrSteamId } from "@/lib/steam/public";
import { checkRateLimit, getTrustedClientIp } from "@/lib/security";

const GuestSchema = z.object({
  input: z.string().trim().min(1, "Enter a SteamID64 or Steam profile URL").max(200),
});

export async function POST(req: Request) {
  const csrfError = assertSameOrigin(req);
  if (csrfError) return csrfError;

  const rl = checkRateLimit("guest-auth", getTrustedClientIp(req), {
    limit: 10,
    windowMs: 60_000,
  });
  if (!rl.ok) {
    return NextResponse.json(
      { error: `Too many requests. Try again in ${rl.retryAfterSec}s.` },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  const clientKey = `guest:${getClientKey(req)}`;
  const limit = checkPinRateLimit(clientKey);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        error: `Too many attempts. Try again in ${limit.retryAfterSeconds}s.`,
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

  const parsed = GuestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid Steam ID input" },
      { status: 400 }
    );
  }

  let steamId: string;
  try {
    steamId = await resolveVanityOrSteamId(
      parsed.data.input,
      (process.env.STEAM_WEB_API_KEY || "").trim() || undefined
    );
  } catch (err) {
    recordPinFailure(clientKey);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not resolve Steam ID." },
      { status: 400 }
    );
  }

  const acc = db
    .select()
    .from(accounts)
    .where(eq(accounts.steamId, steamId))
    .get();

  if (!acc || !acc.familyGroupId) {
    recordPinFailure(clientKey);
    return NextResponse.json(
      { error: "Steam ID not found in this family yet. Ask the Host to add you." },
      { status: 404 }
    );
  }

  const fam = db
    .select({ id: families.id, name: families.name })
    .from(families)
    .where(eq(families.id, acc.familyGroupId))
    .get();

  if (!fam) {
    return NextResponse.json(
      { error: "Steam ID not found in this family yet. Ask the Host to add you." },
      { status: 404 }
    );
  }

  const token = signGuestSessionToken(acc.steamId, fam.id);
  const res = NextResponse.json({
    ok: true,
    user: {
      id: `guest:${acc.steamId}`,
      username: acc.steamId,
      displayName: acc.displayName,
      role: "guest",
      isGuest: true,
      isPending: false,
      familyId: fam.id,
      familyName: fam.name,
      familyRole: null,
      steamId: acc.steamId,
      steamDisplayName: acc.displayName,
      steamAvatarUrl: acc.avatarUrl ?? null,
    },
  });
  setGuestSessionCookie(res, token, req);
  return res;
}
