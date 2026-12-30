import { NextResponse } from "next/server";
import { desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { discoverCache, games, squadWishlist } from "@/db/schema";
import { CURATED_DISCOVER_CATALOG } from "@/lib/steam/demo-seed";
import { steamHeaderUrl } from "@/lib/utils";
import { requireMemberAuth } from "@/lib/auth";

const UpsertWishlistSchema = z.object({
  appid: z.number().int().positive(),
  reason: z.enum(["new_game", "need_extra_copy"]).default("new_game"),
  note: z.string().max(500).nullable().optional(),
});

export async function GET() {
  const rows = db
    .select()
    .from(squadWishlist)
    .orderBy(desc(squadWishlist.addedAt))
    .all();

  const appids = rows.map((w) => w.appid);
  const ownedMap = new Map(
    (appids.length > 0
      ? db.select().from(games).where(inArray(games.appid, appids)).all()
      : []
    ).map((g) => [g.appid, g])
  );
  const cacheMap = new Map(
    (appids.length > 0
      ? db.select().from(discoverCache).where(inArray(discoverCache.appid, appids)).all()
      : []
    ).map((c) => [c.appid, c])
  );
  const curatedMap = new Map(CURATED_DISCOVER_CATALOG.map((c) => [c.appid, c]));

  const items = rows.map((w) => {
    const owned = ownedMap.get(w.appid);
    const cached = cacheMap.get(w.appid);
    const curated = curatedMap.get(w.appid);
    return {
      appid: w.appid,
      reason: w.reason,
      note: w.note,
      addedAt: w.addedAt,
      name:
        owned?.name ||
        cached?.name ||
        curated?.name ||
        `Steam App ${w.appid}`,
      headerImage:
        owned?.headerImage ||
        cached?.headerImage ||
        curated?.headerImage ||
        steamHeaderUrl(w.appid),
      priceThb: cached?.priceThb ?? curated?.priceThb ?? null,
      discountPct: cached?.discountPct ?? curated?.discountPct ?? 0,
      remotePlayTogether: Boolean(
        owned?.remotePlayTogether ||
          cached?.remotePlayTogether ||
          curated?.remotePlayTogether
      ),
      reviewPct: owned?.reviewPct ?? cached?.reviewPct ?? curated?.reviewPct ?? null,
      copyCount: owned?.copyCount ?? 0,
    };
  });

  return NextResponse.json({ items });
}

export async function POST(req: Request) {
  const auth = requireMemberAuth(req);
  if (auth.error) return auth.error;

  const body = await req.json();
  const parsed = UpsertWishlistSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid wishlist item" },
      { status: 400 }
    );
  }

  const now = Date.now();
  db.insert(squadWishlist)
    .values({
      appid: parsed.data.appid,
      reason: parsed.data.reason,
      note: parsed.data.note ?? null,
      addedAt: now,
    })
    .onConflictDoUpdate({
      target: squadWishlist.appid,
      set: {
        reason: parsed.data.reason,
        note: parsed.data.note ?? null,
      },
    })
    .run();

  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const auth = requireMemberAuth(req);
  if (auth.error) return auth.error;

  const { searchParams } = new URL(req.url);
  const appid = Number(searchParams.get("appid"));
  if (!Number.isFinite(appid) || appid <= 0) {
    return NextResponse.json({ error: "Invalid appid" }, { status: 400 });
  }
  db.delete(squadWishlist).where(eq(squadWishlist.appid, appid)).run();
  return NextResponse.json({ ok: true });
}
