import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminAuth } from "@/lib/auth";
import {
  checkRateLimit,
  getTrustedClientIp,
  readResponseTextWithLimit,
} from "@/lib/security";
import {
  extractWorkshopIdsFromHtml,
  isAllowedWorkshopUrl,
} from "@/lib/servers/workshop";

const MAX_WORKSHOP_HTML_BYTES = 2 * 1024 * 1024;

const ParseSchema = z.object({
  url: z.string().trim().url().max(500),
});

export async function POST(req: Request) {
  const authError = requireAdminAuth(req);
  if (authError) return authError;

  const rl = checkRateLimit("workshop-parse", getTrustedClientIp(req), {
    limit: 15,
    windowMs: 60_000,
  });
  if (!rl.ok) {
    return NextResponse.json(
      { error: `Rate limit exceeded. Try again in ${rl.retryAfterSec}s.` },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = ParseSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Please provide a valid URL." }, { status: 400 });
  }

  const check = isAllowedWorkshopUrl(parsed.data.url);
  if (!check.ok) {
    return NextResponse.json({ error: check.error }, { status: 400 });
  }

  try {
    const res = await fetch(check.url.toString(), {
      headers: { "User-Agent": "SquadDeck/2.5.1 (+self-hosted)" },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      return NextResponse.json(
        { error: `Steam Workshop returned HTTP ${res.status}.` },
        { status: 502 }
      );
    }
    const html = await readResponseTextWithLimit(res, MAX_WORKSHOP_HTML_BYTES);
    const ids = extractWorkshopIdsFromHtml(html, check.collectionId);
    return NextResponse.json({
      collectionId: check.collectionId,
      ids,
      count: ids.length,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to fetch Workshop collection." },
      { status: 502 }
    );
  }
}
