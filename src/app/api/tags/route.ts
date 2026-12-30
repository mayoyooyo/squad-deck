import { NextResponse } from "next/server";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { gameTags, tags } from "@/db/schema";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const q = (searchParams.get("q") || "").trim().toLowerCase();

    const rows = db
      .select({
        id: tags.id,
        name: tags.name,
        gameCount: sql<number>`count(${gameTags.appid})`,
        totalVotes: sql<number>`sum(${gameTags.votes})`,
      })
      .from(tags)
      .innerJoin(gameTags, eq(tags.id, gameTags.tagId))
      .groupBy(tags.id, tags.name)
      .all();

    const filtered = rows
      .filter((r) => (!q ? true : r.name.toLowerCase().includes(q)))
      .sort(
        (a, b) =>
          Number(b.gameCount) - Number(a.gameCount) ||
          Number(b.totalVotes) - Number(a.totalVotes)
      );

    return NextResponse.json(
      {
        tags: filtered.map((r) => ({
          id: r.id,
          name: r.name,
          gameCount: Number(r.gameCount),
          totalVotes: Number(r.totalVotes),
        })),
      },
      { headers: { "Cache-Control": "private, max-age=30, stale-while-revalidate=120" } }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to fetch tags" },
      { status: 500 }
    );
  }
}
