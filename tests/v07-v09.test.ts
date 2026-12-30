import { afterAll, describe, expect, test } from "bun:test";
import { rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import nextConfig from "../next.config";
import {
  extractWorkshopIdsFromHtml,
  isAllowedWorkshopUrl,
} from "../src/lib/servers/workshop";

const prevDb = process.env.DATABASE_PATH;
const prevPin = process.env.SQUAD_DECK_ADMIN_PIN;
const testDbPath = join(tmpdir(), `squad-deck-v09-test-${Date.now()}.db`);

process.env.DATABASE_PATH = testDbPath;
process.env.SQUAD_DECK_ADMIN_PIN = "778899";

const g = globalThis as {
  __squadDeckSqlite?: { close: () => void };
  __squadDeckDrizzle?: unknown;
};
g.__squadDeckSqlite?.close();
g.__squadDeckSqlite = undefined;
g.__squadDeckDrizzle = undefined;

const { db, getSqlite } = await import("../src/db");
const { accounts, families, familyMembers, nightHistory, users } = await import(
  "../src/db/schema"
);
const { createUserSession, USER_COOKIE_NAME } = await import("../src/lib/auth");
const { invalidateLibraryCache } = await import("../src/lib/cache");
const { POST: unlockAdmin } = await import("../src/app/api/auth/admin/route");
const { GET: getSettings, PATCH: patchSettings } = await import(
  "../src/app/api/app-settings/route"
);
const { GET: getPresets, POST: createPreset, DELETE: deletePreset } = await import(
  "../src/app/api/servers/mods/presets/route"
);
const { POST: createServer } = await import("../src/app/api/servers/route");
const { GET: exportServer } = await import(
  "../src/app/api/servers/[id]/export/route"
);
const { POST: importServer } = await import(
  "../src/app/api/servers/import/route"
);
const { GET: getActivity } = await import(
  "../src/app/api/servers/activity/route"
);
const { GET: getHistory } = await import("../src/app/api/history/route");
const { GET: getGames } = await import("../src/app/api/games/route");

afterAll(() => {
  g.__squadDeckSqlite?.close();
  g.__squadDeckSqlite = undefined;
  g.__squadDeckDrizzle = undefined;
  if (prevDb === undefined) delete process.env.DATABASE_PATH;
  else process.env.DATABASE_PATH = prevDb;
  if (prevPin === undefined) delete process.env.SQUAD_DECK_ADMIN_PIN;
  else process.env.SQUAD_DECK_ADMIN_PIN = prevPin;
  for (const suffix of ["", "-shm", "-wal"]) {
    rmSync(`${testDbPath}${suffix}`, { force: true });
  }
});

describe("v0.7.0 → v0.9.0 Settings, Workshop, Export/Import, Migrations & Scale", () => {
  let cookie = "";

  test("applies schema_migrations and exports CSP security header", async () => {
    const migrations = getSqlite()
      .query("SELECT version FROM schema_migrations ORDER BY version")
      .all() as Array<{ version: string }>;
    const names = migrations.map((m) => m.version);
    expect(names).toContain("001_initial_schema");
    expect(names).toContain("002_hosted_server_ports");
    expect(names).toContain("003_v09_settings_and_presets");

    const headers = await nextConfig.headers?.();
    const keys = (headers?.[0]?.headers ?? []).map((h) => h.key);
    expect(keys).toContain("Content-Security-Policy");
  });

  test("validates Workshop URL allowlist and extracts unique Workshop IDs", () => {
    expect(isAllowedWorkshopUrl("http://127.0.0.1:8080/admin").ok).toBe(false);
    expect(isAllowedWorkshopUrl("https://evil.example.com/sharedfiles/filedetails/?id=123456").ok).toBe(false);
    const valid = isAllowedWorkshopUrl("https://steamcommunity.com/sharedfiles/filedetails/?id=111222333");
    expect(valid.ok).toBe(true);

    const html = `
      <a href="https://steamcommunity.com/sharedfiles/filedetails/?id=111222333">self</a>
      <a href="https://steamcommunity.com/sharedfiles/filedetails/?id=222333444">modA</a>
      <a href="https://steamcommunity.com/sharedfiles/filedetails/?id=222333444">dup</a>
      <a href="https://steamcommunity.com/sharedfiles/filedetails/?id=333444555">modB</a>
    `;
    expect(extractWorkshopIdsFromHtml(html, "111222333")).toEqual(["222333444", "333444555"]);
  });

  test("persists in-app settings, mod presets, clone/export/import, and audit CSV", async () => {
    const login = await unlockAdmin(
      new Request("http://localhost:3000/api/auth/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-real-ip": "10.0.9.1" },
        body: JSON.stringify({ pin: "778899" }),
      })
    );
    cookie = (login.headers.get("set-cookie") || "").split(";")[0];

    const unauthSettings = await getSettings(new Request("http://localhost:3000/api/app-settings"));
    expect(unauthSettings.status).toBe(401);

    const patchRes = await patchSettings(
      new Request("http://localhost:3000/api/app-settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", cookie },
        body: JSON.stringify({
          defaultPublicAddr: "203.0.113.10",
          defaultIdleTimeoutMinutes: 20,
        }),
      })
    );
    expect(patchRes.status).toBe(200);
    const saved = (await patchRes.json()) as { settings: { defaultPublicAddr: string; defaultIdleTimeoutMinutes: number } };
    expect(saved.settings.defaultPublicAddr).toBe("203.0.113.10");
    expect(saved.settings.defaultIdleTimeoutMinutes).toBe(20);

    // Mod Preset CRUD
    const prCreate = await createPreset(
      new Request("http://localhost:3000/api/servers/mods/presets", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie },
        body: JSON.stringify({
          catalogId: "minecraft",
          name: "Perf Pack",
          mods: ["lithium", "ferrite-core"],
        }),
      })
    );
    expect(prCreate.status).toBe(201);
    const prJson = (await prCreate.json()) as { preset: { id: string } };
    const prList = (await (
      await getPresets(
        new Request("http://localhost:3000/api/servers/mods/presets?catalogId=minecraft", {
          headers: { cookie },
        })
      )
    ).json()) as { presets: Array<{ id: string }> };
    expect(prList.presets.some((p) => p.id === prJson.preset.id)).toBe(true);
    expect(
      (
        await deletePreset(
          new Request(`http://localhost:3000/api/servers/mods/presets?id=${prJson.preset.id}`, {
            method: "DELETE",
            headers: { cookie },
          })
        )
      ).status
    ).toBe(200);

    // Create server (uses saved runtime settings defaultPublicAddr), Export JSON (strips password), Import JSON (allocates next port)
    const srvRes = await createServer(
      new Request("http://localhost:3000/api/servers", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie },
        body: JSON.stringify({
          catalogId: "minecraft",
          name: "Origin MC",
          ramLimitMb: 4096,
          cpuLimit: 2,
          password: "top-secret-password",
        }),
      })
    );
    expect(srvRes.status).toBe(201);
    const created = (await srvRes.json()) as { id: string; hostPort: number };

    const expRes = await exportServer(
      new Request(`http://localhost:3000/api/servers/${created.id}/export`, {
        headers: { cookie },
      }),
      { params: Promise.resolve({ id: created.id }) }
    );
    expect(expRes.status).toBe(200);
    const expText = await expRes.text();
    expect(expText.includes("top-secret-password")).toBe(false);

    const impRes = await importServer(
      new Request("http://localhost:3000/api/servers/import", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie },
        body: expText,
      })
    );
    expect(impRes.status).toBe(201);
    const imported = (await impRes.json()) as { hostPort: number };
    expect(imported.hostPort).toBe(created.hostPort + 1);

    // Audit Log filter & CSV export
    const csvRes = await getActivity(
      new Request("http://localhost:3000/api/servers/activity?format=csv&action=provision", {
        headers: { cookie },
      })
    );
    expect(csvRes.status).toBe(200);
    const csvText = await csvRes.text();
    expect(csvText).toContain("id,createdAt,serverId,action,actor,detail");
    expect(csvText).toContain("provision");
  });

  test("filters /api/history by appid and handles 1,000-game library quickly", async () => {
    const now = Date.now();
    const famId = "fam-v09";
    const userId = "user-v09";
    const steamId = "76561198000000901";
    db.insert(accounts)
      .values({
        steamId,
        displayName: "V09 Host",
        isPrimary: 1,
        familyGroupId: famId,
        isVerified: 1,
      })
      .run();
    db.insert(families)
      .values({
        id: famId,
        name: "V09 Bench Squad",
        inviteCode: "V09BENCH",
        ownerUserId: userId,
        createdAt: now,
        updatedAt: now,
      })
      .run();
    db.insert(users)
      .values({
        id: userId,
        username: "v09-host",
        displayName: "V09 Host",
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
    const ownerJson = JSON.stringify([steamId]);

    getSqlite().exec("BEGIN TRANSACTION;");
    for (let i = 1; i <= 1000; i++) {
      getSqlite()
        .query(
          "INSERT INTO games (appid, name, source, owner_steamids_json, copy_count, remote_play_together, online_coop, local_coop, playtime_minutes) VALUES (?, ?, 'own', ?, 1, ?, 1, 0, ?)"
        )
        .run(500000 + i, `Benchmark Game ${i}`, ownerJson, i % 3 === 0 ? 1 : 0, i * 2);
    }
    getSqlite().exec("COMMIT;");
    invalidateLibraryCache();

    db.insert(nightHistory)
      .values({ appid: 500001, playedAt: now, playersJson: '["Alex"]', note: "Great night" })
      .run();
    db.insert(nightHistory)
      .values({ appid: 500002, playedAt: now, playersJson: '["Pim"]', note: "Other game" })
      .run();

    const hRes = (await (
      await getHistory(new Request("http://localhost:3000/api/history?appid=500001"))
    ).json()) as { history: Array<{ appid: number }> };
    expect(hRes.history).toHaveLength(1);
    expect(hRes.history[0].appid).toBe(500001);

    const start = performance.now();
    const gRes = (await (
      await getGames(
        new Request("http://localhost:3000/api/games?mode=remote_play&limit=48&offset=0", {
          headers: { cookie: userCookie },
        })
      )
    ).json()) as { stats: { totalLibrary: number }; games: unknown[] };
    const elapsedMs = performance.now() - start;
    expect(gRes.stats.totalLibrary).toBe(1000);
    expect(gRes.games).toHaveLength(48);
    expect(elapsedMs).toBeLessThanOrEqual(500);
  });
});
