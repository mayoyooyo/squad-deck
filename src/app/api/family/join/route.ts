import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { accounts, families, familyMembers, users } from "@/db/schema";
import {
  checkPinRateLimit,
  getClientKey,
  recordPinFailure,
  requireUserAuth,
} from "@/lib/auth";

const JoinSchema = z.object({
  inviteCode: z.string().trim().min(4, "Invite code is required").max(16),
});

export async function POST(req: Request) {
  const { user, error } = requireUserAuth(req);
  if (error) return error;

  if (user.familyId) {
    return NextResponse.json(
      { error: "You already belong to a family. Leave your current family first." },
      { status: 409 }
    );
  }

  const clientKey = `famjoin:${getClientKey(req)}:${user.id}`;
  const limit = checkPinRateLimit(clientKey);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        error: `Too many invalid invite attempts. Try again in ${limit.retryAfterSeconds}s.`,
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

  const parsed = JoinSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid invite code" },
      { status: 400 }
    );
  }

  const code = parsed.data.inviteCode.trim().toUpperCase();
  const fam = db
    .select()
    .from(families)
    .where(eq(families.inviteCode, code))
    .get();

  if (!fam) {
    recordPinFailure(clientKey);
    return NextResponse.json(
      { error: "Invalid family invite code." },
      { status: 404 }
    );
  }

  const now = Date.now();
  db.insert(familyMembers)
    .values({
      familyId: fam.id,
      userId: user.id,
      role: "member",
      joinedAt: now,
    })
    .run();

  db.update(users)
    .set({ familyGroupId: fam.id, role: "member", updatedAt: now })
    .where(eq(users.id, user.id))
    .run();

  if (user.steamId) {
    db.update(accounts)
      .set({ familyGroupId: fam.id })
      .where(eq(accounts.steamId, user.steamId))
      .run();
  }

  return NextResponse.json({
    ok: true,
    family: {
      id: fam.id,
      name: fam.name,
      role: "member",
    },
  });
}
