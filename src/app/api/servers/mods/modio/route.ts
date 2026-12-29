import { NextResponse } from "next/server";
import { z } from "zod";

const BodySchema = z.object({
  apiKey: z.string().trim().min(8),
  apiUrl: z.string().trim().url().optional(),
  query: z.string().trim().max(80).optional(),
});

const GAME_ID_CACHE = new Map<string, number>();

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = BodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please enter a valid MODIO_API_KEY first." },
        { status: 400 }
      );
    }

    const { apiKey, query } = parsed.data;
    const baseUrl = (parsed.data.apiUrl || "https://api.mod.io/v1").replace(/\/+$/, "");

    // Resolve Core Keeper game_id dynamically
    let gameId = GAME_ID_CACHE.get(baseUrl);
    if (!gameId) {
      const gr = await fetch(
        `${baseUrl}/games?api_key=${encodeURIComponent(apiKey)}&name_id=corekeeper`,
        { signal: AbortSignal.timeout(8000) }
      );
      if (!gr.ok) {
        return NextResponse.json(
          { error: `mod.io returned HTTP ${gr.status} — check MODIO_API_KEY and MODIO_API_URL.` },
          { status: 502 }
        );
      }
      const gd = (await gr.json()) as { data?: Array<{ id: number }> };
      gameId = gd.data?.[0]?.id;
      if (!gameId) {
        return NextResponse.json(
          { error: "Could not find Core Keeper on mod.io." },
          { status: 404 }
        );
      }
      GAME_ID_CACHE.set(baseUrl, gameId);
    }

    const qParam = query ? `&q=${encodeURIComponent(query)}` : "";
    const mr = await fetch(
      `${baseUrl}/games/${gameId}/mods?api_key=${encodeURIComponent(apiKey)}&_sort=-downloads_total&_limit=24${qParam}`,
      { signal: AbortSignal.timeout(9000) }
    );
    if (!mr.ok) {
      return NextResponse.json(
        { error: `mod.io mods fetch failed (HTTP ${mr.status}).` },
        { status: 502 }
      );
    }
    const md = (await mr.json()) as {
      data?: Array<{
        id: number;
        name: string;
        name_id: string;
        summary?: string;
        profile_url?: string;
        stats?: { downloads_total?: number };
        modfile?: { version?: string | null };
      }>;
    };

    const mods = (md.data || []).map((m) => ({
      id: m.id,
      slug: m.name_id,
      name: m.name,
      summary: m.summary || "",
      version: m.modfile?.version || "latest",
      downloads: m.stats?.downloads_total || 0,
      url: m.profile_url || `https://mod.io/g/corekeeper/m/${m.name_id}`,
    }));

    return NextResponse.json({ ok: true, gameId, mods });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to fetch mod.io mods" },
      { status: 500 }
    );
  }
}
