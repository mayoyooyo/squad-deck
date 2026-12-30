import { afterAll, describe, expect, test } from "bun:test";
import { readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  allocateServerPorts,
  generateDockerComposeSnippet,
  generateFullStackCompose,
  getCatalogById,
  yamlQuote,
} from "../src/lib/servers/catalog";
import {
  checkPinRateLimit,
  clearPinFailures,
  recordPinFailure,
  signAdminSessionToken,
  verifyAdminPinValue,
  verifyAdminSessionToken,
} from "../src/lib/auth";

const prevDb = process.env.DATABASE_PATH;
const prevPin = process.env.SQUAD_DECK_ADMIN_PIN;
const prevHostRam = process.env.SQUAD_DECK_HOST_RAM_MB;
const testDbPath = join(tmpdir(), `squad-deck-srv-test-${Date.now()}.db`);

process.env.DATABASE_PATH = testDbPath;
process.env.SQUAD_DECK_ADMIN_PIN = "246810";

const g = globalThis as {
  __squadDeckSqlite?: { close: () => void };
  __squadDeckDrizzle?: unknown;
};
g.__squadDeckSqlite?.close();
g.__squadDeckSqlite = undefined;
g.__squadDeckDrizzle = undefined;

const { POST: unlockPin, DELETE: lockPin } = await import(
  "../src/app/api/auth/admin/route"
);
const { GET: getServers, POST: createServer } = await import(
  "../src/app/api/servers/route"
);
const { PATCH: patchServer } = await import(
  "../src/app/api/servers/[id]/route"
);
const { POST: runAction } = await import(
  "../src/app/api/servers/[id]/action/route"
);
const { GET: getLogs } = await import(
  "../src/app/api/servers/[id]/logs/route"
);
const { GET: listBackups, POST: createBackup } = await import(
  "../src/app/api/servers/[id]/backup/route"
);
const { POST: sendCommand } = await import(
  "../src/app/api/servers/[id]/command/route"
);
const { APP_CONFIG } = await import("../src/lib/config");

afterAll(() => {
  g.__squadDeckSqlite?.close();
  g.__squadDeckSqlite = undefined;
  g.__squadDeckDrizzle = undefined;
  if (prevDb === undefined) delete process.env.DATABASE_PATH;
  else process.env.DATABASE_PATH = prevDb;
  if (prevPin === undefined) delete process.env.SQUAD_DECK_ADMIN_PIN;
  else process.env.SQUAD_DECK_ADMIN_PIN = prevPin;
  if (prevHostRam === undefined) delete process.env.SQUAD_DECK_HOST_RAM_MB;
  else process.env.SQUAD_DECK_HOST_RAM_MB = prevHostRam;
  for (const suffix of ["", "-shm", "-wal"]) {
    rmSync(`${testDbPath}${suffix}`, { force: true });
  }
});

