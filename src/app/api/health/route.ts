import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { APP_CONFIG } from "@/lib/config";
import { getAgentHealth, isLiveAgentConfigured } from "@/lib/servers/agent-client";

const AGENT_HEALTH_CACHE_MS = 10_000;
let cachedAgent: { checkedAt: number; status: "disabled" | "ok" | "unreachable" } = {
  checkedAt: 0,
  status: "disabled",
};

export async function GET() {
  let dbOk = false;
  try {
    db.run(sql`SELECT 1`);
    dbOk = true;
  } catch {
    dbOk = false;
  }

  let agentStatus: "disabled" | "ok" | "unreachable" = "disabled";
  if (isLiveAgentConfigured()) {
    if (Date.now() - cachedAgent.checkedAt < AGENT_HEALTH_CACHE_MS) {
      agentStatus = cachedAgent.status;
    } else {
      const health = await getAgentHealth();
      agentStatus = health.reachable ? "ok" : "unreachable";
      cachedAgent = { checkedAt: Date.now(), status: agentStatus };
    }
  }

  return NextResponse.json(
    {
      ok: dbOk,
      name: APP_CONFIG.APP_NAME,
      version: APP_CONFIG.APP_VERSION,
      db: dbOk ? "ok" : "error",
      gameDock: agentStatus,
    },
    { status: dbOk ? 200 : 503 }
  );
}
