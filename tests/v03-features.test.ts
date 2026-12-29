import { afterAll, describe, expect, test } from "bun:test";
import { rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const prevDb = process.env.DATABASE_PATH;
const prevAdminPin = process.env.SQUAD_DECK_ADMIN_PIN;
const prevFriendPin = process.env.SQUAD_DECK_FRIEND_PIN;
const testDbPath = join(tmpdir(), `squad-deck-v03-test-${Date.now()}.db`);

process.env.DATABASE_PATH = testDbPath;
process.env.SQUAD_DECK_ADMIN_PIN = "999111";
process.env.SQUAD_DECK_FRIEND_PIN = "445566";

const g = globalThis as {
  __squadDeckSqlite?: { close: () => void };
  __squadDeckDrizzle?: unknown;
};
g.__squadDeckSqlite?.close();
g.__squadDeckSqlite = undefined;
g.__squadDeckDrizzle = undefined;

const { APP_CONFIG } = await import("../src/lib/config");
const { POST: unlockAdmin } = await import("../src/app/api/auth/admin/route");
const { POST: unlockFriend } = await import("../src/app/api/auth/friend/route");
const { GET: getServers, POST: createServer } = await import(
  "../src/app/api/servers/route"
);
const { GET: getStatus } = await import("../src/app/api/status/route");
const { POST: wakeServer } = await import(
  "../src/app/api/status/[id]/wake/route"
);
const { GET: listTemplates, POST: createTemplate } = await import(
  "../src/app/api/servers/templates/route"
);
const { DELETE: deleteTemplate } = await import(
  "../src/app/api/servers/templates/[id]/route"
);
const { POST: restoreBackup } = await import(
  "../src/app/api/servers/[id]/backup/restore/route"
);

afterAll(() => {
  g.__squadDeckSqlite?.close();
  g.__squadDeckSqlite = undefined;
  g.__squadDeckDrizzle = undefined;
  if (prevDb === undefined) delete process.env.DATABASE_PATH;
  else process.env.DATABASE_PATH = prevDb;
  if (prevAdminPin === undefined) delete process.env.SQUAD_DECK_ADMIN_PIN;
  else process.env.SQUAD_DECK_ADMIN_PIN = prevAdminPin;
  if (prevFriendPin === undefined) delete process.env.SQUAD_DECK_FRIEND_PIN;
  else process.env.SQUAD_DECK_FRIEND_PIN = prevFriendPin;
  for (const suffix of ["", "-shm", "-wal"]) {
    rmSync(`${testDbPath}${suffix}`, { force: true });
  }
});

describe("v0.3.0 Friend Wake, Custom Templates, Join Pack & Restore", () => {
  let adminCookie = "";
  let friendCookie = "";
  let customTplId = "";
  let serverId = "";

  test("version 0.9.0 defaults idle timeout to 15m and poll to 5m", () => {
    expect(APP_CONFIG.APP_VERSION).toBe("0.9.0");
    expect(APP_CONFIG.DEFAULT_IDLE_TIMEOUT_MINUTES).toBe(15);
    expect(APP_CONFIG.AUTO_SLEEP_POLL_INTERVAL_MS).toBe(5 * 60 * 1000);
  });

  test("separates Friend Wake PIN from Admin PIN strictly", async () => {
    const adminRes = await unlockAdmin(
      new Request("http://localhost:3000/api/auth/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-real-ip": "10.0.1.1" },
        body: JSON.stringify({ pin: "999111" }),
      })
    );
    expect(adminRes.status).toBe(200);
    adminCookie = (adminRes.headers.get("set-cookie") || "").split(";")[0];

    const friendRes = await unlockFriend(
      new Request("http://localhost:3000/api/auth/friend", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-real-ip": "10.0.1.2" },
        body: JSON.stringify({ pin: "445566" }),
      })
    );
    expect(friendRes.status).toBe(200);
    friendCookie = (friendRes.headers.get("set-cookie") || "").split(";")[0];

    // Friend session MUST NOT access admin /api/servers
    const denied = await getServers(
      new Request("http://localhost:3000/api/servers", {
        headers: { cookie: friendCookie },
      })
    );
    expect(denied.status).toBe(401);
  });

  test("creates custom Docker template, provisions server with joinPackUrl, friend can wake", async () => {
    const tplRes = await createTemplate(
      new Request("http://localhost:3000/api/servers/templates", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: adminCookie },
        body: JSON.stringify({
          name: "7 Days to Die",
          appid: 251570,
          image: "vinanrra/7dtd-server:latest",
          defaultPort: 26900,
          protocol: "udp",
          recommendedRamMb: 4096,
          defaultCpu: 2,
          versionPresets: ["latest", "alpha21"],
          supportsMods: true,
        }),
      })
    );
    expect(tplRes.status).toBe(201);
    const tplData = (await tplRes.json()) as { template: { id: string; isCustom: boolean } };
    customTplId = tplData.template.id;
    expect(tplData.template.isCustom).toBe(true);

    const listRes = await (await listTemplates()).json();
    expect(listRes.templates.length).toBe(1);

    const srvRes = await createServer(
      new Request("http://localhost:3000/api/servers", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: adminCookie },
        body: JSON.stringify({
          catalogId: customTplId,
          name: "7DTD Squad",
          ramLimitMb: 4096,
          cpuLimit: 2,
          password: "hidden-password",
          joinPackUrl: "https://steamcommunity.com/sharedfiles/filedetails/?id=123",
        }),
      })
    );
    expect(srvRes.status).toBe(201);
    const created = (await srvRes.json()) as { id: string };
    serverId = created.id;

    // Public /api/status hides password & exposes joinPackUrl
    const statusJson = (await (await getStatus(new Request("http://localhost:3000/api/status"))).json()) as {
      servers: Array<{ id: string; joinPackUrl: string; hasPassword: boolean; password?: string; idleTimeoutMinutes: number }>;
    };
    const item = statusJson.servers.find((s) => s.id === serverId)!;
    expect(item.joinPackUrl).toContain("steamcommunity.com");
    expect(item.hasPassword).toBe(true);
    expect(item.password).toBe(undefined);
    expect(item.idleTimeoutMinutes).toBe(15);

    // Unauthenticated wake blocked -> 401
    const unauthWake = await wakeServer(
      new Request(`http://localhost:3000/api/status/${serverId}/wake`, { method: "POST" }),
      { params: Promise.resolve({ id: serverId }) }
    );
    expect(unauthWake.status).toBe(401);

    // Friend PIN session can wake -> 200
    const okWake = await wakeServer(
      new Request(`http://localhost:3000/api/status/${serverId}/wake`, {
        method: "POST",
        headers: { cookie: friendCookie },
      }),
      { params: Promise.resolve({ id: serverId }) }
    );
    expect(okWake.status).toBe(200);
  });

  test("validates backup restore filename and deletes custom template", async () => {
    const badRestore = await restoreBackup(
      new Request(`http://localhost:3000/api/servers/${serverId}/backup/restore`, {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: adminCookie },
        body: JSON.stringify({ filename: "../evil.tar.gz" }),
      }),
      { params: Promise.resolve({ id: serverId }) }
    );
    expect(badRestore.status).toBe(400);

    const okRestore = await restoreBackup(
      new Request(`http://localhost:3000/api/servers/${serverId}/backup/restore`, {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: adminCookie },
        body: JSON.stringify({ filename: `${serverId}-2026-12-29T08-00-00-000Z.tar.gz` }),
      }),
      { params: Promise.resolve({ id: serverId }) }
    );
    expect(okRestore.status).toBe(200);

    const delTpl = await deleteTemplate(
      new Request(`http://localhost:3000/api/servers/templates/${customTplId}`, {
        method: "DELETE",
        headers: { cookie: adminCookie },
      }),
      { params: Promise.resolve({ id: customTplId }) }
    );
    expect(delTpl.status).toBe(200);
  });
});