describe("Multi-port Allocation & YAML Safety", () => {
  test("shifts extra ports & companion port for a second Minecraft and Valheim server", () => {
    const mc = getCatalogById("minecraft")!;
    const firstMc = allocateServerPorts(mc, []);
    expect(firstMc.hostPort).toBe(25565);
    expect(firstMc.companionPort).toBe(8100);

    const secondMc = allocateServerPorts(mc, [firstMc]);
    expect(secondMc.hostPort).toBe(25566);
    expect(secondMc.companionPort).toBe(8101);

    const conflictMc = allocateServerPorts(mc, [firstMc], 25565);
    expect(conflictMc.conflict).not.toBe(undefined);

    const valheim = getCatalogById("valheim")!;
    const firstVal = allocateServerPorts(valheim, []);
    expect(firstVal.hostPort).toBe(2456);
    expect(firstVal.extraPorts[0].hostPort).toBe(2457);

    const secondVal = allocateServerPorts(valheim, [firstVal]);
    expect(secondVal.hostPort).toBe(2458);
    expect(secondVal.extraPorts[0].hostPort).toBe(2459);
  });

  test("escapes special YAML characters in passwords, names, and seeds", () => {
    expect(yamlQuote('pa:ss #1 "quoted"\nINJECT: true')).toBe(
      '"pa:ss #1 \\"quoted\\" INJECT: true"'
    );

    const valheim = getCatalogById("valheim")!;
    const yaml = generateDockerComposeSnippet(
      {
        id: "valheim-squad",
        catalogId: "valheim",
        name: "Valheim: #Squad",
        containerName: "sd-valheim-squad",
        image: valheim.image,
        flavor: "public",
        version: "latest",
        ramLimitMb: 4096,
        cpuLimit: 2,
        hostPort: 2456,
        protocol: "udp",
        idleTimeoutMinutes: 15,
        maxPlayers: 8,
        mods: ["bepinex-pack"],
        config: { password: 'abc: #1 "xyz"\nfoo: bar' },
      },
      valheim
    );

    expect(yaml).toContain('SERVER_PASS: "abc: #1 \\"xyz\\" foo: bar"');
    expect(yaml).toContain("2457:2457/udp");
    expect(yaml).toContain("stop_grace_period: 60s");

    const stack = generateFullStackCompose([
      {
        server: {
          id: "valheim-squad",
          catalogId: "valheim",
          name: "Valheim Squad",
          containerName: "sd-valheim-squad",
          image: valheim.image,
          flavor: "public",
          version: "latest",
          ramLimitMb: 4096,
          cpuLimit: 2,
          hostPort: 2456,
          protocol: "udp",
          idleTimeoutMinutes: 15,
          maxPlayers: 8,
          mods: [],
          config: {},
        },
        catalog: valheim,
      },
    ]);
    expect(stack).toContain("Full Dedicated Server Stack");
    expect(stack).toContain("sd-valheim-squad:");
  });
});

describe("Admin PIN Auth & Brute-force Rate Limit", () => {
  test("verifies PIN and HMAC session tokens cleanly", () => {
    expect(verifyAdminPinValue("246810")).toBe(true);
    expect(verifyAdminPinValue("000000")).toBe(false);

    const token = signAdminSessionToken(1000);
    expect(verifyAdminSessionToken(token, 2000)).toBe(true);
    expect(verifyAdminSessionToken(token, 1000 + 25 * 60 * 60 * 1000)).toBe(false);
    expect(verifyAdminSessionToken(`${token}x`, 2000)).toBe(false);
  });

  test("locks out client after 5 consecutive wrong PIN attempts", () => {
    const key = "test-ip-lock";
    clearPinFailures(key);
    for (let i = 0; i < 5; i++) {
      recordPinFailure(key, 10_000);
    }
    const blocked = checkPinRateLimit(key, 20_000);
    expect(blocked.allowed).toBe(false);
    const expired = checkPinRateLimit(key, 80_000);
    expect(expired.allowed).toBe(true);
  });
});

