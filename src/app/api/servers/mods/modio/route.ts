import { NextResponse } from "next/server";
import { z } from "zod";

const BodySchema = z.object({
  apiKey: z.string().trim().min(8),
  apiUrl: z.string().trim().url().optional(),
  query: z.string().trim().max(80).optional(),
  page: z.number().int().min(1).optional(),
  sort: z.enum(["downloads", "rating", "updated", "newest"]).optional(),
});

const SORT_MAP: Record<string, string> = {
  downloads: "-downloads_total",
  rating: "-rating",
  updated: "-date_updated",
  newest: "-date_live",
};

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
    const page = parsed.data.page ?? 1;
    const limit = 24;
    const offset = (page - 1) * limit;
    const sortParam = SORT_MAP[parsed.data.sort || "downloads"] || "-downloads_total";
    const baseUrl = (parsed.data.apiUrl || "https://api.mod.io/v1").replace(/\/+$/, "");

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
      `${baseUrl}/games/${gameId}/mods?api_key=${encodeURIComponent(
        apiKey
      )}&_sort=${sortParam}&_limit=${limit}&_offset=${offset}${qParam}`,
      { signal: AbortSignal.timeout(10000) }
    );
    if (!mr.ok) {
      return NextResponse.json(
        { error: `mod.io mods fetch failed (HTTP ${mr.status}).` },
        { status: 502 }
      );
    }
    const md = (await mr.json()) as {
      result_total?: number;
      data?: Array<{
        id: number;
        name: string;
        name_id: string;
        summary?: string;
        profile_url?: string;
        status?: number;
        dependencies?: boolean;
        logo?: { thumb_320x180?: string; original?: string };
        tags?: Array<{ name?: string }>;
        stats?: { downloads_total?: number; ratings_percentage_positive?: number };
        modfile?: { version?: string | null; download?: { binary_url?: string } } | null;
      }>;
    };

    const total = md.result_total ?? 0;
    const mods = (md.data || [])
      .filter((m) => m.status === 1 && m.modfile && (m.modfile.version || m.modfile.download?.binary_url))
      .map((m) => {
        const tagNames = (m.tags || []).map((t) => (t.name || "").trim()).filter(Boolean);
        const text = `${m.name} ${m.summary || ""} ${tagNames.join(" ")}`.toLowerCase();
        const needsCoreLib = /core\s*lib/.test(text) && m.name_id !== "core-lib";
        const maybeClientOnly =
          /\b(client[- ]?only|ui only|texture|retexture|skin|shader|sound|music|hud)\b/.test(text) &&
          !/server/.test(text);
        return {
          id: m.id,
          slug: m.name_id,
          name: m.name,
          summary: m.summary || "",
          image: m.logo?.thumb_320x180 || m.logo?.original || null,
          version: m.modfile?.version || "latest",
          downloads: m.stats?.downloads_total || 0,
          ratingPct: m.stats?.ratings_percentage_positive ?? null,
          tags: tagNames.slice(0, 4),
          hasDependencies: Boolean(m.dependencies),
          needsCoreLib,
          maybeClientOnly,
          url: m.profile_url || `https://mod.io/g/corekeeper/m/${m.name_id}`,
        };
      });

    return NextResponse.json({
      ok: true,
      gameId,
      total,
      page,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      mods,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to fetch mod.io mods" },
      { status: 500 }
    );
  }
}
