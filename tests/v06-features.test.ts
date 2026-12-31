import { afterAll, describe, expect, test } from "bun:test";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { assertSameOrigin } from "../src/lib/auth";
import { buildSteamConnectUrl, getCatalogById } from "../src/lib/servers/catalog";

const prevDb = process.env.DATABASE_PATH;
const prevPin = process.env.SQUAD_DECK_ADMIN_PIN;
const testDbPath = join(tmpdir(), `squad-deck-v06-test-${Date.now()}.db`);

process.env.DATABASE_PATH = testDbPath;
process.env.SQUAD_DECK_ADMIN_PIN = "112233";

const g = globalThis as {
  __squadDeckSqlite?: { close: () => void };
  __squadDeckDrizzle?: unknown;
};
g.__squadDeckSqlite?.close();
g.__squadDeckSqlite = undefined;
g.__squadDeckDrizzle = undefined;

const { APP_CONFIG } = await import("../src/lib/config");
const { GET: getHealth } = await import("../src/app/api/health/route");
const { POST: unlockAdmin } = await import("../src/app/api/auth/admin/route");
const { GET: backupDb } = await import("../src/app/api/db/backup/route");
const { GET: downloadBackup, DELETE: deleteBackup } = await import(
  "../src/app/api/servers/[id]/backup/[filename]/route"
);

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