describe("PIN-Gated Server API Flow (Create, Port Conflict, Edit, RAM Guard, Logs, Delete)", () => {
  let cookieHeader = "";
  let firstServerId = "";

  test("blocks unauthenticated access to GET/POST /api/servers", async () => {
    const resGet = await getServers(new Request("http://localhost:3000/api/servers"));
    expect(resGet.status).toBe(401);

    const resPost = await createServer(
      new Request("http://localhost:3000/api/servers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          catalogId: "minecraft",
          name: "Unauthorized MC",
          ramLimitMb: 4096,
          cpuLimit: 2,
        }),
      })
    );
    expect(resPost.status).toBe(401);
  });

  test("rejects wrong PIN and unlocks on valid PIN", async () => {
    const badRes = await unlockPin(
      new Request("http://localhost:3000/api/auth/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-real-ip": "10.0.0.99" },
        body: JSON.stringify({ pin: "999999" }),
      })
    );
    expect(badRes.status).toBe(401);

    const okRes = await unlockPin(
      new Request("http://localhost:3000/api/auth/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-real-ip": "10.0.0.99" },
        body: JSON.stringify({ pin: "246810" }),
      })
    );
    expect(okRes.status).toBe(200);
    const setCookie = okRes.headers.get("set-cookie") || "";
    expect(setCookie).toContain("sd_admin_session=");
    cookieHeader = setCookie.split(";")[0];
  });

  test("creates Thai-named MC server, rejects duplicate port, allocates 2nd MC cleanly", async () => {
    // Pick a per-server RAM size where 1 server fits inside usable host RAM,
    // and 2 running servers exceed it (works regardless of cached APP_CONFIG RAM default).
    const usableRamMb = Math.max(0, APP_CONFIG.HOST_RAM_MB - APP_CONFIG.HOST_RAM_RESERVE_MB);
    const guardedRamMb = Math.min(8192, Math.max(1024, Math.floor((usableRamMb * 0.6) / 512) * 512));

    const res1 = await createServer(
      new Request("http://localhost:3000/api/servers", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: cookieHeader },
        body: JSON.stringify({
          catalogId: "minecraft",
          name: "เซิร์ฟเพื่อน",
          ramLimitMb: guardedRamMb,
          cpuLimit: 2,
          password: "secret: #1",
        }),
      })
    );
    expect(res1.status).toBe(201);
    const created1 = (await res1.json()) as {
      id: string;
      hostPort: number;
      companionPort: number;
    };
    firstServerId = created1.id;
    expect(created1.hostPort).toBe(25565);
    expect(created1.companionPort).toBe(8100);

    // Explicit port collision -> 409
    const dupRes = await createServer(
      new Request("http://localhost:3000/api/servers", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: cookieHeader },
        body: JSON.stringify({
          catalogId: "minecraft",
          name: "Dup Port MC",
          ramLimitMb: 4096,
          cpuLimit: 2,
          hostPort: 25565,
        }),
      })
    );
    expect(dupRes.status).toBe(409);

    // Auto-allocated 2nd MC gets 25566 + 8101
    const res2 = await createServer(
      new Request("http://localhost:3000/api/servers", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: cookieHeader },
        body: JSON.stringify({
          catalogId: "minecraft",
          name: "Second MC",
          ramLimitMb: guardedRamMb,
          cpuLimit: 2,
        }),
      })
    );
    expect(res2.status).toBe(201);
    const created2 = (await res2.json()) as {
      id: string;
      hostPort: number;
      companionPort: number;
    };
    expect(created2.hostPort).toBe(25566);
    expect(created2.companionPort).toBe(8101);

    // List redacts plaintext password from config summary
    const listRes = await getServers(
      new Request("http://localhost:3000/api/servers", {
        headers: { cookie: cookieHeader },
      })
    );
    const listJson = (await listRes.json()) as {
      servers: Array<{ id: string; hasPassword: boolean; config: Record<string, string> }>;
    };
    const srv1 = listJson.servers.find((s) => s.id === firstServerId)!;
    expect(srv1.hasPassword).toBe(true);
    expect(srv1.config.password).toBe(undefined);

    // PATCH updates config cleanly
    const patchRes = await patchServer(
      new Request(`http://localhost:3000/api/servers/${firstServerId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", cookie: cookieHeader },
        body: JSON.stringify({ maxPlayers: 16, clearPassword: true }),
      }),
      { params: Promise.resolve({ id: firstServerId }) }
    );
    expect(patchRes.status).toBe(200);

    // Start both guarded-size servers -> 1st fits, 2nd returns 409 Host RAM Guard!
    const start1 = await runAction(
      new Request(`http://localhost:3000/api/servers/${firstServerId}/action`, {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: cookieHeader },
        body: JSON.stringify({ action: "start" }),
      }),
      { params: Promise.resolve({ id: firstServerId }) }
    );
    expect(start1.status).toBe(200);

    const start2 = await runAction(
      new Request(`http://localhost:3000/api/servers/${created2.id}/action`, {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: cookieHeader },
        body: JSON.stringify({ action: "start" }),
      }),
      { params: Promise.resolve({ id: created2.id }) }
    );
    expect(start2.status).toBe(409);

    // Logs endpoint works in local preview
    const logsRes = await getLogs(
      new Request(`http://localhost:3000/api/servers/${firstServerId}/logs`, {
        headers: { cookie: cookieHeader },
      }),
      { params: Promise.resolve({ id: firstServerId }) }
    );
    expect(logsRes.status).toBe(200);

    // Delete second server and stop first server so the rich autoStart server fits in host RAM
    const delRes = await runAction(
      new Request(`http://localhost:3000/api/servers/${created2.id}/action`, {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: cookieHeader },
        body: JSON.stringify({ action: "delete" }),
      }),
      { params: Promise.resolve({ id: created2.id }) }
    );
    expect(delRes.status).toBe(200);

    const stop1 = await runAction(
      new Request(`http://localhost:3000/api/servers/${firstServerId}/action`, {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: cookieHeader },
        body: JSON.stringify({ action: "stop" }),
      }),
      { params: Promise.resolve({ id: firstServerId }) }
    );
    expect(stop1.status).toBe(200);

    // Rich gameplay config + autoStart + backup + command
    const richRes = await createServer(
      new Request("http://localhost:3000/api/servers", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: cookieHeader },
        body: JSON.stringify({
          catalogId: "minecraft",
          name: "Rich Config MC",
          ramLimitMb: 4096,
          cpuLimit: 2,
          motd: "Welcome Squad!",
          difficulty: "hard",
          gamemode: "survival",
          pvp: false,
          whitelist: "Alex,Pim",
          autoUpdate: true,
          autoBackup: true,
          backupKeep: 5,
          puid: 1000,
          pgid: 1000,
          customEnv: {
            ONLINE_MODE: "FALSE",
            "bad-key;rm": "should-be-dropped",
          },
          autoStart: true,
        }),
      })
    );
    expect(richRes.status).toBe(201);
    const richCreated = (await richRes.json()) as { id: string; status: string };
    expect(richCreated.status).toBe("online");

    const richList = (await (
      await getServers(
        new Request("http://localhost:3000/api/servers", {
          headers: { cookie: cookieHeader },
        })
      )
    ).json()) as {
      servers: Array<{ id: string; composeSnippet: string; quickCommands: unknown[] }>;
    };
    const richSrv = richList.servers.find((s) => s.id === richCreated.id)!;
    expect(richSrv.composeSnippet).toContain('MOTD: "Welcome Squad!"');
    expect(richSrv.composeSnippet).toContain('DIFFICULTY: "hard"');
    expect(richSrv.composeSnippet).toContain('PVP: "false"');
    expect(richSrv.composeSnippet).toContain('WHITELIST: "Alex,Pim"');
    expect(richSrv.composeSnippet).toContain('ONLINE_MODE: "FALSE"');
    expect(richSrv.composeSnippet.includes("bad-key")).toBe(false);
    expect(richSrv.quickCommands.length).toBeGreaterThan(0);

    const backupRes = await createBackup(
      new Request(`http://localhost:3000/api/servers/${richCreated.id}/backup`, {
        method: "POST",
        headers: { cookie: cookieHeader },
      }),
      { params: Promise.resolve({ id: richCreated.id }) }
    );
    expect(backupRes.status).toBe(200);

    const listBackupRes = await listBackups(
      new Request(`http://localhost:3000/api/servers/${richCreated.id}/backup`, {
        headers: { cookie: cookieHeader },
      }),
      { params: Promise.resolve({ id: richCreated.id }) }
    );
    expect(listBackupRes.status).toBe(200);

    const cmdRes = await sendCommand(
      new Request(`http://localhost:3000/api/servers/${richCreated.id}/command`, {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: cookieHeader },
        body: JSON.stringify({ command: "save-all" }),
      }),
      { params: Promise.resolve({ id: richCreated.id }) }
    );
    expect(cmdRes.status).toBe(200);

    const pkgVersion = (
      JSON.parse(
        readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../package.json"), "utf8")
      ) as { version: string }
    ).version;
    expect(APP_CONFIG.APP_VERSION).toBe(pkgVersion);

    // Lock clears session cookie
    const lockRes = await lockPin();
    expect(lockRes.status).toBe(200);
  });
});
