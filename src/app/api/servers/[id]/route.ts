import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { customTemplates, hostedServers, serverActivity } from "@/db/schema";
import {
  customTemplateToCatalogEntry,
  generateDockerComposeSnippet,
  getCatalogById,
  MINECRAFT_CONFIG_KEYS,
  resolveQueryPort,
  SAFE_ENV_KEY_RE,
  validateMinecraftConfig,
  type AllocatedPortMapping,
  type ServerConfigData,
} from "@/lib/servers/catalog";
import { updateServerOnAgent } from "@/lib/servers/agent-client";
import { requireAdminAuth } from "@/lib/auth";
import { invalidateLibraryCache } from "@/lib/cache";
import { isPublicAddress, safeJsonParse } from "@/lib/utils";

const PatchServerSchema = z.object({
  name: z.string().trim().min(2).max(60).optional(),
  flavor: z.string().trim().min(1).max(40).optional(),
  version: z.string().trim().min(1).max(40).optional(),
  ramLimitMb: z.number().int().min(512).max(32768).optional(),
  cpuLimit: z.number().min(0.5).max(16).optional(),
  idleTimeoutMinutes: z.number().int().min(5).max(1440).optional(),
  maxPlayers: z.number().int().min(2).max(64).optional(),
  mods: z.array(z.string().trim().min(1).max(120)).max(100).optional(),
  seed: z.string().trim().max(120).optional(),
  password: z.string().trim().max(80).optional(),
  clearPassword: z.boolean().optional(),
  motd: z.string().trim().max(160).optional(),
  difficulty: z.enum(["peaceful", "easy", "normal", "hard"]).optional(),
  gamemode: z.enum(["survival", "creative", "adventure"]).optional(),
  pvp: z.boolean().optional(),
  whitelist: z.string().trim().max(500).optional(),
  autoUpdate: z.boolean().optional(),
  autoBackup: z.boolean().optional(),
  backupKeep: z.number().int().min(1).max(30).optional(),
  puid: z.number().int().min(0).max(65535).optional(),
  pgid: z.number().int().min(0).max(65535).optional(),
  joinPackUrl: z.string().trim().max(500).optional(),
  customEnv: z.record(z.string(), z.string().max(300)).optional(),
  publicAddr: z.string().trim().max(120).optional(),
  mcPreset: z.string().max(40).optional(),
  mcGcMode: z.string().max(40).optional(),
  mcHeapPct: z.string().max(20).optional(),
  mcViewDistance: z.string().max(20).optional(),
  mcSimulationDistance: z.string().max(20).optional(),
  mcSyncChunkWrites: z.string().max(20).optional(),
  mcEntityBroadcastRange: z.string().max(20).optional(),
  mcNetworkCompression: z.string().max(20).optional(),
  mcMaxTickTime: z.string().max(20).optional(),
  mcRegionCompression: z.string().max(40).optional(),
  mcHardcore: z.string().max(20).optional(),
  mcLevelType: z.string().max(80).optional(),
  mcForceGamemode: z.string().max(20).optional(),
  mcAllowFlight: z.string().max(20).optional(),
  mcAllowNether: z.string().max(20).optional(),
  mcSpawnProtection: z.string().max(20).optional(),
  mcSpawnAnimals: z.string().max(20).optional(),
  mcSpawnMonsters: z.string().max(20).optional(),
  mcSpawnNpcs: z.string().max(20).optional(),
  mcEnableCommandBlock: z.string().max(20).optional(),
  mcFunctionPermLevel: z.string().max(20).optional(),
  mcOnlineMode: z.string().max(20).optional(),
  mcEnforceWhitelist: z.string().max(20).optional(),
  mcOps: z.string().max(1000).optional(),
  mcHideOnlinePlayers: z.string().max(20).optional(),
  mcEnableStatus: z.string().max(20).optional(),
  mcPreventProxy: z.string().max(20).optional(),
  mcEnforceSecureProfile: z.string().max(20).optional(),
  mcPlayerIdleTimeout: z.string().max(20).optional(),
  mcModrinthDeps: z.string().max(40).optional(),
  mcModrinthChannel: z.string().max(40).optional(),
  mcIconUrl: z.string().max(500).optional(),
  mcEnableQuery: z.string().max(20).optional(),
  mcRateLimit: z.string().max(20).optional(),
  mcResourcePack: z.string().max(500).optional(),
  mcRequireResourcePack: z.string().max(20).optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authError = requireAdminAuth(req);
  if (authError) return authError;

  try {
    const { id } = await context.params;
    const server = db
      .select()
      .from(hostedServers)
      .where(eq(hostedServers.id, id))
      .get();

    if (!server) {
      return NextResponse.json({ error: "Server not found" }, { status: 404 });
    }

    const body = await req.json();
    const parsed = PatchServerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid update payload", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const customRow = db
      .select()
      .from(customTemplates)
      .where(eq(customTemplates.id, server.catalogId))
      .get();
    const catalog =
      getCatalogById(server.catalogId) ??
      (customRow ? customTemplateToCatalogEntry(customRow) : undefined);
    if (!catalog) {
      return NextResponse.json({ error: "Unknown catalog entry" }, { status: 404 });
    }

    const input = parsed.data;
    const existingConfig = safeJsonParse<ServerConfigData>(server.configJson, {});
    const nextConfig: ServerConfigData = { ...existingConfig };

    const setOrDelete = (key: keyof ServerConfigData, val: string | undefined) => {
      if (val === undefined) return;
      if (val) nextConfig[key] = val;
      else delete nextConfig[key];
    };

    setOrDelete("seed", input.seed);
    setOrDelete("motd", input.motd);
    setOrDelete("whitelist", input.whitelist);
    setOrDelete("joinPackUrl", input.joinPackUrl);
    if (input.difficulty !== undefined) nextConfig.difficulty = input.difficulty;
    if (input.gamemode !== undefined) nextConfig.gamemode = input.gamemode;
    if (input.pvp !== undefined) nextConfig.pvp = String(input.pvp);
    if (input.autoUpdate !== undefined) nextConfig.autoUpdate = String(input.autoUpdate);
    if (input.autoBackup !== undefined) nextConfig.autoBackup = String(input.autoBackup);
    if (input.backupKeep !== undefined) nextConfig.backupKeep = String(input.backupKeep);
    if (input.puid !== undefined) nextConfig.puid = String(input.puid);
    if (input.pgid !== undefined) nextConfig.pgid = String(input.pgid);

    for (const key of MINECRAFT_CONFIG_KEYS) {
      const rawVal = input[key];
      if (rawVal === undefined) continue;
      if (/[\r\n\0]/.test(rawVal)) {
        return NextResponse.json(
          { error: `Invalid control character in ${key}.` },
          { status: 400 }
        );
      }
      const trimmed = rawVal.trim();
      if (trimmed) nextConfig[key] = trimmed;
      else delete nextConfig[key];
    }

    if (catalog.id === "minecraft") {
      const mcError = validateMinecraftConfig(nextConfig);
      if (mcError) {
        return NextResponse.json({ error: mcError }, { status: 400 });
      }
    }

    if (input.customEnv !== undefined) {
      const cleanEnv: Record<string, string> = {};
      for (const [k, v] of Object.entries(input.customEnv)) {
        const key = k.trim().toUpperCase();
        if (SAFE_ENV_KEY_RE.test(key)) {
          cleanEnv[key] = v.replace(/[\r\n\0]/g, " ").trim();
        }
      }
      if (Object.keys(cleanEnv).length > 0) {
        nextConfig.customEnv = JSON.stringify(cleanEnv);
      } else {
        delete nextConfig.customEnv;
      }
    }

    if (input.clearPassword) {
      delete nextConfig.password;
    } else if (input.password) {
      nextConfig.password = input.password;
    }

    const nextMods =
      input.mods ?? safeJsonParse<string[]>(server.modsJson, []);
    const extraPorts = safeJsonParse<AllocatedPortMapping[]>(server.extraPortsJson, []);
    const nextName = input.name ?? server.name;
    const nextFlavor = input.flavor ?? server.flavor;
    const nextVersion = input.version ?? server.version;
    const nextRam = input.ramLimitMb ?? server.ramLimitMb;
    const nextCpu = input.cpuLimit ?? server.cpuLimit;
    const nextIdle = input.idleTimeoutMinutes ?? server.idleTimeoutMinutes;
    const nextMaxPlayers = input.maxPlayers ?? server.maxPlayers;
    const rawNextPublic = input.publicAddr !== undefined ? input.publicAddr : server.publicAddr;
    const nextPublicAddr = isPublicAddress(rawNextPublic) ? rawNextPublic.trim() : "";
    const nextCompanionHost = nextPublicAddr ? nextPublicAddr.split(":")[0] : "";
    const nextCompanionUrl =
      nextCompanionHost && server.companionPort !== null
        ? `http://${nextCompanionHost}:${server.companionPort}`
        : "";

    const composeYaml = generateDockerComposeSnippet(
      {
        id: server.id,
        catalogId: server.catalogId,
        name: nextName,
        containerName: server.containerName,
        image: server.image,
        flavor: nextFlavor,
        version: nextVersion,
        ramLimitMb: nextRam,
        cpuLimit: nextCpu,
        hostPort: server.hostPort,
        companionPort: server.companionPort,
        extraPorts,
        protocol: server.protocol,
        idleTimeoutMinutes: nextIdle,
        maxPlayers: nextMaxPlayers,
        mods: nextMods,
        config: nextConfig,
        companionUrl: nextCompanionUrl,
      },
      catalog
    );

    const agentRes = await updateServerOnAgent(server.id, {
      id: server.id,
      catalogId: server.catalogId,
      name: nextName,
      containerName: server.containerName,
      image: server.image,
      flavor: nextFlavor,
      version: nextVersion,
      ramLimitMb: nextRam,
      cpuLimit: nextCpu,
      hostPort: server.hostPort,
      companionPort: server.companionPort,
      extraPorts,
      protocol: server.protocol,
      idleTimeoutMinutes: nextIdle,
      maxPlayers: nextMaxPlayers,
      mods: nextMods,
      config: Object.fromEntries(
        Object.entries(nextConfig).filter((e): e is [string, string] => typeof e[1] === "string")
      ),
      composeYaml,
      queryProtocol: catalog.queryProtocol,
      queryPort: resolveQueryPort(catalog, server.hostPort),
      stopGraceSeconds: catalog.stopGraceSeconds,
      bootGraceMinutes: catalog.bootGraceMinutes,
      containerDataPath: catalog.containerDataPath,
    });

    if (!agentRes.ok) {
      return NextResponse.json({ error: agentRes.detail }, { status: 502 });
    }

    const now = Date.now();
    db.update(hostedServers)
      .set({
        name: nextName,
        flavor: nextFlavor,
        version: nextVersion,
        ramLimitMb: nextRam,
        cpuLimit: nextCpu,
        idleTimeoutMinutes: nextIdle,
        maxPlayers: nextMaxPlayers,
        modsJson: JSON.stringify(nextMods),
        configJson: JSON.stringify(nextConfig),
        publicAddr: nextPublicAddr,
        companionUrl: nextCompanionUrl,
        updatedAt: now,
      })
      .where(eq(hostedServers.id, id))
      .run();

    db.insert(serverActivity)
      .values({
        serverId: id,
        action: "update",
        actor: "web-ui",
        detail: `Updated config (${nextFlavor} ${nextVersion}, ${(nextRam / 1024).toFixed(1)} GB RAM, ${nextCpu} vCPU)`,
        createdAt: now,
      })
      .run();

    invalidateLibraryCache();
    return NextResponse.json({ ok: true, id, mode: agentRes.mode });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update server" },
      { status: 500 }
    );
  }
}
