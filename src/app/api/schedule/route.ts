import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { gameNights, games, hostedServers } from "@/db/schema";
import { safeJsonParse } from "@/lib/utils";

const CreateNightSchema = z.object({
  title: z.string().trim().min(2).max(100),
  appid: z.number().int().positive().nullable().optional(),
  serverId: z.string().trim().max(60).nullable().optional(),
  scheduledAt: z.number().int().positive(),
});

export async function GET() {
  try {
    const now = Date.now();
    const rows = db
      .select()
      .from(gameNights)
      .orderBy(asc(gameNights.scheduledAt))
      .all()
      .filter((r) => r.scheduledAt >= now - 6 * 60 * 60 * 1000);

    const gameMap = new Map(
      db.select({ appid: games.appid, name: games.name }).from(games).all().map((g) => [g.appid, g.name])
    );
    const serverMap = new Map(
      db
        .select({ id: hostedServers.id, name: hostedServers.name, status: hostedServers.status })
        .from(hostedServers)
        .all()
        .map((s) => [s.id, s])
    );

    const nights = rows.map((r) => ({
      id: r.id,
      title: r.title,
      appid: r.appid,
      gameName: r.appid ? gameMap.get(r.appid) ?? null : null,
      server: r.serverId ? serverMap.get(r.serverId) ?? null : null,
      scheduledAt: r.scheduledAt,
      rsvps: safeJsonParse<Array<{ name: string; status: "going" | "maybe" | "pass" }>>(
        r.rsvpsJson,
        []
      ),
    }));

    return NextResponse.json({ nights });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load game nights" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = CreateNightSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid schedule payload" },
        { status: 400 }
      );
    }

    const id = randomBytes(4).toString("hex");
    db.insert(gameNights)
      .values({
        id,
        title: parsed.data.title,
        appid: parsed.data.appid ?? null,
        serverId: parsed.data.serverId ?? null,
        scheduledAt: parsed.data.scheduledAt,
        rsvpsJson: "[]",
        createdAt: Date.now(),
      })
      .run();

    return NextResponse.json({ ok: true, id }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to schedule game night" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  const { searchParams } = new URL(req.url);
  const id = (searchParams.get("id") || "").trim();
  if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });
  db.delete(gameNights).where(eq(gameNights.id, id)).run();
  return NextResponse.json({ ok: true });
}
