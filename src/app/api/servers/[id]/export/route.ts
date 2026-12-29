import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { hostedServers } from "@/db/schema";
import { requireAdminAuth } from "@/lib/auth";
import type { ServerConfigData } from "@/lib/servers/catalog";
import { safeJsonParse } from "@/lib/utils";

/**
 * Exports a non-secret portable JSON blueprint of a provisioned server
 * (passwords and secrets are intentionally stripped).
 */
export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authError = requireAdminAuth(req);
  if (authError) return authError;

  const { id } = await context.params;
  const row = db
    .select()
    .from(hostedServers)
    .where(eq(hostedServers.id, id))
    .get();
  if (!row) return NextResponse.json({ error: "Server not found" }, { status: 404 });

  const cfg = safeJsonParse<ServerConfigData>(row.configJson, {});
  const { password: _omitPassword, ...safeConfig } = cfg;

  const payload = {
    format: "squad-deck-server-v1",
    exportedAt: new Date().toISOString(),
    server: {
      catalogId: row.catalogId,
      name: row.name,
      flavor: row.flavor,
      version: row.version,
      ramLimitMb: row.ramLimitMb,
      cpuLimit: row.cpuLimit,
      idleTimeoutMinutes: row.idleTimeoutMinutes,
      maxPlayers: row.maxPlayers,
      mods: safeJsonParse<string[]>(row.modsJson, []),
      config: safeConfig,
    },
  };

  return new Response(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="${row.id}-config.json"`,
    },
  });
}
