import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { customTemplates, hostedServers, serverActivity, userGameMeta } from "@/db/schema";
import {
  allocateServerPorts,
  buildSteamConnectUrl,
  customTemplateToCatalogEntry,
  generateDockerComposeSnippet,
  generateFullStackCompose,
  getCatalogById,
  MINECRAFT_CONFIG_KEYS,
  resolveQueryPort,
  SAFE_ENV_KEY_RE,
  validateMinecraftConfig,
  type AllocatedPortMapping,
  type ProvisionedServerSummary,
  type ServerCatalogEntry,
  type ServerConfigData,
} from "@/lib/servers/catalog";
import {
  dispatchServerAction,
  getAgentHealth,
  getServerStatusFromAgent,
  isLiveAgentConfigured,
  provisionServerOnAgent,
} from "@/lib/servers/agent-client";
import { requireAdminAuth } from "@/lib/auth";
import { invalidateLibraryCache } from "@/lib/cache";
import { getRuntimeSettings } from "@/lib/settings";
import { isPublicAddress, safeJsonParse } from "@/lib/utils";

const ServerConfigFields = {
  seed: z.string().trim().max(120).optional(),
  password: z.string().trim().max(80).optional(),
  motd: z.string().trim().max(160).optional(),
  difficulty: z.enum(["peaceful", "easy", "normal", "hard", ""]).optional(),
  gamemode: z.enum(["survival", "creative", "adventure", ""]).optional(),
  pvp: z.boolean().optional(),
  whitelist: z.string().trim().max(500).optional(),
  autoUpdate: z.boolean().optional(),
  autoBackup: z.boolean().optional(),
  backupKeep: z.number().int().min(1).max(30).optional(),
  puid: z.number().int().min(0).max(65535).optional(),
  pgid: z.number().int().min(0).max(65535).optional(),
  joinPackUrl: z.string().trim().max(500).optional(),
  customEnv: z.record(z.string(), z.string().max(2000)).optional(),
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
};

const CreateServerSchema = z.object({
  catalogId: z.string().min(1),
  name: z.string().trim().min(2).max(60),
  flavor: z.string().trim().min(1).max(40).optional(),
  version: z.string().trim().min(1).max(40).optional(),
  ramLimitMb: z.number().int().min(512).max(32768),
  cpuLimit: z.number().min(0.5).max(16),
  hostPort: z.number().int().min(1024).max(65535).optional(),
  idleTimeoutMinutes: z.number().int().min(5).max(1440).default(15),
  maxPlayers: z.number().int().min(2).max(64).default(8),
  mods: z.array(z.string().trim().min(1).max(120)).max(100).default([]),
  publicAddr: z.string().trim().max(120).optional(),
  autoStart: z.boolean().optional().default(false),
  ...ServerConfigFields,
});

function sanitizeCustomEnv(
  raw: Record<string, string> | undefined
): Record<string, string> {
  if (!raw) return {};
  const clean: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) {
    const key = k.trim().toUpperCase();
    if (SAFE_ENV_KEY_RE.test(key)) {
      clean[key] = v.replace(/[\r\n\0]/g, " ").trim();
    }
  }
  return clean;
}

function slugifyId(catalogId: string, name: string): string {
  const ascii = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 20);
  if (ascii.length >= 2) {
    return `${catalogId}-${ascii}`.slice(0, 32).replace(/-+$/, "");
  }
  const shortHash = createHash("sha1").update(name).digest("hex").slice(0, 6);
  return `${catalogId}-${shortHash}`.slice(0, 32);
}

