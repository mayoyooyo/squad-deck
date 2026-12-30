import { afterAll, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  assertAllowedHttpsUrl,
  checkRateLimit,
  createBoundedCache,
  singleflight,
} from "../src/lib/security";

const prevDb = process.env.DATABASE_PATH;
const prevAdminPin = process.env.SQUAD_DECK_ADMIN_PIN;
const prevSecret = process.env.SQUAD_DECK_SESSION_SECRET;
const testDbPath = join(tmpdir(), `squad-deck-secperf-test-${Date.now()}.db`);

process.env.DATABASE_PATH = testDbPath;
process.env.SQUAD_DECK_ADMIN_PIN = "654321";
process.env.SQUAD_DECK_SESSION_SECRET = "test-secret-key-at-least-32-chars-long";

const g = globalThis as {
  __squadDeckSqlite?: { close: () => void };
  __squadDeckDrizzle?: unknown;
};
g.__squadDeckSqlite?.close();
g.__squadDeckSqlite = undefined;
g.__squadDeckDrizzle = undefined;

const { db } = await import("../src/db");
const { accounts, families, familyMembers, freeGames, games, users } = await import(
  "../src/db/schema"
);
const {
  ADMIN_COOKIE_NAME,
  GUEST_COOKIE_NAME,
  USER_COOKIE_NAME,
  createUserSession,
  signAdminSessionToken,
  signGuestSessionToken,
} = await import("../src/lib/auth");
const { updateRuntimeSettings } = await import("../src/lib/settings");
const { getAgentHealth } = await import("../src/lib/servers/agent-client");
const { POST: postModio } = await import("../src/app/api/servers/mods/modio/route");
const { GET: getGameId } = await import("../src/app/api/servers/[id]/game-id/route");
const { PATCH: patchGame } = await import("../src/app/api/games/[appid]/route");
const { GET: getPlaytime } = await import(
  "../src/app/api/games/[appid]/playtime/route"
);
const { POST: postHistory } = await import("../src/app/api/history/route");
const { POST: postWishlist } = await import("../src/app/api/wishlist/route");
const { POST: postFreeClaim } = await import("../src/app/api/free-games/claim/route");
const { POST: postSteamSync } = await import("../src/app/api/steam/sync/route");
const { POST: postEnrich } = await import("../src/app/api/enrich/route");

afterAll(() => {
  g.__squadDeckSqlite?.close();
  g.__squadDeckSqlite = undefined;
  g.__squadDeckDrizzle = undefined;
  if (prevDb === undefined) delete process.env.DATABASE_PATH;
  else process.env.DATABASE_PATH = prevDb;
  if (prevAdminPin === undefined) delete process.env.SQUAD_DECK_ADMIN_PIN;
  else process.env.SQUAD_DECK_ADMIN_PIN = prevAdminPin;
  if (prevSecret === undefined) delete process.env.SQUAD_DECK_SESSION_SECRET;
  else process.env.SQUAD_DECK_SESSION_SECRET = prevSecret;
  for (const suffix of ["", "-shm", "-wal"]) {
    rmSync(`${testDbPath}${suffix}`, { force: true });
  }
});

let guestCookie = "";
let memberCookie = "";
let hostCookie = "";
let adminPinCookie = "";

