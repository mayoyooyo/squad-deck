import { afterAll, describe, expect, test } from "bun:test";
import { rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  MINECRAFT_PERF_MOD_PRESETS,
  MINECRAFT_TUNING_PRESETS,
  computeMinecraftJvmHeapMb,
  generateDockerComposeSnippet,
  getCatalogById,
  isHeavyMinecraftMod,
  recommendMinecraftResources,
  validateMinecraftConfig,
  type ServerConfigData,
} from "../src/lib/servers/catalog";

const prevDb = process.env.DATABASE_PATH;
const prevAdminPin = process.env.SQUAD_DECK_ADMIN_PIN;
const testDbPath = join(tmpdir(), `squad-deck-mc-tuning-test-${Date.now()}.db`);

process.env.DATABASE_PATH = testDbPath;
process.env.SQUAD_DECK_ADMIN_PIN = "314159";

const g = globalThis as {
  __squadDeckSqlite?: { close: () => void };
  __squadDeckDrizzle?: unknown;
};
g.__squadDeckSqlite?.close();
g.__squadDeckSqlite = undefined;
g.__squadDeckDrizzle = undefined;

const { ADMIN_COOKIE_NAME, signAdminSessionToken } = await import("../src/lib/auth");
const { GET: getServers, POST: createServer } = await import(
  "../src/app/api/servers/route"
);
const { PATCH: patchServer } = await import(
  "../src/app/api/servers/[id]/route"
);

const adminCookie = `${ADMIN_COOKIE_NAME}=${signAdminSessionToken()}`;

afterAll(() => {
  g.__squadDeckSqlite?.close();
  g.__squadDeckSqlite = undefined;
  g.__squadDeckDrizzle = undefined;
  if (prevDb === undefined) delete process.env.DATABASE_PATH;
  else process.env.DATABASE_PATH = prevDb;
  if (prevAdminPin === undefined) delete process.env.SQUAD_DECK_ADMIN_PIN;
  else process.env.SQUAD_DECK_ADMIN_PIN = prevAdminPin;
  for (const suffix of ["", "-shm", "-wal"]) {
    rmSync(`${testDbPath}${suffix}`, { force: true });
  }
});

