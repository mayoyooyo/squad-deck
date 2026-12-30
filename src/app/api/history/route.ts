import { NextResponse } from "next/server";
import { desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { games, nightHistory } from "@/db/schema";
import { safeJsonParse, steamHeaderUrl } from "@/lib/utils";
import { requireMemberAuth } from "@/lib/auth";

const LogHistorySchema = z.object({
  appid: z.number().int().positive(),
  players: z.array(z.string().min(1)).default([]),
  note: z.string().max(500).optional(),
});

export async function GET(req: Request) {
  const appidParam = Number(new URL(req.url).searchParams.get("appid"));
  const rows =
    Number.isFinite(appidParam) && appidParam > 0
      ? db
          .select()
          .from(nightHistory)
          .where(eq(nightHistory.appid, appidParam))
          .orderBy(desc(nightHistory.playedAt))
          .limit(30)
          .all()
      : db
          .select()
          .from(nightHistory)
          .orderBy(desc(nightHistory.playedAt))
          .limit(30)
          .all();

  const appids = Array.from(new Set(rows.map((h) => h.appid)));
  const gameMap = new Map(
    (appids.length > 0
      ? db.select().from(games).where(inArray(games.appid, appids)).all()
      : []
    ).map((g) => [g.appid, g])
  );

  return NextResponse.json({
    history: rows.map((h) => {
      const g = gameMap.get(h.appid);
      return {
        id: h.id,
        appid: h.appid,
        gameName: g?.name || `Steam App ${h.appid}`,
        headerImage: g?.headerImage || steamHeaderUrl(h.appid),
        playedAt: h.playedAt,
        players: safeJsonParse<string[]>(h.playersJson, []),
        note: h.note || "",
      };
    }),
  });
}

export async function POST(req: Request) {
  const auth = requireMemberAuth(req);
  if (auth.error) return auth.error;

  const body = await req.json();
  const parsed = LogHistorySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid history entry" },
      { status: 400 }
    );
  }

  db.insert(nightHistory)
    .values({
      appid: parsed.data.appid,
      playedAt: Date.now(),
      playersJson: JSON.stringify(parsed.data.players),
      note: parsed.data.note ?? null,
    })
    .run();

  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const { searchParams } = new URL(req.url);
  const id = Number(searchParams.get("id"));
  if (!Number.isFinite(id) || id <= 0) {
    return NextResponse.json({ error: "Invalid history id" }, { status: 400 });
  }
  db.delete(nightHistory).where(eq(nightHistory.id, id)).run();
  return NextResponse.json({ ok: true });
}