// Seed test fixtures synchronously before describe blocks run (repo bun:test shim omits beforeAll)
{
  const now = Date.now();
  const famId = "fam-sec";
  const hostId = "user-sec-host";
  const memberId = "user-sec-member";
  const hostSteamId = "76561198000009001";
  const memberSteamId = "76561198000009002";

  db.insert(accounts)
    .values([
      {
        steamId: hostSteamId,
        displayName: "Sec Host",
        isPrimary: 1,
        familyGroupId: famId,
        isVerified: 1,
      },
      {
        steamId: memberSteamId,
        displayName: "Sec Member",
        isPrimary: 0,
        familyGroupId: famId,
        isVerified: 1,
      },
    ])
    .run();

  db.insert(families)
    .values({
      id: famId,
      name: "Security Squad",
      inviteCode: "SECTEST1",
      ownerUserId: hostId,
      createdAt: now,
      updatedAt: now,
    })
    .run();

  db.insert(users)
    .values([
      {
        id: hostId,
        username: "sec-host",
        displayName: "Sec Host",
        passwordHash: "unused",
        role: "host",
        familyGroupId: famId,
        steamId: hostSteamId,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: memberId,
        username: "sec-member",
        displayName: "Sec Member",
        passwordHash: "unused",
        role: "member",
        familyGroupId: famId,
        steamId: memberSteamId,
        createdAt: now,
        updatedAt: now,
      },
    ])
    .run();

  db.insert(familyMembers)
    .values([
      { familyId: famId, userId: hostId, role: "head", joinedAt: now },
      { familyId: famId, userId: memberId, role: "member", joinedAt: now },
    ])
    .run();

  db.insert(games)
    .values({
      appid: 892970,
      name: "Valheim",
      source: "own",
      ownerSteamidsJson: JSON.stringify([hostSteamId]),
      copyCount: 1,
      playable: 1,
    })
    .run();

  db.insert(freeGames)
    .values({
      id: "epic:sec-1",
      title: "Sec Freebie",
      store: "epic",
      url: "https://store.epicgames.com",
      fetchedAt: now,
    })
    .run();

  const hostSession = createUserSession(hostId, now);
  const memberSession = createUserSession(memberId, now);
  guestCookie = `${GUEST_COOKIE_NAME}=${signGuestSessionToken(memberSteamId, famId, now)}`;
  memberCookie = `${USER_COOKIE_NAME}=${memberSession.token}`;
  hostCookie = `${USER_COOKIE_NAME}=${hostSession.token}`;
  adminPinCookie = `${ADMIN_COOKIE_NAME}=${signAdminSessionToken(now)}`;
}

describe("Security Helpers (SSRF, Bounded Cache, Rate Limit, Singleflight)", () => {
  test("assertAllowedHttpsUrl strictly enforces HTTPS allowlist", () => {
    expect(
      assertAllowedHttpsUrl("https://api.mod.io/v1/games", ["api.mod.io"]).hostname
    ).toBe("api.mod.io");

    const rejected = [
      "http://api.mod.io/v1/games",
      "https://127.0.0.1/v1/games",
      "https://[::1]/v1/games",
      "https://api.mod.io@evil.example.com/v1/games",
      "https://user:pass@api.mod.io/v1/games",
      "https://api.mod.io:8443/v1/games",
      "https://evil.example.com/v1/games",
      "https://sub.api.mod.io/v1/games",
    ];
    for (const url of rejected) {
      let threw = false;
      try {
        assertAllowedHttpsUrl(url, ["api.mod.io"]);
      } catch {
        threw = true;
      }
      expect(threw).toBe(true);
    }
  });

  test("createBoundedCache evicts LRU entries and expires TTL entries", async () => {
    const cache = createBoundedCache<string, number>({ maxEntries: 2, ttlMs: 40 });
    cache.set("a", 1);
    cache.set("b", 2);
    expect(cache.get("a")).toBe(1); // touch "a", so "b" is now LRU
    cache.set("c", 3);
    expect(cache.size()).toBe(2);
    expect(cache.get("b")).toBe(undefined);
    expect(cache.get("a")).toBe(1);
    expect(cache.get("c")).toBe(3);

    await new Promise((r) => setTimeout(r, 55));
    expect(cache.get("a")).toBe(undefined);
    expect(cache.get("c")).toBe(undefined);
  });

  test("checkRateLimit allows up to limit and blocks afterwards until window resets", () => {
    const key = `sec-rl-${Date.now()}`;
    const base = 1_000_000;
    expect(checkRateLimit("test", key, { limit: 2, windowMs: 10_000 }, base).ok).toBe(true);
    expect(checkRateLimit("test", key, { limit: 2, windowMs: 10_000 }, base + 100).ok).toBe(true);
    const blocked = checkRateLimit("test", key, { limit: 2, windowMs: 10_000 }, base + 200);
    expect(blocked.ok).toBe(false);
    expect(blocked.retryAfterSec).toBeGreaterThan(0);
    expect(checkRateLimit("test", key, { limit: 2, windowMs: 10_000 }, base + 11_000).ok).toBe(true);
  });

  test("singleflight runs upstream only once for 10 concurrent calls", async () => {
    let calls = 0;
    const results = await Promise.all(
      Array.from({ length: 10 }, () =>
        singleflight(`sf-test-${Date.now()}`, async () => {
          calls++;
          await new Promise((r) => setTimeout(r, 20));
          return "shared-result";
        })
      )
    );
    expect(calls).toBe(1);
    expect(results.every((r) => r === "shared-result")).toBe(true);
  });
});

