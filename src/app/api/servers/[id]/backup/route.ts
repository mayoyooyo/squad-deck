import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { hostedServers, serverActivity } from "@/db/schema";
import {
  createServerBackupOnAgent,
  listServerBackupsOnAgent,
} from "@/lib/servers/agent-client";
import { requireAdminAuth } from "@/lib/auth";
import { safeJsonParse } from "@/lib/utils";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authError = requireAdminAuth(req);
  if (authError) return authError;

  const { id } = await context.params;
  const server = db
    .select({ id: hostedServers.id, name: hostedServers.name })
    .from(hostedServers)
    .where(eq(hostedServers.id, id))
    .get();

  if (!server) {
    return NextResponse.json({ error: "Server not found" }, { status: 404 });
  }

  const result = await listServerBackupsOnAgent(id);
  if (!result.ok) {
    return NextResponse.json({ error: result.detail || "Failed to list backups" }, { status: 502 });
  }

  return NextResponse.json({
    id: server.id,
    name: server.name,
    mode: result.mode,
    backups: result.backups,
    detail: result.detail,
  });
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authError = requireAdminAuth(req);
  if (authError) return authError;

  const { id } = await context.params;
  const server = db
    .select()
    .from(hostedServers)
    .where(eq(hostedServers.id, id))
    .get();

  if (!server) {
    return NextResponse.json({ error: "Server not found" }, { status: 404 });
  }

  const cfg = safeJsonParse<Record<string, string>>(server.configJson, {});
  const keepCount = Math.min(30, Math.max(1, Number(cfg.backupKeep || 7) || 7));

  const result = await createServerBackupOnAgent(id, keepCount);
  if (!result.ok) {
    return NextResponse.json({ error: result.detail }, { status: 502 });
  }

  db.insert(serverActivity)
    .values({
      serverId: id,
      action: "backup",
      actor: "web-ui",
      detail: result.detail,
      createdAt: Date.now(),
    })
    .run();

  return NextResponse.json({
    ok: true,
    mode: result.mode,
    backup: result.backup,
    detail: result.detail,
  });
}
