import { afterAll, describe, expect, test } from "bun:test";
import { readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import nextConfig from "../next.config";
import {
  checkPinRateLimit,
  getPinRateLimitMapSize,
  prunePinRateLimits,
  recordPinFailure,
} from "../src/lib/auth";
import {
  SERVER_CATALOG,
  getCatalogById,
  resolveQueryPort,
} from "../src/lib/servers/catalog";
import {
  getLibraryCacheVersion,
  invalidateLibraryCache,
} from "../src/lib/cache";

const prevDb = process.env.DATABASE_PATH;
const testDbPath = join(tmpdir(), `squad-deck-v05-test-${Date.now()}.db`);
process.env.DATABASE_PATH = testDbPath;

const g = globalThis as {
  __squadDeckSqlite?: { close: () => void };
  __squadDeckDrizzle?: unknown;
};
g.__squadDeckSqlite?.close();
g.__squadDeckSqlite = undefined;
g.__squadDeckDrizzle = undefined;

const { APP_CONFIG } = await import("../src/lib/config");
const { db } = await import("../src/db");
const { accounts, families, familyMembers, games, users, voteBallots, voteSessions } =
  await import("../src/db/schema");
const { createUserSession, USER_COOKIE_NAME } = await import("../src/lib/auth");
const { GET: getGames } = await import("../src/app/api/games/route");
const { GET: getVote } = await import("../src/app/api/vote/route");

afterAll(() => {
  g.__squadDeckSqlite?.close();
  g.__squadDeckSqlite = undefined;
  g.__squadDeckDrizzle = undefined;
  if (prevDb === undefined) delete process.env.DATABASE_PATH;
  else process.env.DATABASE_PATH = prevDb;
  for (const suffix of ["", "-shm", "-wal"]) {
    rmSync(`${testDbPath}${suffix}`, { force: true });
  }
});

describe("v0.5.0 Production Hardening & Performance", () => {
  test("exports current APP_VERSION matching package.json and Next.js security headers", async () => {
    const pkgVersion = (
      JSON.parse(
        readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../package.json"), "utf8")
      ) as { version: string }
    ).version;
    expect(APP_CONFIG.APP_VERSION).toBe(pkgVersion);
    expect(nextConfig.poweredByHeader).toBe(false);
    expect(nextConfig.compress).toBe(true);
    const headerRules = await nextConfig.headers?.();
    const keys = (headerRules?.[0]?.headers ?? []).map((h) => h.key);
    expect(keys).toContain("X-Content-Type-Options");
    expect(keys).toContain("X-Frame-Options");
    expect(keys).toContain("Referrer-Policy");
  });

  test("all 17 catalog templates define valid absolute containerDataPath and accurate query ports", () => {
    expect(SERVER_CATALOG.length).toBe(17);
    for (const entry of SERVER_CATALOG) {
      expect(entry.containerDataPath.startsWith("/")).toBe(true);
      expect(entry.containerDataPath.length).toBeGreaterThan(1);
    }

    expect(resolveQueryPort(getCatalogById("palworld")!, 8211)).toBe(27015);
    expect(resolveQueryPort(getCatalogById("palworld")!, 8212)).toBe(27016);
    expect(resolveQueryPort(getCatalogById("valheim")!, 2456)).toBe(2457);
    expect(resolveQueryPort(getCatalogById("minecraft")!, 25565)).toBe(25565);
    expect(resolveQueryPort(getCatalogById("7-days-to-die")!, 26900)).toBe(26902);
    expect(resolveQueryPort(getCatalogById("sons-of-the-forest")!, 8766)).toBe(27016);
  });

  test("prunes expired PIN rate-limit entries and stays bounded", () => {
    const baseTime = 1_000_000;
    for (let i = 0; i < 10; i++) {
      const key = `v05-expired-${i}`;
      for (let j = 0; j < 5; j++) recordPinFailure(key, baseTime);
    }
    const activeKey = "v05-active";
    for (let j = 0; j < 5; j++) recordPinFailure(activeKey, baseTime + 50_000);

    expect(getPinRateLimitMapSize()).toBeGreaterThan(10);
    prunePinRateLimits(baseTime + 70_000);
    expect(checkPinRateLimit("v05-expired-0", baseTime + 70_000).allowed).toBe(true);
    expect(checkPinRateLimit(activeKey, baseTime + 70_000).allowed).toBe(false);
    prunePinRateLimits(baseTime + 200_000);
    expect(checkPinRateLimit(activeKey, baseTime + 200_000).allowed).toBe(true);
  });

  test("invalidates /api/games snapshot cache immediately when bumped", async () => {
    const now = Date.now();
    const famId = "fam-v05";
    const userId = "user-v05";
    const steamId = "76561198000000501";
    db.insert(accounts)
      .values({
        steamId,
        displayName: "V05 Host",
        isPrimary: 1,
        familyGroupId: famId,
        isVerified: 1,
      })
      .run();
    db.insert(families)
      .values({
        id: famId,
        name: "V05 Squad",
        inviteCode: "V05TEST1",
        ownerUserId: userId,
        createdAt: now,
        updatedAt: now,
      })
      .run();
    db.insert(users)
      .values({
        id: userId,
        username: "v05-host",
        displayName: "V05 Host",
        passwordHash: "unused",
        role: "host",
        familyGroupId: famId,
        steamId,
        createdAt: now,
        updatedAt: now,
      })
      .run();
    db.insert(familyMembers)
      .values({ familyId: famId, userId, role: "head", joinedAt: now })
      .run();
    const { token } = createUserSession(userId, now);
    const userCookie = `${USER_COOKIE_NAME}=${token}`;

    db.insert(games)
      .values({
        appid: 900001,
        name: "Cache Check One",
        source: "own",
        ownerSteamidsJson: JSON.stringify([steamId]),
        copyCount: 1,
        playtimeMinutes: 10,
        remotePlayTogether: 0,
        onlineCoop: 1,
        localCoop: 0,
      })
      .run();
    invalidateLibraryCache();

    const firstRes = await getGames(
      new Request("http://localhost:3000/api/games", { headers: { cookie: userCookie } })
    );
    const firstJson = (await firstRes.json()) as { stats: { totalLibrary: number } };
    expect(firstJson.stats.totalLibrary).toBe(1);

    const beforeVer = getLibraryCacheVersion();
    db.insert(games)
      .values({
        appid: 900002,
        name: "Cache Check Two",
        source: "family",
        ownerSteamidsJson: JSON.stringify([steamId]),
        copyCount: 2,
        playtimeMinutes: 0,
        remotePlayTogether: 1,
        onlineCoop: 1,
        localCoop: 0,
      })
      .run();
    invalidateLibraryCache();
    expect(getLibraryCacheVersion()).toBe(beforeVer + 1);

    const secondRes = await getGames(
      new Request("http://localhost:3000/api/games", { headers: { cookie: userCookie } })
    );
    const secondJson = (await secondRes.json()) as { stats: { totalLibrary: number } };
    expect(secondJson.stats.totalLibrary).toBe(2);
  });

  test("prunes expired vote rooms and ballots on GET /api/vote", async () => {
    const now = Date.now();
    db.insert(voteSessions)
      .values({
        code: "OLDEXP",
        title: "Expired Room",
        appidsJson: JSON.stringify([900001, 900002]),
        createdAt: now - 100_000,
        expiresAt: now - 1_000,
      })
      .run();
    db.insert(voteBallots)
      .values({
        code: "OLDEXP",
        voterName: "Alex",
        appid: 900001,
        vote: 1,
      })
      .run();

    const res = await getVote(new Request("http://localhost:3000/api/vote?code=OLDEXP"));
    expect(res.status).toBe(404);
    expect(db.select().from(voteSessions).all().length).toBe(0);
    expect(db.select().from(voteBallots).all().length).toBe(0);
  });
});