describe("Minecraft Pro Tuning Helpers", () => {
  test("computeMinecraftJvmHeapMb enforces 60-85% clamp, 256M step, and >=512M headroom", () => {
    expect(computeMinecraftJvmHeapMb(4096, 75)).toEqual({
      heapMb: 3072,
      headroomMb: 1024,
      heapLabel: "3072M",
    });

    // Step down by 256M: 4096 * 0.80 = 3276 -> 3072
    expect(computeMinecraftJvmHeapMb(4096, 80)).toEqual({
      heapMb: 3072,
      headroomMb: 1024,
      heapLabel: "3072M",
    });

    // Clamp below 60% -> 60% (4096 * 0.6 = 2457 -> 2304)
    expect(computeMinecraftJvmHeapMb(4096, 20)).toEqual({
      heapMb: 2304,
      headroomMb: 1792,
      heapLabel: "2304M",
    });

    // Clamp above 85% -> 85% (4096 * 0.85 = 3481 -> 3328)
    expect(computeMinecraftJvmHeapMb(4096, 99)).toEqual({
      heapMb: 3328,
      headroomMb: 768,
      heapLabel: "3328M",
    });

    // Always keep >=512M headroom
    const tight = computeMinecraftJvmHeapMb(1024, 85);
    expect(tight.heapMb).toBe(512);
    expect(tight.headroomMb).toBe(512);
    expect(tight.heapLabel).toBe("512M");

    // Floor >=512M
    const min = computeMinecraftJvmHeapMb(512, 75);
    expect(min.heapMb).toBe(512);
  });

  test("isHeavyMinecraftMod detects heavy content/worldgen mods accurately", () => {
    for (const heavy of [
      "create",
      "terralith",
      "biomes-o-plenty",
      "cobblemon",
      "distant-horizons",
      "c2me-fabric",
      "chunky",
      "bluemap",
      "mekanism",
      "ars-nouveau",
    ]) {
      expect(isHeavyMinecraftMod(heavy)).toBe(true);
    }

    for (const light of ["lithium", "ferrite-core", "spark", "krypton"]) {
      expect(isHeavyMinecraftMod(light)).toBe(false);
    }
  });

  test("presets expose expected loaders and pass validateMinecraftConfig", () => {
    expect(MINECRAFT_PERF_MOD_PRESETS.PAPER).toEqual(["spark", "chunky"]);
    expect(MINECRAFT_PERF_MOD_PRESETS.FABRIC).toEqual([
      "lithium",
      "ferrite-core",
      "krypton",
      "c2me-fabric",
    ]);
    expect(MINECRAFT_PERF_MOD_PRESETS.NEOFORGE).toEqual([
      "ferrite-core",
      "modernfix",
      "spark",
      "chunky",
    ]);
    expect(MINECRAFT_PERF_MOD_PRESETS.FORGE).toEqual([
      "ferrite-core",
      "modernfix",
      "spark",
      "chunky",
    ]);
    expect(MINECRAFT_PERF_MOD_PRESETS.VANILLA).toEqual([]);

    for (const presetId of ["balanced", "low-ram", "modded", "zgc"] as const) {
      const preset = MINECRAFT_TUNING_PRESETS[presetId];
      expect(preset).not.toBe(undefined);
      expect(validateMinecraftConfig(preset.config)).toBe(null);
    }
  });

  test("recommendMinecraftResources scales RAM/CPU with loader, players, mods, and render distance", () => {
    const light = recommendMinecraftResources({
      flavor: "PAPER",
      mods: ["spark"],
      maxPlayers: 2,
    });
    expect(light.recommendedRamMb).toBeGreaterThan(2047);
    expect(light.recommendedCpu).toBe(2);
    expect(light.heavyMods).toEqual([]);
    expect(light.headroomMb).toBeGreaterThan(511);

    const heavy = recommendMinecraftResources({
      flavor: "NEOFORGE",
      mods: ["create", "terralith", "distant-horizons", "cobblemon", "ferrite-core"],
      maxPlayers: 12,
      viewDistance: 14,
      simulationDistance: 10,
      heapPct: 75,
    });
    expect(heavy.recommendedRamMb).toBeGreaterThan(light.recommendedRamMb);
    expect(heavy.recommendedCpu).toBe(4);
    expect(heavy.heavyMods).toHaveLength(4);
    expect(heavy.reasons.length).toBeGreaterThan(0);
    expect(heavy.heapMb + heavy.headroomMb).toBe(heavy.recommendedRamMb);
    expect(heavy.headroomMb).toBeGreaterThan(511);
  });

  test("validateMinecraftConfig rejects control chars, bad ranges, bad enums, and non-HTTPS URLs", () => {
    expect(validateMinecraftConfig({ mcHeapPct: "75", mcMaxTickTime: "-1" })).toBe(null);
    expect(validateMinecraftConfig({ mcHeapPct: "50" })).not.toBe(null);
    expect(validateMinecraftConfig({ mcHeapPct: "90" })).not.toBe(null);
    expect(validateMinecraftConfig({ mcViewDistance: "2" })).not.toBe(null);
    expect(validateMinecraftConfig({ mcViewDistance: "64" })).not.toBe(null);
    expect(validateMinecraftConfig({ mcSimulationDistance: "20" })).not.toBe(null);
    expect(validateMinecraftConfig({ mcEntityBroadcastRange: "300" })).not.toBe(null);
    expect(validateMinecraftConfig({ mcNetworkCompression: "32" })).not.toBe(null);
    expect(validateMinecraftConfig({ mcMaxTickTime: "500" })).not.toBe(null);
    expect(validateMinecraftConfig({ mcSpawnProtection: "100" })).not.toBe(null);
    expect(validateMinecraftConfig({ mcFunctionPermLevel: "5" })).not.toBe(null);
    expect(validateMinecraftConfig({ mcPlayerIdleTimeout: "200" })).not.toBe(null);
    expect(validateMinecraftConfig({ mcRateLimit: "2000" })).not.toBe(null);
    expect(validateMinecraftConfig({ mcGcMode: "invalid" })).not.toBe(null);
    expect(validateMinecraftConfig({ mcIconUrl: "http://example.com/icon.png" })).not.toBe(null);
    expect(validateMinecraftConfig({ mcResourcePack: "file:///etc/passwd" })).not.toBe(null);
    expect(validateMinecraftConfig({ mcOps: "Steve\r\nEVIL=1" })).not.toBe(null);
  });
});

