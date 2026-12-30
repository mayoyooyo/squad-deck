import { NextResponse } from "next/server";
import { eq, inArray, lt } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { games, hostedServers, userGameMeta, voteBallots, voteSessions } from "@/db/schema";
import { APP_CONFIG } from "@/lib/config";
import { generateVoteCode, isPublicAddress, safeJsonParse, steamHeaderUrl } from "@/lib/utils";
import { checkRateLimit, getTrustedClientIp } from "@/lib/security";

const CreateRoomSchema = z.object({
  action: z.literal("create"),
  title: z.string().min(1).max(120).default("Tonight's Co-op Vote"),
  appids: z.array(z.number().int().positive()).min(2).max(12),
});

const CastVoteSchema = z.object({
  action: z.literal("cast"),
  code: z.string().min(4).max(12),
  voterName: z.string().trim().min(1).max(40),
  appid: z.number().int().positive(),
  vote: z.union([z.literal(1), z.literal(0), z.literal(-1)]),
});

const VotePostSchema = z.discriminatedUnion("action", [
  CreateRoomSchema,
  CastVoteSchema,
]);

function pruneExpiredVotes(now = Date.now()): void {
  const expired = db
    .select({ code: voteSessions.code })
    .from(voteSessions)
    .where(lt(voteSessions.expiresAt, now))
    .all();
  if (expired.length === 0) return;
  const codes = expired.map((r) => r.code);
  db.delete(voteBallots).where(inArray(voteBallots.code, codes)).run();
  db.delete(voteSessions).where(inArray(voteSessions.code, codes)).run();
}

export async function GET(req: Request) {
  pruneExpiredVotes();
  const { searchParams } = new URL(req.url);
  const code = (searchParams.get("code") || "").trim().toUpperCase();
  if (!code) {
    return NextResponse.json({ error: "Missing vote room code" }, { status: 400 });
  }

  const session = db
    .select()
    .from(voteSessions)
    .where(eq(voteSessions.code, code))
    .get();

  if (!session) {
    return NextResponse.json({ error: "Vote room not found" }, { status: 404 });
  }

  const appids = safeJsonParse<number[]>(session.appidsJson, []);
  const ballots = db
    .select()
    .from(voteBallots)
    .where(eq(voteBallots.code, code))
    .all();

  const gameMap = new Map(
    (appids.length > 0
      ? db.select().from(games).where(inArray(games.appid, appids)).all()
      : []
    ).map((g) => [g.appid, g])
  );
  const metaMap = new Map(
    (appids.length > 0
      ? db.select().from(userGameMeta).where(inArray(userGameMeta.appid, appids)).all()
      : []
    ).map((m) => [m.appid, m])
  );

  const serverByApp = new Map<
    number,
    { id: string; name: string; status: string; hostPort: number; publicAddr: string }
  >();
  if (appids.length > 0) {
    for (const s of db
      .select({
        appid: hostedServers.appid,
        id: hostedServers.id,
        name: hostedServers.name,
        status: hostedServers.status,
        hostPort: hostedServers.hostPort,
        publicAddr: hostedServers.publicAddr,
      })
      .from(hostedServers)
      .where(inArray(hostedServers.appid, appids))
      .all()) {
      if (s.appid !== null && !serverByApp.has(s.appid)) {
        const publicAddr = isPublicAddress(s.publicAddr) ? s.publicAddr.trim() : "";
        serverByApp.set(s.appid, {
          id: s.id,
          name: s.name,
          status: s.status,
          hostPort: s.hostPort,
          publicAddr,
        });
      }
    }
  }

  const voters = Array.from(new Set(ballots.map((b) => b.voterName)));

  const tally = appids.map((appid) => {
    const g = gameMap.get(appid);
    const meta = metaMap.get(appid);
    const itemBallots = ballots.filter((b) => b.appid === appid);
    const upvotes = itemBallots.filter((b) => b.vote === 1).length;
    const meh = itemBallots.filter((b) => b.vote === 0).length;
    const vetoes = itemBallots.filter((b) => b.vote === -1).length;
    const score = upvotes * 2 - vetoes * 3;

    return {
      appid,
      name: g?.name || `Steam App ${appid}`,
      headerImage: g?.headerImage || steamHeaderUrl(appid),
      remotePlayTogether: Boolean(g?.remotePlayTogether),
      copyCount: g?.copyCount ?? 1,
      notes: meta?.notes || "",
      activeServer: serverByApp.get(appid) ?? null,
      upvotes,
      meh,
      vetoes,
      score,
      ballots: itemBallots.map((b) => ({
        voterName: b.voterName,
        vote: b.vote,
      })),
    };
  });

  tally.sort((a, b) => b.score - a.score || b.upvotes - a.upvotes);

  return NextResponse.json({
    session: {
      code: session.code,
      title: session.title,
      createdAt: session.createdAt,
      expiresAt: session.expiresAt,
      voters,
    },
    tally,
    winner: tally[0] && tally[0].upvotes > 0 ? tally[0] : null,
  });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = VotePostSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid vote request" },
        { status: 400 }
      );
    }

    const clientIp = getTrustedClientIp(req);
    if (parsed.data.action === "create") {
      const rl = checkRateLimit("vote-create", clientIp, {
        limit: 10,
        windowMs: 60_000,
      });
      if (!rl.ok) {
        return NextResponse.json(
          { error: `Rate limit exceeded. Try again in ${rl.retryAfterSec}s.` },
          { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
        );
      }

      pruneExpiredVotes();
      const code = generateVoteCode();
      const now = Date.now();
      db.insert(voteSessions)
        .values({
          code,
          title: parsed.data.title,
          appidsJson: JSON.stringify(parsed.data.appids),
          createdAt: now,
          expiresAt: now + APP_CONFIG.VOTE_ROOM_TTL_MS,
        })
        .run();

      return NextResponse.json({ ok: true, code });
    }

    const rl = checkRateLimit("vote-cast", clientIp, {
      limit: 60,
      windowMs: 60_000,
    });
    if (!rl.ok) {
      return NextResponse.json(
        { error: `Rate limit exceeded. Try again in ${rl.retryAfterSec}s.` },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
      );
    }

    const code = parsed.data.code.trim().toUpperCase();
    const session = db
      .select()
      .from(voteSessions)
      .where(eq(voteSessions.code, code))
      .get();

    if (!session) {
      return NextResponse.json({ error: "Vote room not found" }, { status: 404 });
    }

    db.insert(voteBallots)
      .values({
        code,
        voterName: parsed.data.voterName,
        appid: parsed.data.appid,
        vote: parsed.data.vote,
      })
      .onConflictDoUpdate({
        target: [voteBallots.code, voteBallots.voterName, voteBallots.appid],
        set: { vote: parsed.data.vote },
      })
      .run();

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Vote action failed" },
      { status: 500 }
    );
  }
}
