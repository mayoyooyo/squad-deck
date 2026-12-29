import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { hostedServers } from "@/db/schema";
import { getServerLogsFromAgent } from "@/lib/servers/agent-client";
import { requireAdminAuth } from "@/lib/auth";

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

  const { searchParams } = new URL(req.url);
  const tail = Number(searchParams.get("tail") || "150");
  const result = await getServerLogsFromAgent(id, Number.isFinite(tail) ? tail : 150);

  if (!result.ok) {
    return NextResponse.json({ error: result.detail || "Failed to fetch logs" }, { status: 502 });
  }

  return NextResponse.json({
    id: server.id,
    name: server.name,
    mode: result.mode,
    lines: result.lines,
  });
}