export async function GET(req: Request) {
  const authError = requireAdminAuth(req);
  if (authError) return authError;

  try {
    const rows = db
      .select()
      .from(hostedServers)
      .orderBy(desc(hostedServers.updatedAt))
      .all();

    const activity = db
      .select()
      .from(serverActivity)
      .orderBy(desc(serverActivity.createdAt))
      .limit(25)
      .all();

    const liveAgent = isLiveAgentConfigured();
    const health = await getAgentHealth();

    // Optionally sync live container status when sidecar is reachable
    const liveStatuses = new Map<
      string,
      { status?: "online" | "booting" | "sleeping" | "stopped"; playerCount?: number }
    >();
    if (liveAgent && health.reachable && rows.length > 0) {
      await Promise.all(
        rows.map(async (row) => {
          const st = await getServerStatusFromAgent(row.id);
          if (st.ok && st.status) {
            liveStatuses.set(row.id, st);
            if (st.status !== row.status || (st.playerCount !== undefined && st.playerCount !== row.playerCount)) {
              db.update(hostedServers)
                .set({
                  status: st.status,
                  playerCount: st.playerCount ?? row.playerCount,
                })
                .where(eq(hostedServers.id, row.id))
                .run();
            }
          }
        })
      );
    }

    const stackEntries: Array<{
      server: ProvisionedServerSummary;
      catalog: ServerCatalogEntry;
    }> = [];

    let allocatedRamMb = 0;
    let runningRamMb = 0;

    const customMap = new Map(
      db
        .select()
        .from(customTemplates)
        .all()
        .map((c) => [c.id, customTemplateToCatalogEntry(c)])
    );

    const servers = rows.map((row) => {
      const live = liveStatuses.get(row.id);
      const effectiveStatus = live?.status ?? row.status;
      const effectivePlayers = live?.playerCount ?? row.playerCount;

      const catalog = getCatalogById(row.catalogId) ?? customMap.get(row.catalogId);
      const mods = safeJsonParse<string[]>(row.modsJson, []);
      const config = safeJsonParse<ServerConfigData>(row.configJson, {});
      const extraPorts = safeJsonParse<AllocatedPortMapping[]>(row.extraPortsJson, []);
      allocatedRamMb += row.ramLimitMb;
      if (effectiveStatus === "online" || effectiveStatus === "booting") {
        runningRamMb += row.ramLimitMb;
      }

      const summary: ProvisionedServerSummary = {
        id: row.id,
        catalogId: row.catalogId,
        name: row.name,
        containerName: row.containerName,
        image: row.image,
        flavor: row.flavor,
        version: row.version,
        ramLimitMb: row.ramLimitMb,
        cpuLimit: row.cpuLimit,
        hostPort: row.hostPort,
        companionPort: row.companionPort,
        extraPorts,
        protocol: row.protocol,
        idleTimeoutMinutes: row.idleTimeoutMinutes,
        maxPlayers: row.maxPlayers,
        mods,
        config,
        companionUrl: row.companionUrl,
      };

      const composeSnippet = catalog
        ? generateDockerComposeSnippet(summary, catalog)
        : "";

      if (catalog) {
        stackEntries.push({ server: summary, catalog });
      }

      const { password, ...safeConfig } = config;
      const {
        tailscaleIp: _deprecatedTailscaleIp,
        lanIp: _deprecatedLanIp,
        ...safeRow
      } = row;
      void _deprecatedTailscaleIp;
      void _deprecatedLanIp;
      const publicAddr = isPublicAddress(row.publicAddr) ? row.publicAddr.trim() : "";

      return {
        ...safeRow,
        publicAddr,
        status: effectiveStatus,
        playerCount: effectivePlayers,
        pinAwake: Boolean(row.pinAwake),
        mods,
        config: safeConfig,
        hasPassword: Boolean(password),
        extraPorts,
        catalogName: catalog?.name ?? row.catalogId,
        companionLabel: catalog?.companionLabel ?? null,
        steamConnectUrls: {
          public: publicAddr ? buildSteamConnectUrl(catalog, publicAddr, row.hostPort) : null,
        },
        quickCommands: catalog?.quickCommands ?? [],
        composeSnippet,
      };
    });

    return NextResponse.json({
      servers,
      activity,
      stackComposeSnippet: generateFullStackCompose(stackEntries),
      agentMode: liveAgent ? "live_agent" : "local_preview",
      agentHealth: health,
      hostBudget: {
        hostRamMb: health.hostRamMb,
        hostRamReserveMb: health.hostRamReserveMb,
        usableRamMb: Math.max(0, health.hostRamMb - health.hostRamReserveMb),
        allocatedRamMb,
        runningRamMb,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load servers" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  const authError = requireAdminAuth(req);
  if (authError) return authError;

  try {
    const body = await req.json();
    const parsed = CreateServerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: `Invalid server configuration: ${parsed.error.issues.map(i => i.path.join(".") + ": " + i.message).join(", ")}`, details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const customRow = db
      .select()
      .from(customTemplates)
      .where(eq(customTemplates.id, input.catalogId))
      .get();
    const catalog =
      getCatalogById(input.catalogId) ??
      (customRow ? customTemplateToCatalogEntry(customRow) : undefined);
    if (!catalog) {
      return NextResponse.json(
        { error: `Unknown catalog game: ${input.catalogId}` },
        { status: 404 }
      );
    }

    const existing = db.select().from(hostedServers).all();
    const usedIds = new Set(existing.map((s) => s.id));
    const existingPorts = existing.map((s) => ({
      hostPort: s.hostPort,
      companionPort: s.companionPort,
      extraPorts: safeJsonParse<AllocatedPortMapping[]>(s.extraPortsJson, []),
    }));

    const allocation = allocateServerPorts(catalog, existingPorts, input.hostPort);
    if (allocation.conflict) {
      return NextResponse.json({ error: allocation.conflict }, { status: 409 });
    }

    let id = slugifyId(catalog.id, input.name);
    let suffix = 2;
    while (usedIds.has(id)) {
      id = `${slugifyId(catalog.id, input.name)}-${suffix++}`;
    }

    const runtime = getRuntimeSettings();
    const defaultFlavor = catalog.flavors[0];
    const flavor = input.flavor || defaultFlavor?.id || "default";
    const version = input.version || defaultFlavor?.defaultVersion || "latest";
    const rawPublic = input.publicAddr !== undefined ? input.publicAddr : runtime.defaultPublicAddr;
    const publicAddr = isPublicAddress(rawPublic) ? rawPublic.trim() : "";
    const companionHost = publicAddr ? publicAddr.split(":")[0] : "";
    const companionUrl =
      companionHost && allocation.companionPort !== null
        ? `http://${companionHost}:${allocation.companionPort}`
        : "";

    const configObj: ServerConfigData = {};
    if (input.seed) configObj.seed = input.seed;
    if (input.password) configObj.password = input.password;
    if (input.motd) configObj.motd = input.motd;
    if (input.difficulty) configObj.difficulty = input.difficulty;
    if (input.gamemode) configObj.gamemode = input.gamemode;
    if (input.pvp !== undefined) configObj.pvp = String(input.pvp);
    if (input.whitelist) configObj.whitelist = input.whitelist;
    if (input.autoUpdate !== undefined) configObj.autoUpdate = String(input.autoUpdate);
    if (input.autoBackup !== undefined) configObj.autoBackup = String(input.autoBackup);
    if (input.backupKeep !== undefined) configObj.backupKeep = String(input.backupKeep);
    if (input.puid !== undefined) configObj.puid = String(input.puid);
    if (input.pgid !== undefined) configObj.pgid = String(input.pgid);
    if (input.joinPackUrl) configObj.joinPackUrl = input.joinPackUrl;
    for (const key of MINECRAFT_CONFIG_KEYS) {
      const val = input[key];
      if (val !== undefined && val !== "") configObj[key] = val;
    }
    if (catalog.id === "minecraft") {
      const mcError = validateMinecraftConfig(configObj);
      if (mcError) {
        return NextResponse.json({ error: mcError }, { status: 400 });
      }
      for (const key of MINECRAFT_CONFIG_KEYS) {
        if (configObj[key] !== undefined) configObj[key] = configObj[key]!.trim();
      }
    }
    const customEnv = sanitizeCustomEnv(input.customEnv);
    if (Object.keys(customEnv).length > 0) {
      configObj.customEnv = JSON.stringify(customEnv);
    }

    const containerName = `sd-${id}`;
    const composeYaml = generateDockerComposeSnippet(
      {
        id,
        catalogId: catalog.id,
        name: input.name,
        containerName,
        image: catalog.image,
        flavor,
        version,
        ramLimitMb: input.ramLimitMb,
        cpuLimit: input.cpuLimit,
        hostPort: allocation.hostPort,
        companionPort: allocation.companionPort,
        extraPorts: allocation.extraPorts,
        protocol: catalog.protocol,
        idleTimeoutMinutes: input.idleTimeoutMinutes,
        maxPlayers: input.maxPlayers,
        mods: input.mods,
        config: configObj,
        companionUrl,
      },
      catalog
    );

    const rconPortSpec = catalog.extraPorts.find((p) => p.internal && p.label === "RCON");
    const agentRes = await provisionServerOnAgent({
      id,
      catalogId: catalog.id,
      name: input.name,
      containerName,
      image: catalog.image,
      flavor,
      version,
      ramLimitMb: input.ramLimitMb,
      cpuLimit: input.cpuLimit,
      hostPort: allocation.hostPort,
      companionPort: allocation.companionPort,
      extraPorts: allocation.extraPorts,
      protocol: catalog.protocol,
      idleTimeoutMinutes: input.idleTimeoutMinutes,
      maxPlayers: input.maxPlayers,
      mods: input.mods,
      config: Object.fromEntries(
        Object.entries(configObj).filter((e): e is [string, string] => typeof e[1] === "string")
      ),
      composeYaml,
      queryProtocol: catalog.queryProtocol,
      queryPort: resolveQueryPort(catalog, allocation.hostPort),
      stopGraceSeconds: catalog.stopGraceSeconds,
      bootGraceMinutes: catalog.bootGraceMinutes,
      containerDataPath: catalog.containerDataPath,
      rconPort: rconPortSpec ? rconPortSpec.containerPort : null,
    });

    if (!agentRes.ok) {
      return NextResponse.json({ error: agentRes.detail }, { status: 502 });
    }

    const now = Date.now();
    let finalStatus: "online" | "booting" | "sleeping" | "stopped" =
      agentRes.status ?? "stopped";
    let startWarning: string | undefined;

    if (input.autoStart) {
      const runningRamMb = existing
        .filter((s) => s.status === "online" || s.status === "booting")
        .reduce((sum, s) => sum + s.ramLimitMb, 0);
      const health = await getAgentHealth();
      const usableRamMb = Math.max(0, health.hostRamMb - health.hostRamReserveMb);

      if (runningRamMb + input.ramLimitMb > usableRamMb) {
        startWarning = `Created server, but skipped auto-start: insufficient host RAM (${(usableRamMb / 1024).toFixed(1)} GB usable).`;
      } else {
        const startRes = await dispatchServerAction(id, "start");
        if (startRes.ok && startRes.status) {
          finalStatus = startRes.status;
        } else if (!startRes.ok) {
          startWarning = `Created server, but auto-start failed: ${startRes.detail}`;
        }
      }
    }

    db.insert(hostedServers)
      .values({
        id,
        catalogId: catalog.id,
        appid: catalog.appid,
        name: input.name,
        containerName,
        image: catalog.image,
        flavor,
        version,
        ramLimitMb: input.ramLimitMb,
        cpuLimit: input.cpuLimit,
        hostPort: allocation.hostPort,
        companionPort: allocation.companionPort,
        extraPortsJson: JSON.stringify(allocation.extraPorts),
        protocol: catalog.protocol,
        idleTimeoutMinutes: input.idleTimeoutMinutes,
        pinAwake: 0,
        status: finalStatus,
        playerCount: 0,
        maxPlayers: input.maxPlayers,
        modsJson: JSON.stringify(input.mods),
        configJson: JSON.stringify(configObj),
        lanIp: "",
        publicAddr,
        companionUrl,
        createdAt: now,
        updatedAt: now,
      })
      .run();

    db.insert(serverActivity)
      .values({
        serverId: id,
        action: input.autoStart ? "provision+start" : "provision",
        actor: "web-ui",
        detail: `${agentRes.detail} (${flavor} ${version}, port ${allocation.hostPort})${startWarning ? ` · ${startWarning}` : ""}`,
        createdAt: now,
      })
      .run();

    if (catalog.appid !== null) {
      const existingMeta = db
        .select()
        .from(userGameMeta)
        .where(eq(userGameMeta.appid, catalog.appid))
        .get();
      const noteLine = `[Squad Deck Server] ${input.name}${publicAddr ? ` — ${publicAddr}:${allocation.hostPort}` : ` (port ${allocation.hostPort})`}`;
      const mergedNotes = existingMeta?.notes
        ? existingMeta.notes.includes(noteLine)
          ? existingMeta.notes
          : `${noteLine}\n${existingMeta.notes}`
        : noteLine;

      db.insert(userGameMeta)
        .values({
          appid: catalog.appid,
          status: existingMeta?.status ?? "installed",
          sessionLength: existingMeta?.sessionLength ?? null,
          notes: mergedNotes,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: userGameMeta.appid,
          set: { notes: mergedNotes, updatedAt: now },
        })
        .run();
    }

    invalidateLibraryCache();
    return NextResponse.json(
      {
        id,
        hostPort: allocation.hostPort,
        companionPort: allocation.companionPort,
        extraPorts: allocation.extraPorts,
        status: finalStatus,
        mode: agentRes.mode,
        warning: startWarning,
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create server" },
      { status: 500 }
    );
  }
}
