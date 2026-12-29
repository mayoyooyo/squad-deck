import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { hostedServers } from "@/db/schema";
import { requireAdminAuth } from "@/lib/auth";
import {
  getServerLogsFromAgent,
  isLiveAgentConfigured,
} from "@/lib/servers/agent-client";
import { APP_CONFIG } from "@/lib/config";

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
  if (!server) return NextResponse.json({ error: "Server not found" }, { status: 404 });

  // Proxy live SSE stream from game-dock when configured; emit single snapshot in Local Preview
  if (isLiveAgentConfigured()) {
    const base = APP_CONFIG.GAME_DOCK_AGENT_URL.replace(/\/+$/, "");
    const headers: Record<string, string> = {};
    if (APP_CONFIG.GAME_DOCK_AGENT_TOKEN) {
      headers.Authorization = `Bearer ${APP_CONFIG.GAME_DOCK_AGENT_TOKEN}`;
    }
    try {
      const upstream = await fetch(
        `${base}/api/servers/${encodeURIComponent(id)}/logs/stream`,
        { headers, signal: req.signal }
      );
      if (upstream.ok && upstream.body) {
        return new Response(upstream.body, {
          status: 200,
          headers: {
            "Content-Type": "text/event-stream",
            "Cache-Control": "no-cache, no-transform",
            Connection: "keep-alive",
          },
        });
      }
    } catch {
      // fall through to snapshot event
    }
  }

  const snap = await getServerLogsFromAgent(id, 150);
  const payload = `data: ${JSON.stringify({ lines: snap.lines, mode: snap.mode })}\n\n`;
  return new Response(payload, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
    },
  });
}
