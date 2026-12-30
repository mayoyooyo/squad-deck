import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { hostedServers } from "@/db/schema";
import {
  checkRateLimit,
  createBoundedCache,
  getTrustedClientIp,
  singleflight,
} from "@/lib/security";

const GAME_ID_CACHE = createBoundedCache<string, string | null>({
  maxEntries: 100,
  ttlMs: 10_000,
});
const MAX_READ_BYTES = 256 * 1024;

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!/^[a-z0-9-]+$/.test(id)) {
    return NextResponse.json({ error: "Invalid server id" }, { status: 400 });
  }

  const rl = checkRateLimit("game-id", getTrustedClientIp(req), {
    limit: 30,
    windowMs: 60_000,
  });
  if (!rl.ok) {
    return NextResponse.json(
      { error: `Rate limit exceeded. Try again in ${rl.retryAfterSec}s.` },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  const exists = db
    .select({ id: hostedServers.id })
    .from(hostedServers)
    .where(eq(hostedServers.id, id))
    .get();
  if (!exists) {
    return NextResponse.json({ error: "Server not found" }, { status: 404 });
  }

  const agentUrl = (process.env.GAME_DOCK_AGENT_URL || "").replace(/\/+$/, "");
  const token = process.env.GAME_DOCK_AGENT_TOKEN || "";
  if (!agentUrl || !token) {
    return NextResponse.json({ ok: true, gameId: null });
  }

  const cached = GAME_ID_CACHE.get(id);
  if (cached !== undefined) {
    return NextResponse.json({ ok: true, gameId: cached });
  }

  const gameId = await singleflight(`game-id:${id}`, async () => {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4000);
      const res = await fetch(`${agentUrl}/api/servers/${id}/logs/stream`, {
        headers: { Authorization: `Bearer ${token}` },
        signal: controller.signal,
      });
      if (!res.ok || !res.body) {
        clearTimeout(timer);
        GAME_ID_CACHE.set(id, null);
        return null;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      let totalBytes = 0;
      try {
        while (totalBytes < MAX_READ_BYTES) {
          const { value, done } = await reader.read();
          if (done) break;
          totalBytes += value.byteLength;
          buf += decoder.decode(value, { stream: true });
          if (buf.includes("Started session with info:") && buf.includes("\n\n")) break;
          if (buf.includes("\n\n")) break;
        }
      } finally {
        clearTimeout(timer);
        controller.abort();
        await reader.cancel().catch(() => {});
      }

      const matches = Array.from(buf.matchAll(/Started session with info:\s*([A-Za-z0-9]{8,40})/g));
      const latest = matches.length > 0 ? matches[matches.length - 1][1] : null;
      GAME_ID_CACHE.set(id, latest);
      return latest;
    } catch {
      return null;
    }
  });

  return NextResponse.json({ ok: true, gameId });
}
