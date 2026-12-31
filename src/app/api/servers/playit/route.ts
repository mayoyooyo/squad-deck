import { NextResponse } from "next/server";
import { requireAdminAuth } from "@/lib/auth";
import { checkRateLimit, createBoundedCache, getTrustedClientIp } from "@/lib/security";
import {
  getPlayitStatusFromAgent,
  restartPlayitOnAgent,
} from "@/lib/servers/agent-client";
import type { PlayitStatus } from "@/lib/servers/playit";

const STATUS_CACHE = createBoundedCache<string, PlayitStatus>({
  maxEntries: 4,
  ttlMs: 5_000,
});

export async function GET(req: Request) {
  const authError = requireAdminAuth(req);
  if (authError) return authError;

  const rl = checkRateLimit("playit-status", getTrustedClientIp(req), {
    limit: 30,
    windowMs: 60_000,
  });
  if (!rl.ok) {
    return NextResponse.json(
      { error: `Rate limit exceeded. Try again in ${rl.retryAfterSec}s.` },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  const forceRefresh = new URL(req.url).searchParams.get("refresh") === "1";
  if (!forceRefresh) {
    const cached = STATUS_CACHE.get("status");
    if (cached) {
      return NextResponse.json(cached, {
        headers: { "Cache-Control": "no-store" },
      });
    }
  }

  const status = await getPlayitStatusFromAgent();
  STATUS_CACHE.set("status", status);
  return NextResponse.json(status, {
    headers: { "Cache-Control": "no-store" },
  });
}

export async function POST(req: Request) {
  const authError = requireAdminAuth(req);
  if (authError) return authError;

  const rl = checkRateLimit("playit-restart", getTrustedClientIp(req), {
    limit: 5,
    windowMs: 60_000,
  });
  if (!rl.ok) {
    return NextResponse.json(
      { error: `Rate limit exceeded. Try again in ${rl.retryAfterSec}s.` },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  const result = await restartPlayitOnAgent();
  STATUS_CACHE.clear();
  if (!result.ok) {
    return NextResponse.json({ ok: false, error: result.detail }, { status: 502 });
  }
  return NextResponse.json({ ok: true, message: result.detail });
}
