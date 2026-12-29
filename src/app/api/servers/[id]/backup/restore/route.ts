import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { hostedServers, serverActivity } from "@/db/schema";
import { restoreServerBackupOnAgent } from "@/lib/servers/agent-client";
import { requireAdminAuth } from "@/lib/auth";

const RestoreSchema = z.object({
  filename: z
    .string()
    .trim()
    .regex(/^[a-z0-9][a-z0-9-]*-\d{4}-\d{2}-\d{2}T[\d-]+Z\.tar\.gz$/, "Invalid backup filename"),
});

export async function POST(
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

  const body = await req.json().catch(() => ({}));
  const parsed = RestoreSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid backup filename" },
      { status: 400 }
    );
  }

  const result = await restoreServerBackupOnAgent(id, parsed.data.filename);
  if (!result.ok) {
    return NextResponse.json({ error: result.detail }, { status: 502 });
  }

  db.insert(serverActivity)
    .values({
      serverId: id,
      action: "restore",
      actor: "web-ui",
      detail: result.detail,
      createdAt: Date.now(),
    })
    .run();

  return NextResponse.json({
    ok: true,
    mode: result.mode,
    detail: result.detail,
  });
}
