import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { freeGameClaims, freeGames } from "@/db/schema";

const ClaimSchema = z.object({
  freeGameId: z.string().min(1).max(160),
  claimerName: z.string().trim().min(1, "Enter your nickname first").max(40),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = ClaimSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid claim request" },
        { status: 400 }
      );
    }

    const { freeGameId, claimerName } = parsed.data;
    const game = db
      .select({ id: freeGames.id })
      .from(freeGames)
      .where(eq(freeGames.id, freeGameId))
      .get();
    if (!game) {
      return NextResponse.json({ error: "Free game not found" }, { status: 404 });
    }

    const existing = db
      .select()
      .from(freeGameClaims)
      .where(
        and(
          eq(freeGameClaims.freeGameId, freeGameId),
          eq(freeGameClaims.claimerName, claimerName)
        )
      )
      .get();

    if (existing) {
      db.delete(freeGameClaims)
        .where(
          and(
            eq(freeGameClaims.freeGameId, freeGameId),
            eq(freeGameClaims.claimerName, claimerName)
          )
        )
        .run();
      return NextResponse.json({ ok: true, claimed: false });
    }

    db.insert(freeGameClaims)
      .values({
        freeGameId,
        claimerName,
        claimedAt: Date.now(),
      })
      .run();

    return NextResponse.json({ ok: true, claimed: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update claim" },
      { status: 500 }
    );
  }
}