describe("v0.6.0 Ops, Security, Steam Connect & game-dock Integration", () => {
  test("CSRF assertSameOrigin allows same-origin and rejects cross-site origins", () => {
    const noOrigin = new Request("http://localhost:3000/api/servers", { method: "POST" });
    expect(assertSameOrigin(noOrigin)).toBe(null);

    const same = new Request("http://localhost:3000/api/servers", {
      method: "POST",
      headers: { host: "localhost:3000", origin: "http://localhost:3000" },
    });
    expect(assertSameOrigin(same)).toBe(null);

    const cross = new Request("http://localhost:3000/api/servers", {
      method: "POST",
      headers: { host: "localhost:3000", origin: "https://evil.example.com" },
    });
    expect(assertSameOrigin(cross)?.status).toBe(403);
  });

  test("deep /api/health checks SQLite and reports APP_CONFIG.APP_VERSION", async () => {
    const res = await getHealth();
    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      ok: boolean;
      version: string;
      db: string;
      gameDock: string;
    };
    expect(json.ok).toBe(true);
    expect(json.version).toBe(APP_CONFIG.APP_VERSION);
    expect(json.db).toBe("ok");
  });

  test("buildSteamConnectUrl maps Source/A2S games and excludes Minecraft", () => {
    expect(buildSteamConnectUrl(getCatalogById("valheim"), "100.64.0.10", 2456)).toBe(
      "steam://connect/100.64.0.10:2457"
    );
    expect(buildSteamConnectUrl(getCatalogById("left-4-dead-2"), "192.168.1.50", 27015)).toBe(
      "steam://connect/192.168.1.50:27015"
    );
    expect(buildSteamConnectUrl(getCatalogById("minecraft"), "100.64.0.10", 25565)).toBe(null);
  });

  test("GET /api/db/backup requires Admin PIN and streams a valid SQLite snapshot", async () => {
    const denied = await backupDb(new Request("http://localhost:3000/api/db/backup"));
    expect(denied.status).toBe(401);

    const login = await unlockAdmin(
      new Request("http://localhost:3000/api/auth/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-real-ip": "10.0.6.1" },
        body: JSON.stringify({ pin: "112233" }),
      })
    );
    const cookie = (login.headers.get("set-cookie") || "").split(";")[0];

    const ok = await backupDb(
      new Request("http://localhost:3000/api/db/backup", { headers: { cookie } })
    );
    expect(ok.status).toBe(200);
    const bytes = new Uint8Array(await ok.arrayBuffer());
    const header = new TextDecoder().decode(bytes.slice(0, 15));
    expect(header).toBe("SQLite format 3");

    const badGet = await downloadBackup(
      new Request("http://localhost:3000/api/servers/mc/backup/..evil.tar.gz", {
        headers: { cookie },
      }),
      { params: Promise.resolve({ id: "mc", filename: "..evil.tar.gz" }) }
    );
    expect(badGet.status).toBe(400);

    const badDel = await deleteBackup(
      new Request("http://localhost:3000/api/servers/mc/backup/..evil.tar.gz", {
        method: "DELETE",
        headers: { cookie },
      }),
      { params: Promise.resolve({ id: "mc", filename: "..evil.tar.gz" }) }
    );
    expect(badDel.status).toBe(400);
  });

  test("game-dock v0.6.0 live HTTP contract: auth, provision rewrite, backup download/restore/delete", async () => {
    const dir = mkdtempSync(join(tmpdir(), "gd-v06-"));
    const port = 4100 + Math.floor(Math.random() * 400);
    const token = "v06-integration-token";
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

      const health = (await (await fetch(`${base}/health`)).json()) as {
        version: string;
        probeHost: string;
        hostDataRoot: string;
      };
      expect(health.version).toBe("2.1.0");
      expect(health.probeHost).toBe("host.docker.internal");
      expect(health.hostDataRoot).toBe("/host/srv/squad-deck");

      const unauth = await fetch(`${base}/api/servers`);
      expect(unauth.status).toBe(401);

      const prov = await fetch(`${base}/api/servers`, {
        method: "POST",
        headers: { ...authHeaders, "Content-Type": "application/json" },
        body: JSON.stringify({
          id: "valheim-int",
          catalogId: "valheim",
          hostPort: 2456,
          queryPort: 2457,
          queryProtocol: "a2s",
          containerDataPath: "/config",
          composeYaml:
            "services:\n  sd-valheim-int:\n    image: lloesche/valheim-server\n    volumes:\n      - ./srv-data/valheim-int:/config\n",
        }),
      });
      expect(prov.status).toBe(201);

      const composeText = readFileSync(join(dir, "servers", "valheim-int", "compose.yml"), "utf8");
      expect(composeText).toContain("/host/srv/squad-deck/servers/valheim-int/srv-data/valheim-int:/config");

      const dataDir = join(dir, "servers", "valheim-int", "srv-data", "valheim-int");
      mkdirSync(dataDir, { recursive: true });
      writeFileSync(join(dataDir, "world.db"), "save-v1", "utf8");

      const backupRes = (await (
        await fetch(`${base}/api/servers/valheim-int/backup`, {
          method: "POST",
          headers: authHeaders,
        })
      ).json()) as { ok: boolean; backup: { filename: string } };
      expect(backupRes.ok).toBe(true);
      const fname = backupRes.backup.filename;

      const dlRes = await fetch(`${base}/api/servers/valheim-int/backups/${fname}`, {
        headers: authHeaders,
      });
      expect(dlRes.status).toBe(200);
      expect((await dlRes.arrayBuffer()).byteLength).toBeGreaterThan(10);

      writeFileSync(join(dataDir, "world.db"), "save-v2", "utf8");
      const restoreRes = await fetch(`${base}/api/servers/valheim-int/restore`, {
        method: "POST",
        headers: { ...authHeaders, "Content-Type": "application/json" },
        body: JSON.stringify({ filename: fname }),
      });
      expect(restoreRes.status).toBe(200);
      expect(readFileSync(join(dataDir, "world.db"), "utf8")).toBe("save-v1");

      const delRes = await fetch(`${base}/api/servers/valheim-int/backups/${fname}`, {
        method: "DELETE",
        headers: authHeaders,
      });
      expect(delRes.status).toBe(200);

      const afterDel = await fetch(`${base}/api/servers/valheim-int/backups/${fname}`, {
        headers: authHeaders,
      });
      expect(afterDel.status).toBe(404);
    } finally {
      proc.kill();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
