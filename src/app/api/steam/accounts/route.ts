import { NextResponse } from "next/server";
import { desc } from "drizzle-orm";
import { db } from "@/db";
import { accounts } from "@/db/schema";

export async function GET() {
  try {
    const rows = db
      .select({
        steamId: accounts.steamId,
        displayName: accounts.displayName,
        avatarUrl: accounts.avatarUrl,
        isPrimary: accounts.isPrimary,
        familyGroupId: accounts.familyGroupId,
        lastSyncedAt: accounts.lastSyncedAt,
      })
      .from(accounts)
      .orderBy(desc(accounts.lastSyncedAt))
      .all();

    return NextResponse.json({ ok: true, accounts: rows });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load accounts" },
      { status: 500 }
    );
  }
}
