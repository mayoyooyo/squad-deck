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
  getServerStatusFromAgent,
  isLiveAgentConfigured,
} from "@/lib/servers/agent-client";
import { invalidateLibraryCache } from "@/lib/cache";
import { safeJsonParse } from "@/lib/utils";

let lastStatusSyncAt = 0;
const STATUS_SYNC_TTL_MS = 10_000;

/**
 * Friend-safe status feed: syncs live status from game-dock (10s TTL) so Auto-Sleep
 * shutdowns show up immediately, and NEVER exposes passwords, RCON secrets, or Compose YAML.
 */
export async function GET(req: Request) {
  try {
    const rows = db
      .select()
      .from(hostedServers)
      .orderBy(desc(hostedServers.status), desc(hostedServers.updatedAt))
      .all();

    const liveAgent = isLiveAgentConfigured();
    const liveMap = new Map<
      string,
      { status?: "online" | "booting" | "sleeping" | "stopped"; playerCount?: number }
    >();

    if (liveAgent && rows.length > 0 && Date.now() - lastStatusSyncAt > STATUS_SYNC_TTL_MS) {
      lastStatusSyncAt = Date.now();
      let changed = false;
      await Promise.all(
        rows.map(async (row) => {
          const st = await getServerStatusFromAgent(row.id);
          if (st.ok && st.status) {
            liveMap.set(row.id, st);
            if (
              st.status !== row.status ||
              (st.playerCount !== undefined && st.playerCount !== row.playerCount)
            ) {
              db.update(hostedServers)
                .set({
                  status: st.status,
                  playerCount: st.playerCount ?? row.playerCount,
                })
                .where(eq(hostedServers.id, row.id))
                .run();
              changed = true;
            }
          }
        })
      );
      if (changed) invalidateLibraryCache();
    }

    const customMap = new Map(
      db
        .select()
        .from(customTemplates)
        .all()
        .map((c) => [c.id, customTemplateToCatalogEntry(c)])
    );

    const servers = rows.map((row) => {
      const live = liveMap.get(row.id);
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
        status: live?.status ?? row.status,
        playerCount: live?.playerCount ?? row.playerCount,
        maxPlayers: row.maxPlayers,
        idleTimeoutMinutes: row.idleTimeoutMinutes,
        pinAwake: Boolean(row.pinAwake),
        hostPort: row.hostPort,
        protocol: row.protocol,
        lanIp: row.lanIp,
        tailscaleIp: row.tailscaleIp,
        publicAddr: row.publicAddr,
        companionPort: row.companionPort,
        companionLabel: catalog?.companionLabel ?? null,
        steamConnectUrls: {
          tailscale: buildSteamConnectUrl(catalog, row.tailscaleIp, row.hostPort),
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