describe("Minecraft Compose Generation & API Validation", () => {
  const mc = getCatalogById("minecraft")!;
  const makeCompose = (config: ServerConfigData, mods: string[] = []) =>
    generateDockerComposeSnippet(
      {
        id: "mc-tuned",
        catalogId: "minecraft",
        name: "MC Tuned",
        containerName: "sd-mc-tuned",
        image: mc.image,
        flavor: "PAPER",
        version: "1.21.4",
        ramLimitMb: 4096,
        cpuLimit: 2,
        hostPort: 25565,
        protocol: "tcp",
        idleTimeoutMinutes: 15,
        maxPlayers: 8,
        mods,
        config,
      },
      mc
    );

  test("emits INIT_MEMORY/MAX_MEMORY with headroom, GC flags, mod deps, and strips ENABLE_AUTOPAUSE", () => {
    const defaultYaml = makeCompose(
      {
        mcIconUrl: "https://example.com/icon.png",
        mcResourcePack: "http://insecure.example.com/pack.zip",
        customEnv: JSON.stringify({ ENABLE_AUTOPAUSE: "TRUE" }),
      },
      ["spark", "chunky"]
    );
    expect(defaultYaml).toContain('INIT_MEMORY: "3072M"');
    expect(defaultYaml).toContain('MAX_MEMORY: "3072M"');
    expect(/^\s+MEMORY:/m.test(defaultYaml)).toBe(false);
    expect(defaultYaml).toContain('USE_MEOWICE_FLAGS: "true"');
    expect(defaultYaml).toContain('SYNC_CHUNK_WRITES: "false"');
    expect(defaultYaml).toContain('MODRINTH_DOWNLOAD_DEPENDENCIES: "required"');
    expect(defaultYaml).toContain('ICON: "https://example.com/icon.png"');
    expect(defaultYaml.includes("insecure.example.com")).toBe(false);
    expect(defaultYaml.includes("ENABLE_AUTOPAUSE")).toBe(false);

    const aikarYaml = makeCompose({ mcGcMode: "aikar" });
    expect(aikarYaml).toContain('USE_AIKAR_FLAGS: "true"');
    expect(aikarYaml.includes("USE_MEOWICE_FLAGS")).toBe(false);

    const zgcYaml = makeCompose({ mcGcMode: "zgc" });
    expect(zgcYaml).toContain('USE_MEOWICE_ZGC_FLAGS: "true"');

    const vanillaGcYaml = makeCompose({ mcGcMode: "default" });
    expect(vanillaGcYaml.includes("USE_MEOWICE_FLAGS")).toBe(false);
    expect(vanillaGcYaml.includes("USE_AIKAR_FLAGS")).toBe(false);
    expect(vanillaGcYaml.includes("USE_MEOWICE_ZGC_FLAGS")).toBe(false);
  });

  test("POST /api/servers and PATCH /api/servers/[id] validate and persist mc* fields", async () => {
    const badCreate = await createServer(
      new Request("http://localhost:3000/api/servers", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: adminCookie },
        body: JSON.stringify({
          catalogId: "minecraft",
          name: "Bad Heap MC",
          ramLimitMb: 4096,
          cpuLimit: 2,
          mcHeapPct: "95",
        }),
      })
    );
    expect(badCreate.status).toBe(400);

    const okCreate = await createServer(
      new Request("http://localhost:3000/api/servers", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: adminCookie },
        body: JSON.stringify({
          catalogId: "minecraft",
          name: "Pro Tuned MC",
          ramLimitMb: 4096,
          cpuLimit: 2,
          mods: ["spark", "chunky"],
          ...MINECRAFT_TUNING_PRESETS.balanced.config,
          mcOps: "Steve,Alex",
          mcEnforceWhitelist: "true",
        }),
      })
    );
    expect(okCreate.status).toBe(201);
    const created = (await okCreate.json()) as { id: string };

    const badPatch = await patchServer(
      new Request(`http://localhost:3000/api/servers/${created.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", cookie: adminCookie },
        body: JSON.stringify({ mcViewDistance: "99" }),
      }),
      { params: Promise.resolve({ id: created.id }) }
    );
    expect(badPatch.status).toBe(400);

    const okPatch = await patchServer(
      new Request(`http://localhost:3000/api/servers/${created.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", cookie: adminCookie },
        body: JSON.stringify({
          ...MINECRAFT_TUNING_PRESETS.zgc.config,
          mcAllowFlight: "true",
        }),
      }),
      { params: Promise.resolve({ id: created.id }) }
    );
    expect(okPatch.status).toBe(200);

    const listJson = (await (
      await getServers(
        new Request("http://localhost:3000/api/servers", {
          headers: { cookie: adminCookie },
        })
      )
    ).json()) as {
      servers: Array<{ id: string; composeSnippet: string }>;
    };
    const srv = listJson.servers.find((s) => s.id === created.id)!;
    expect(srv.composeSnippet).toContain('USE_MEOWICE_ZGC_FLAGS: "true"');
    expect(srv.composeSnippet).toContain('ALLOW_FLIGHT: "true"');
    expect(srv.composeSnippet).toContain('OPS: "Steve,Alex"');
    expect(srv.composeSnippet).toContain('ENFORCE_WHITELIST: "true"');
    expect(srv.composeSnippet.includes("ENABLE_AUTOPAUSE")).toBe(false);
  });
});
