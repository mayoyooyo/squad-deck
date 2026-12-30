import { NextResponse } from "next/server";
import { db } from "@/db";
import { customTemplates, games, hostedServers } from "@/db/schema";
import {
  allocateServerPorts,
  customTemplateToCatalogEntry,
  SERVER_CATALOG,
  type AllocatedPortMapping,
} from "@/lib/servers/catalog";
import { getRuntimeSettings } from "@/lib/settings";
import { isLiveAgentConfigured } from "@/lib/servers/agent-client";
import { isAdminAuthRequired, isAdminPinConfigured, isRequestAdminAuthenticated } from "@/lib/auth";
import { isPublicAddress, safeJsonParse } from "@/lib/utils";

export async function GET(req: Request) {
  try {
    const ownedRows = db
      .select({ appid: games.appid, copyCount: games.copyCount, name: games.name })
      .from(games)
      .all();
    const ownedMap = new Map(ownedRows.map((g) => [g.appid, g]));

    const provisionedRows = db.select().from(hostedServers).all();
    const provisionedByCatalog = new Map<string, number>();
    let allocatedRamMb = 0;
    let runningRamMb = 0;

    const existingPorts = provisionedRows.map((s) => {
      provisionedByCatalog.set(
        s.catalogId,
        (provisionedByCatalog.get(s.catalogId) ?? 0) + 1
      );
      allocatedRamMb += s.ramLimitMb;
      if (s.status === "online" || s.status === "booting") {
        runningRamMb += s.ramLimitMb;
      }
      return {
        hostPort: s.hostPort,
        companionPort: s.companionPort,
        extraPorts: safeJsonParse<AllocatedPortMapping[]>(s.extraPortsJson, []),
      };
    });

    const customRows = db.select().from(customTemplates).all();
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

    const runtime = getRuntimeSettings();
    return NextResponse.json(
      {
        catalog,
        agentMode: isLiveAgentConfigured() ? "live_agent" : "local_preview",
        auth: {
          pinConfigured: isAdminPinConfigured(),
          authRequired: isAdminAuthRequired(),
          authenticated: isRequestAdminAuthenticated(req),
        },
        hostBudget: {
          hostRamMb: runtime.hostRamMb,
          hostRamReserveMb: runtime.hostRamReserveMb,
          usableRamMb: Math.max(0, runtime.hostRamMb - runtime.hostRamReserveMb),
          allocatedRamMb,
          runningRamMb,
        },
        defaults: {
          publicAddr: isPublicAddress(runtime.defaultPublicAddr) ? runtime.defaultPublicAddr.trim() : "",
        },
      },
      { headers: { "Cache-Control": "private, max-age=60" } }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load catalog" },
      { status: 500 }
    );
  }
}
