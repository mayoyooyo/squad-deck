import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { customTemplates, hostedServers } from "@/db/schema";
import {
  buildSteamConnectUrl,
  customTemplateToCatalogEntry,
  getCatalogById,
  type ServerConfigData,
} from "@/lib/servers/catalog";
import {
  isFriendPinConfigured,
  isRequestAdminAuthenticated,
  isRequestFriendWakeAllowed,
} from "@/lib/auth";
import {
  getOverviewFromAgent,
  isLiveAgentConfigured,
  type AgentOverview,
} from "@/lib/servers/agent-client";
import { invalidateLibraryCache } from "@/lib/cache";
import { safeJsonParse } from "@/lib/utils";

const STATUS_OVERVIEW_TTL_MS = 5_000;
const g = globalThis as typeof globalThis & {
  __squadDeckStatusOverview?: { at: number; data: AgentOverview };
};

/**
 * Friend-safe status feed: reads a single cached overview snapshot from game-dock
 * (5s TTL, zero per-server A2S probe loops!) and NEVER exposes passwords, RCON secrets,
 * or Compose YAML.
 */
export async function GET(req: Request) {
  try {
    const rows = db
      .select()
      .from(hostedServers)
      .orderBy(desc(hostedServers.status), desc(hostedServers.updatedAt))
      .all();

    const liveAgent = isLiveAgentConfigured();
    let overview: AgentOverview | null = null;

    if (liveAgent && rows.length > 0) {
      const now = Date.now();
      if (
        g.__squadDeckStatusOverview &&
        now - g.__squadDeckStatusOverview.at < STATUS_OVERVIEW_TTL_MS
      ) {
        overview = g.__squadDeckStatusOverview.data;
      } else {
        try {
          const fresh = await getOverviewFromAgent();
          if (fresh && fresh.ok) {
            overview = fresh;
            g.__squadDeckStatusOverview = { at: now, data: fresh };

            let changed = false;
            for (const row of rows) {
              const snap = fresh.servers?.[row.id];
              if (!snap) continue;
              const nextStatus = snap.status;
              const nextPlayers =
                typeof snap.playerCount === "number" ? snap.playerCount : row.playerCount;
              if (nextStatus !== row.status || nextPlayers !== row.playerCount) {
                db.update(hostedServers)
                  .set({ status: nextStatus, playerCount: nextPlayers })
                  .where(eq(hostedServers.id, row.id))
                  .run();
                changed = true;
              }
            }
            if (changed) invalidateLibraryCache();
          }
        } catch {
          // Gracefully fall back to cached overview or DB status
          overview = g.__squadDeckStatusOverview?.data ?? null;
        }
      }
    }

    const customMap = new Map(
      db
        .select()
        .from(customTemplates)
        .all()
        .map((c) => [c.id, customTemplateToCatalogEntry(c)])
    );

    const servers = rows.map((row) => {
      const snap = overview?.servers?.[row.id];
      const catalog = getCatalogById(row.catalogId) ?? customMap.get(row.catalogId);
      const cfg = safeJsonParse<ServerConfigData>(row.configJson, {});
      const mods = safeJsonParse<string[]>(row.modsJson, []);

      return {
        id: row.id,
        name: row.name,
        catalogId: row.catalogId,
        catalogName: catalog?.name ?? row.catalogId,
        flavor: row.flavor,
        version: row.version,
        status: snap?.status ?? row.status,
        playerCount:
          typeof snap?.playerCount === "number" ? snap.playerCount : row.playerCount,
        maxPlayers: row.maxPlayers,
        idleTimeoutMinutes: snap?.idleTimeoutMinutes ?? row.idleTimeoutMinutes,
        pinAwake: snap?.pinAwake ?? Boolean(row.pinAwake),
        gameId: snap?.gameId ?? null,
        autoSleepRemainingSec:
          typeof snap?.autoSleepRemainingSec === "number"
            ? snap.autoSleepRemainingSec
            : null,
        hostPort: row.hostPort,
        protocol: row.protocol,
        lanIp: row.lanIp,
        publicAddr: row.publicAddr,
        companionPort: row.companionPort,
        companionLabel: catalog?.companionLabel ?? null,
        steamConnectUrls: {
          lan: buildSteamConnectUrl(catalog, row.lanIp, row.hostPort),
          public: buildSteamConnectUrl(catalog, row.publicAddr, row.hostPort),
        },
        mods,
        joinPackUrl: cfg.joinPackUrl || "",
        motd: cfg.motd || "",
        hasPassword: Boolean(cfg.password),
      };
    });

    return NextResponse.json({
      servers,
      agentMode: liveAgent ? "live_agent" : "local_preview",
      friendPinConfigured: isFriendPinConfigured(),
      canWake: isRequestFriendWakeAllowed(req),
      isAdmin: isRequestAdminAuthenticated(req),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load status" },
      { status: 500 }
    );
  }
}
