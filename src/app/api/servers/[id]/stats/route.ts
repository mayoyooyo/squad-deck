import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { hostedServers } from "@/db/schema";
import { requireAdminAuth } from "@/lib/auth";
import { getServerStatsFromAgent } from "@/lib/servers/agent-client";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authError = requireAdminAuth(req);
  if (authError) return authError;

  const { id } = await context.params;
  const server = db
    .select({ id: hostedServers.id })
    .from(hostedServers)
    .where(eq(hostedServers.id, id))
    .get();
  if (!server) {
    return NextResponse.json({ error: "Server not found" }, { status: 404 });
  }

  const res = await getServerStatsFromAgent(id);
  return NextResponse.json({
    id,
    mode: res.mode,
    stats: res.stats,
  });
}
