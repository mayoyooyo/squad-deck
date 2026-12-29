import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { hostedServers, serverActivity } from "@/db/schema";
import { requireAdminAuth } from "@/lib/auth";
import {
  deleteServerBackupOnAgent,
  downloadServerBackupFromAgent,
} from "@/lib/servers/agent-client";
import { SAFE_BACKUP_FILENAME_RE } from "@/lib/servers/catalog";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string; filename: string }> }
) {
  const authError = requireAdminAuth(req);
  if (authError) return authError;

  const { id, filename } = await context.params;
  if (!SAFE_BACKUP_FILENAME_RE.test(filename)) {
    return NextResponse.json({ error: "Invalid backup filename" }, { status: 400 });
  }

  const server = db
    .select({ id: hostedServers.id })
    .from(hostedServers)
    .where(eq(hostedServers.id, id))
    .get();
  if (!server) {
    return NextResponse.json({ error: "Server not found" }, { status: 404 });
  }

  const result = await downloadServerBackupFromAgent(id, filename);
  if (!result.ok || !result.body) {
    return NextResponse.json(
      { error: result.error || "Failed to download backup" },
      { status: result.status === 404 ? 404 : 502 }
    );
  }

  return new Response(result.body, {
    status: 200,
    headers: {
      "Content-Type": "application/gzip",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Content-Length": String(result.body.byteLength),
    },
  });
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string; filename: string }> }
) {
  const authError = requireAdminAuth(req);
  if (authError) return authError;

  const { id, filename } = await context.params;
  if (!SAFE_BACKUP_FILENAME_RE.test(filename)) {
    return NextResponse.json({ error: "Invalid backup filename" }, { status: 400 });
  }

  const server = db
    .select({ id: hostedServers.id })
    .from(hostedServers)
    .where(eq(hostedServers.id, id))
    .get();
  if (!server) {
    return NextResponse.json({ error: "Server not found" }, { status: 404 });
  }

  const result = await deleteServerBackupOnAgent(id, filename);
  if (!result.ok) {
    return NextResponse.json({ error: result.detail }, { status: 502 });
  }

  db.insert(serverActivity)
    .values({
      serverId: id,
      action: "backup-delete",
      actor: "web-ui",
      detail: result.detail,
      createdAt: Date.now(),
    })
    .run();

  return NextResponse.json({ ok: true, deleted: filename, detail: result.detail });
}
