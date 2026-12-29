import { NextResponse } from "next/server";
import { and, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { accounts, users } from "@/db/schema";
import {
  deleteAllUserSessions,
  getSessionUser,
  hashPassword,
  requireFamilyHeadAuth,
} from "@/lib/auth";

const UpdateUserSchema = z.object({
  displayName: z.string().trim().min(1).max(60).optional(),
  role: z.enum(["host", "member"]).optional(),
  steamId: z.string().trim().nullable().optional(),
  newPassword: z.string().min(8, "Password must be at least 8 characters").max(128).optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { error: authError } = requireFamilyHeadAuth(req);
  if (authError) return authError;

  const { id } = await context.params;
  const target = db.select().from(users).where(eq(users.id, id)).get();
  if (!target) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  try {
    const body = await req.json();
    const parsed = UpdateUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid update payload" },
        { status: 400 }
      );
    }

    // Prevent demoting the last host
    if (parsed.data.role === "member" && target.role === "host") {
      const otherHost = db
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.role, "host"), ne(users.id, id)))
        .get();
      if (!otherHost) {
        return NextResponse.json(
          { error: "Cannot demote the only Host account." },
          { status: 400 }
        );
      }
    }

    let nextSteamId = target.steamId;
    if (parsed.data.steamId !== undefined) {
      const normalized = parsed.data.steamId ? parsed.data.steamId.trim() : null;
      if (normalized) {
        const acc = db
          .select({ steamId: accounts.steamId })
          .from(accounts)
          .where(eq(accounts.steamId, normalized))
          .get();
        if (!acc) {
          return NextResponse.json(
            { error: "Selected SteamID64 does not exist in synced accounts." },
            { status: 400 }
          );
        }
        const conflict = db
          .select({ username: users.username })
          .from(users)
          .where(and(eq(users.steamId, normalized), ne(users.id, id)))
          .get();
        if (conflict) {
          return NextResponse.json(
            { error: `This Steam account is already mapped to "${conflict.username}".` },
            { status: 409 }
          );
        }
      }
      nextSteamId = normalized;
    }

    const updates: {
      displayName?: string;
      role?: string;
      steamId?: string | null;
      passwordHash?: string;
      updatedAt: number;
    } = {
      updatedAt: Date.now(),
    };

    if (parsed.data.displayName !== undefined) updates.displayName = parsed.data.displayName;
    if (parsed.data.role !== undefined) updates.role = parsed.data.role;
    if (parsed.data.steamId !== undefined) updates.steamId = nextSteamId;
    if (parsed.data.newPassword) {
      updates.passwordHash = hashPassword(parsed.data.newPassword);
    }

    db.update(users).set(updates).where(eq(users.id, id)).run();

    // Invalidate existing sessions if password was reset
    if (parsed.data.newPassword) {
      deleteAllUserSessions(id);
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update user" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { error: authError } = requireFamilyHeadAuth(req);
  if (authError) return authError;

  const { id } = await context.params;
  const actor = getSessionUser(req);
  if (actor && actor.id === id) {
    return NextResponse.json(
      { error: "You cannot delete the account you are currently signed in as." },
      { status: 400 }
    );
  }

  const target = db.select().from(users).where(eq(users.id, id)).get();
  if (!target) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  if (target.role === "host") {
    const otherHost = db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.role, "host"), ne(users.id, id)))
      .get();
    if (!otherHost) {
      return NextResponse.json(
        { error: "Cannot delete the only Host account." },
        { status: 400 }
      );
    }
  }

  deleteAllUserSessions(id);
  db.delete(users).where(eq(users.id, id)).run();
  return NextResponse.json({ ok: true });
}
