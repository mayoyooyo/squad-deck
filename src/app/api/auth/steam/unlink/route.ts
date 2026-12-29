import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { accounts, users } from "@/db/schema";
import { requireUserAuth } from "@/lib/auth";

export async function POST(req: Request) {
  const { user, error } = requireUserAuth(req);
  if (error) return error;

  if (!user.steamId) {
    return NextResponse.json({ ok: true, unlinked: false });
  }

  const now = Date.now();
  db.update(accounts)
    .set({ linkedUserId: null, isVerified: 0 })
    .where(
      and(
        eq(accounts.steamId, user.steamId),
        eq(accounts.linkedUserId, user.id)
      )
    )
    .run();

  db.update(users)
    .set({ steamId: null, updatedAt: now })
    .where(eq(users.id, user.id))
    .run();

  return NextResponse.json({ ok: true, unlinked: true });
}