describe("API Route Lockdowns, Auth Matrix, CSRF & Resilience", () => {
  test("POST /api/servers/mods/modio rejects unauth (401) and SSRF apiUrl (400)", async () => {
    const unauth = await postModio(
      new Request("http://localhost:3000/api/servers/mods/modio", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-real-ip": "10.9.0.1" },
        body: JSON.stringify({ apiKey: "1234567890" }),
      })
    );
    expect(unauth.status).toBe(401);

    for (const badUrl of [
      "http://127.0.0.1:3081",
      "http://game-dock:3081",
      "https://evil.example.com",
    ]) {
      const res = await postModio(
        new Request("http://localhost:3000/api/servers/mods/modio", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            cookie: adminPinCookie,
            "x-real-ip": "10.9.0.2",
          },
          body: JSON.stringify({ apiKey: "1234567890", apiUrl: badUrl }),
        })
      );
      expect(res.status).toBe(400);
    }
  });

  test("auth matrix enforces anon / guest / member / host / admin-pin cleanly", async () => {
    const roles: Array<{ name: string; cookie?: string }> = [
      { name: "anon" },
      { name: "guest", cookie: guestCookie },
      { name: "member", cookie: memberCookie },
      { name: "host", cookie: hostCookie },
      { name: "adminPin", cookie: adminPinCookie },
    ];
    const reqInit = (method: string, cookie?: string, body?: unknown): RequestInit => ({
      method,
      headers: {
        "Content-Type": "application/json",
        "x-real-ip": "10.9.1.1",
        ...(cookie ? { cookie } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });

    for (const r of roles) {
      const expectedMemberStatus =
        r.name === "anon" || r.name === "adminPin"
          ? 401
          : r.name === "guest"
            ? 403
            : 200;

      const gameRes = await patchGame(
        new Request("http://localhost:3000/api/games/892970", reqInit("PATCH", r.cookie, { notes: "ok" })),
        { params: Promise.resolve({ appid: "892970" }) }
      );
      expect(gameRes.status).toBe(expectedMemberStatus);

      const histRes = await postHistory(
        new Request(
          "http://localhost:3000/api/history",
          reqInit("POST", r.cookie, { appid: 892970, players: ["A"] })
        )
      );
      expect(histRes.status).toBe(expectedMemberStatus === 200 ? 200 : expectedMemberStatus);

      const wishRes = await postWishlist(
        new Request(
          "http://localhost:3000/api/wishlist",
          reqInit("POST", r.cookie, { appid: 892970, reason: "new_game" })
        )
      );
      expect(wishRes.status).toBe(expectedMemberStatus === 200 ? 200 : expectedMemberStatus);

      const claimRes = await postFreeClaim(
        new Request(
          "http://localhost:3000/api/free-games/claim",
          reqInit("POST", r.cookie, { freeGameId: "epic:sec-1" })
        )
      );
      expect(claimRes.status).toBe(expectedMemberStatus);

      const expectedHostStatus =
        r.name === "anon" || r.name === "guest"
          ? 401
          : r.name === "member"
            ? 403
            : 400; // invalid mode passes auth without hitting network

      const syncRes = await postSteamSync(
        new Request(
          "http://localhost:3000/api/steam/sync",
          reqInit("POST", r.cookie, { mode: "invalid" })
        )
      );
      expect(syncRes.status).toBe(expectedHostStatus);

      const enrichRes = await postEnrich(
        new Request("http://localhost:3000/api/enrich", reqInit("POST", r.cookie, { batchSize: 1 }))
      );
      expect(enrichRes.status).toBe(r.name === "host" || r.name === "adminPin" ? 200 : expectedHostStatus);

      const playtimeRes = await getPlaytime(
        new Request("http://localhost:3000/api/games/0/playtime", reqInit("GET", r.cookie)),
        { params: Promise.resolve({ appid: "0" }) }
      );
      // Anon and admin-pin-only lack Steam/Guest session -> 401; guest/member/host pass auth -> 400 (invalid appid 0)
      expect(playtimeRes.status).toBe(
        r.name === "anon" || r.name === "adminPin" ? 401 : 400
      );
    }
  });

  test("CSRF assertSameOrigin blocks cross-origin mutations on cookie auth", async () => {
    const res = await postHistory(
      new Request("http://localhost:3000/api/history", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          host: "localhost:3000",
          origin: "https://evil.example",
          cookie: memberCookie,
        },
        body: JSON.stringify({ appid: 892970, players: ["A"] }),
      })
    );
    expect(res.status).toBe(403);
  });

  test("GET /api/servers/[id]/game-id returns 404 for unknown server ID", async () => {
    const res = await getGameId(
      new Request("http://localhost:3000/api/servers/does-not-exist/game-id", {
        headers: { "x-real-ip": "10.9.2.1" },
      }),
      { params: Promise.resolve({ id: "does-not-exist" }) }
    );
    expect(res.status).toBe(404);
  });

  test("getAgentHealth() respects getRuntimeSettings() overrides", async () => {
    updateRuntimeSettings({ hostRamMb: 12288, hostRamReserveMb: 2048 });
    const health = await getAgentHealth();
    expect(health.hostRamMb).toBe(12288);
    expect(health.hostRamReserveMb).toBe(2048);
  });

  test("game-dock rejects >1 MB JSON body (413), backup traversal (400), and CRLF injection (400)", async () => {
    const dir = mkdtempSync(join(tmpdir(), "gd-sec-"));
    const port = 4500 + Math.floor(Math.random() * 400);
    const token = "sec-integration-token";
    const proc = (globalThis as { Bun?: { spawn: Function } }).Bun!.spawn(
      ["bun", "services/game-dock/server.ts"],
      {
        env: {
          ...process.env,
          PORT: String(port),
          GAME_DOCK_AGENT_TOKEN: token,
          GAME_DOCK_DATA_ROOT: dir,
          GAME_DOCK_HOST_DATA_ROOT: "/host/srv/squad-deck",
          GAME_DOCK_PROBE_HOST: "host.docker.internal",
        },
        stdout: "ignore",
        stderr: "ignore",
      }
    );

    const base = `http://127.0.0.1:${port}`;
    const authHeaders = { Authorization: `Bearer ${token}` };

    try {
      let ready = false;
      for (let i = 0; i < 30; i++) {
        try {
          const r = await fetch(`${base}/health`);
          if (r.ok) {
            ready = true;
            break;
          }
        } catch {
          // retry
        }
        await new Promise((r) => setTimeout(r, 100));
      }
      expect(ready).toBe(true);

      // >1 MB JSON body -> 413
      const hugeBody = JSON.stringify({ pad: "x".repeat(1_100_000) });
      const bigRes = await fetch(`${base}/api/servers`, {
        method: "POST",
        headers: { ...authHeaders, "Content-Type": "application/json" },
        body: hugeBody,
      });
      expect(bigRes.status).toBe(413);

      // CRLF env/config injection -> 400
      const crlfRes = await fetch(`${base}/api/servers`, {
        method: "POST",
        headers: { ...authHeaders, "Content-Type": "application/json" },
        body: JSON.stringify({
          id: "valheim-sec",
          catalogId: "valheim",
          hostPort: 2456,
          composeYaml: "services:\n  sd-valheim-sec:\n    image: test\n",
          config: { SERVER_PASS: "ok\r\nINJECT=1" },
        }),
      });
      expect(crlfRes.status).toBe(400);

      // Provision a valid server first so restore/backup routes reach traversal checks
      const validProv = await fetch(`${base}/api/servers`, {
        method: "POST",
        headers: { ...authHeaders, "Content-Type": "application/json" },
        body: JSON.stringify({
          id: "valheim-sec",
          catalogId: "valheim",
          hostPort: 2456,
          composeYaml: "services:\n  sd-valheim-sec:\n    image: test\n",
          config: { SERVER_PASS: "safe-pass" },
        }),
      });
      expect(validProv.status).toBe(201);

      // Backup path traversal (restore & download) -> 400
      const travRestore = await fetch(`${base}/api/servers/valheim-sec/restore`, {
        method: "POST",
        headers: { ...authHeaders, "Content-Type": "application/json" },
        body: JSON.stringify({ filename: "../evil.tar.gz" }),
      });
      expect(travRestore.status).toBe(400);

      const travGet = await fetch(`${base}/api/servers/valheim-sec/backups/..evil.tar.gz`, {
        headers: authHeaders,
      });
      expect(travGet.status).toBe(400);

      const travEncodedGet = await fetch(
        `${base}/api/servers/valheim-sec/backups/..%2Fevil.tar.gz`,
        { headers: authHeaders }
      );
      expect(travEncodedGet.status).toBe(404);
    } finally {
      proc.kill();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
