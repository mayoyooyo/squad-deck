import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  customTemplates,
  games,
  hostedServers,
  serverActivity,
} from "@/db/schema";
import { requireAdminAuth } from "@/lib/auth";
import {
  getOverviewFromAgent,
  isLiveAgentConfigured,
  type AgentHealth,
} from "@/lib/servers/agent-client";
import {
  allocateServerPorts,
  buildSteamConnectUrl,
  customTemplateToCatalogEntry,
  generateDockerComposeSnippet,
  generateFullStackCompose,
  getCatalogById,
  SERVER_CATALOG,
  type AllocatedPortMapping,
  type ProvisionedServerSummary,
  type ServerCatalogEntry,
  type ServerConfigData,
} from "@/lib/servers/catalog";
import { getRuntimeSettings } from "@/lib/settings";
import { isPublicAddress, safeJsonParse } from "@/lib/utils";

export async function GET(req: Request) {
  const authError = requireAdminAuth(req);
  if (authError) return authError;

  try {
    const runtime = getRuntimeSettings();
    const liveAgent = isLiveAgentConfigured();

    // Fetch single cached snapshot from game-dock sidecar (5s cache, one docker stats call)
    const overview = await getOverviewFromAgent();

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

    const ownedRows = db
      .select({ appid: games.appid, copyCount: games.copyCount, name: games.name })
      .from(games)
      .all();
    const ownedMap = new Map(ownedRows.map((g) => [g.appid, g]));

    const customRows = db.select().from(customTemplates).all();
    const customMap = new Map(
      customRows.map((c) => [c.id, customTemplateToCatalogEntry(c)])
    );

    const provisionedByCatalog = new Map<string, number>();
    const existingPorts = rows.map((s) => {
      provisionedByCatalog.set(
        s.catalogId,
        (provisionedByCatalog.get(s.catalogId) ?? 0) + 1
      );
      return {
        hostPort: s.hostPort,
        companionPort: s.companionPort,
        extraPorts: safeJsonParse<AllocatedPortMapping[]>(s.extraPortsJson, []),
      };
    });

    const combinedCatalog = [
      ...SERVER_CATALOG,
      ...customRows.map(customTemplateToCatalogEntry),
    ];

    const catalog = combinedCatalog.map((entry) => {
      const owned = entry.appid !== null ? ownedMap.get(entry.appid) : undefined;
      const suggested = allocateServerPorts(entry, existingPorts);
      return {
        ...entry,
        ownedInLibrary: Boolean(owned),
        copyCount: owned?.copyCount ?? 0,
        provisionedCount: provisionedByCatalog.get(entry.id) ?? 0,
        suggestedPort: suggested.hostPort,
        suggestedCompanionPort: suggested.companionPort,
        suggestedExtraPorts: suggested.extraPorts,
      };
    });

    const stackEntries: Array<{
      server: ProvisionedServerSummary;
      catalog: ServerCatalogEntry;
    }> = [];

    let allocatedRamMb = 0;
    let runningReservedRamMb = 0;
    let runningActualRamMb = 0;

    const servers = rows.map((row) => {
      const live = overview.ok ? overview.servers[row.id] : undefined;
      const effectiveStatus = live?.status ?? row.status;
      const effectivePlayers = live?.playerCount ?? row.playerCount;
      const effectivePinAwake = live ? live.pinAwake : Boolean(row.pinAwake);

      // Keep DB status & player count synced with live sidecar snapshot
      if (
        live &&
        (live.status !== row.status || live.playerCount !== row.playerCount)
      ) {
        db.update(hostedServers)
          .set({
            status: live.status,
            playerCount: live.playerCount,
          })
          .where(eq(hostedServers.id, row.id))
          .run();
      }

      const catalogEntry = getCatalogById(row.catalogId) ?? customMap.get(row.catalogId);
      const mods = safeJsonParse<string[]>(row.modsJson, []);
      const config = safeJsonParse<ServerConfigData>(row.configJson, {});
      const extraPorts = safeJsonParse<AllocatedPortMapping[]>(row.extraPortsJson, []);

      allocatedRamMb += row.ramLimitMb;
      if (effectiveStatus === "online" || effectiveStatus === "booting") {
        runningReservedRamMb += row.ramLimitMb;
        runningActualRamMb += live?.stats?.memUsageMb ?? 0;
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

      const composeSnippet = catalogEntry
        ? generateDockerComposeSnippet(summary, catalogEntry)
        : "";

      if (catalogEntry) {
        stackEntries.push({ server: summary, catalog: catalogEntry });
      }

      const { password, ...safeConfig } = config;
      const publicAddr = isPublicAddress(row.publicAddr) ? row.publicAddr.trim() : "";

      return {
        id: row.id,
        catalogId: row.catalogId,
        appid: row.appid,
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
        pinAwake: effectivePinAwake,
        status: effectiveStatus,
        playerCount: effectivePlayers,
        maxPlayers: row.maxPlayers,
        mods,
        config: safeConfig,
        hasPassword: Boolean(password),
        publicAddr,
        companionUrl: row.companionUrl,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
        catalogName: catalogEntry?.name ?? row.catalogId,
        companionLabel: catalogEntry?.companionLabel ?? null,
        steamConnectUrls: {
          public: publicAddr ? buildSteamConnectUrl(catalogEntry, publicAddr, row.hostPort) : null,
        },
        quickCommands: catalogEntry?.quickCommands ?? [],
        composeSnippet,
        // Live snapshot fields from game-dock /api/overview
        stats: live?.stats ?? null,
        gameId: live?.gameId ?? null,
        autoSleepRemainingSec: live?.autoSleepRemainingSec ?? null,
        crash: live?.crash ?? null,
        lastBackupAt: live?.lastBackupAt ?? null,
      };
    });

    const host = overview.host;
    const hostRamMb = host?.hostRamMb ?? runtime.hostRamMb;
    const hostRamReserveMb = runtime.hostRamReserveMb;
    const availableRamMb =
      host?.availableRamMb ?? Math.max(0, hostRamMb - runningReservedRamMb);
    const hostUsedRamMb = host?.usedRamMb ?? Math.max(0, hostRamMb - availableRamMb);
    const swapTotalMb = host?.swapTotalMb ?? 0;
    const swapUsedMb = host?.swapUsedMb ?? 0;
    const freeDiskMb = host?.freeDiskMb ?? null;
    const usableRamMb = Math.max(0, hostRamMb - hostRamReserveMb);

    const agentHealth: AgentHealth = {
      mode: liveAgent ? "live_agent" : "local_preview",
      reachable: liveAgent && overview.ok && Boolean(host),
      hostRamMb,
      hostRamReserveMb,
      availableRamMb,
      freeDiskMb,
      cpuCores: host?.cpuCores,
      dockerVersion: host?.dockerVersion ?? undefined,
    };

    return NextResponse.json({
      catalog,
      servers,
      activity,
      stackComposeSnippet: generateFullStackCompose(stackEntries),
      agentMode: liveAgent ? "live_agent" : "local_preview",
      agentHealth,
      hostBudget: {
        hostRamMb,
        hostRamReserveMb,
        hostUsedRamMb,
        availableRamMb,
        swapTotalMb,
        swapUsedMb,
        freeDiskMb,
        usableRamMb,
        allocatedRamMb,
        runningActualRamMb,
        runningReservedRamMb,
        runningRamMb: runningReservedRamMb,
      },
      defaults: {
        publicAddr: isPublicAddress(runtime.defaultPublicAddr) ? runtime.defaultPublicAddr.trim() : "",
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load server overview" },
      { status: 500 }
    );
  }
}
