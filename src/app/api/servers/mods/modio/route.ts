import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminAuth } from "@/lib/auth";
import {
  assertAllowedHttpsUrl,
  checkRateLimit,
  createBoundedCache,
  getTrustedClientIp,
} from "@/lib/security";

const BodySchema = z.object({
  apiKey: z.string().trim().min(8),
  apiUrl: z.string().trim().url().optional(),
  query: z.string().trim().max(80).optional(),
  page: z.number().int().min(1).optional(),
  sort: z.enum(["downloads", "rating", "updated", "newest"]).optional(),
  gameVersion: z.string().trim().max(40).optional(),
  sideFilter: z.enum(["all", "server", "both", "hide-client"]).optional(),
  versionFilter: z.enum(["all", "compatible"]).optional(),
});

const SORT_MAP: Record<string, string> = {
  downloads: "-downloads_total",
  rating: "-rating",
  updated: "-date_updated",
  newest: "-date_live",
};

const GAME_ID_CACHE = createBoundedCache<string, number>({
  maxEntries: 100,
  ttlMs: 6 * 60 * 60 * 1000,
});

type ModSide = "server-ready" | "both" | "client-only" | "unknown";
type VersionMatch = "compatible" | "outdated" | "unknown";

interface RawMod {
  id: number;
  name: string;
  name_id: string;
  summary?: string;
  description_plaintext?: string;
  profile_url?: string;
  status?: number;
  dependencies?: boolean;
  date_updated?: number;
  logo?: { thumb_320x180?: string; original?: string };
  tags?: Array<{ name?: string }>;
  stats?: {
    downloads_total?: number;
    subscribers_total?: number;
    ratings_percentage_positive?: number;
  };
  modfile?: {
    version?: string | null;
    date_updated?: number;
    changelog?: string | null;
    download?: { binary_url?: string };
  } | null;
}

// Core Keeper major release timestamps (UTC epoch seconds)
const CK_RELEASE_TS = {
  "1.0": Date.UTC(2024, 7, 27) / 1000, // Aug 27, 2024
  "1.1": Date.UTC(2025, 2, 10) / 1000, // Mar 10, 2025 (Bags & Blasts)
  "1.2": Date.UTC(2025, 9, 1) / 1000,  // Late 2025
  "1.3": Date.UTC(2026, 8, 1) / 1000,  // Late 2026
} as const;

function parseMajorMinor(input: string): string | null {
  const m = input.match(/\b([0-9]+\.[0-9]+)(?:\.[0-9]+)*/);
  return m ? m[1] : null;
}

function compareMajorMinor(a: string, b: string): number {
  const [aMaj, aMin] = a.split(".").map(Number);
  const [bMaj, bMin] = b.split(".").map(Number);
  if (aMaj !== bMaj) return aMaj - bMaj;
  return aMin - bMin;
}

function analyzeSide(m: RawMod, tagNames: string[]): {
  side: ModSide;
  sideLabel: string;
  sideReason: string;
  requiresCoreLib: boolean;
} {
  const lowerTags = tagNames.map((t) => t.toLowerCase()).join(" ");
  const text = `${m.name} ${m.summary || ""} ${m.description_plaintext || ""} ${lowerTags}`.toLowerCase();

  const requiresCoreLib =
    (/\bcore\s*lib\b|\bharmony\b/.test(text) && m.name_id !== "core-lib") ||
    /\bcorelib\b/.test(text);

  const explicitBoth =
    /\b(both sides?|server\s*(?:&|and|\+|\/)\s*client|client\s*(?:&|and|\+|\/)\s*server|install on (?:both|server and client))\b/.test(
      text
    );

  const explicitServerOnly =
    /\b(server[- ]?only|server[- ]?side|serverside|dedicated server only|host[- ]?only|no client required)\b/.test(
      text
    );

  const explicitClientOnly =
    /\b(client[- ]?only|client[- ]?side|clientside|ui only|hud only|visual only|cosmetic only|texture pack|retexture|resource pack|no server required|do not install on server)\b/.test(
      text
    );

  const shortText = `${m.name} ${m.summary || ""} ${lowerTags}`.toLowerCase();
  const clientVisualHint =
    /\b(texture|retexture|skin|shader|sound|audio|music|hud|cursor|tooltip|minimap|font|icon pack|portrait|translation|language|keybind|camera zoom|ui tweak|ui overhaul)\b/.test(
      shortText
    );

  const serverUtilityHint =
    /\b(corelib|core lib|library|framework|api|sdk|admin|backup|logger|discord|webhook|chat command|auto[- ]?restart|command|dedicated server|server tool|server utility|harmony)\b/.test(
      shortText
    ) ||
    m.name_id === "core-lib" ||
    m.name_id.includes("corelib") ||
    m.name_id.includes("harmony");

  const contentHint =
    /\b(item|weapon|armor|armour|tool|biome|boss|enemy|mob|npc|creature|recipe|craft|block|tile|object|furniture|plant|crop|world|dungeon|content|gameplay|mechanic|skill|talent|class|equipment|ore|food|pet|mount|fishing|mining|building|farming|combat|loot|drop|storage|chest|inventory|automation|conveyor|drill|teleport|waypoint|placement|stack size|backpack|bag)\b/.test(
      shortText
    );

  if (
    explicitClientOnly ||
    (clientVisualHint && !explicitServerOnly && !explicitBoth && !serverUtilityHint && !contentHint)
  ) {
    return {
      side: "client-only",
      sideLabel: "Client-Only",
      sideReason:
        "Explicit client-side/UI/texture/shader/audio mod — do NOT install on dedicated server.",
      requiresCoreLib,
    };
  }

  if (explicitServerOnly || (serverUtilityHint && !explicitBoth && !contentHint)) {
    return {
      side: "server-ready",
      sideLabel: "Server-Ready",
      sideReason:
        "Core/library/server utility mod — safe for dedicated server.",
      requiresCoreLib,
    };
  }

  if (explicitBoth || contentHint || Boolean(m.dependencies) || requiresCoreLib) {
    return {
      side: "both",
      sideLabel: "Server + Client",
      sideReason:
        "Adds gameplay/items/world content — install matching version on server AND all clients.",
      requiresCoreLib,
    };
  }

  return {
    side: "unknown",
    sideLabel: "Check Mod Page",
    sideReason: "Mod description does not specify server vs client requirements.",
    requiresCoreLib,
  };
}

function analyzeVersion(
  m: RawMod,
  tagNames: string[],
  targetGameVersion: string,
  updatedEpochSec: number | null
): {
  versionMatch: VersionMatch;
  detectedGameVersion: string | null;
  versionReason: string;
} {
  const targetMM = parseMajorMinor(targetGameVersion) || "1.3";
  const scanText = [
    m.name,
    m.summary || "",
    m.modfile?.changelog || "",
    (m.description_plaintext || "").slice(0, 1200),
  ].join(" \n ");

  let detected: string | null = null;

  // 1. Check explicit version tags first (e.g. "1.3", "1.2", "1.1", "1.0", "0.7")
  for (const t of tagNames) {
    const tm = t.trim().match(/^v?((?:0|1)\.\d+)(?:\.\d+)*$/i);
    if (tm) {
      if (!detected || compareMajorMinor(tm[1], detected) > 0) {
        detected = tm[1];
      }
    }
  }

  // 2. Scan explicit game version references in text / changelog
  if (!detected) {
    const patterns = [
      /(?:core\s*keeper|ck|game\s*version|for\s+version|compatible\s+with|tested\s+(?:on|with)|supports?|updated\s+(?:for|to)|patch|update)\s*(?:v|ver\.?)?\s*((?:0|1)\.\d+)(?:\.\d+)*/gi,
      /\bv(1\.\d+)\.\d+\.\d+\b/gi,
    ];
    for (const pat of patterns) {
      let match: RegExpExecArray | null;
      while ((match = pat.exec(scanText)) !== null) {
        const mm = match[1];
        if (!detected || compareMajorMinor(mm, detected) > 0) {
          detected = mm;
        }
      }
    }
  }

  // 3. Compare explicitly detected game version
  if (detected) {
    const cmp = compareMajorMinor(detected, targetMM);
    if (cmp === 0) {
      return {
        versionMatch: "compatible",
        detectedGameVersion: detected,
        versionReason: `Targets Core Keeper v${detected} (matches server v${targetGameVersion}).`,
      };
    }
    if (cmp > 0) {
      return {
        versionMatch: "unknown",
        detectedGameVersion: detected,
        versionReason: `Mentions newer Core Keeper v${detected} vs server v${targetGameVersion}.`,
      };
    }
    return {
      versionMatch: "outdated",
      detectedGameVersion: detected,
      versionReason: `Built for Core Keeper v${detected} — may break on server v${targetGameVersion}.`,
    };
  }

  // 4. Fallback to modfile.date_updated freshness heuristics
  if (updatedEpochSec) {
    const dateStr = new Date(updatedEpochSec * 1000).toISOString().slice(0, 10);
    if (targetMM === "1.3" && updatedEpochSec >= CK_RELEASE_TS["1.3"]) {
      return {
        versionMatch: "compatible",
        detectedGameVersion: "1.3",
        versionReason: `Updated ${dateStr} (after Core Keeper 1.3 window).`,
      };
    }
    if (updatedEpochSec < CK_RELEASE_TS["1.1"]) {
      return {
        versionMatch: "outdated",
        detectedGameVersion: "1.0",
        versionReason: `Last updated ${dateStr} (pre-1.1 release) — check compatibility.`,
      };
    }
    return {
      versionMatch: "unknown",
      detectedGameVersion: null,
      versionReason: `Last updated ${dateStr} — no explicit Core Keeper v${targetMM} tag found.`,
    };
  }

  return {
    versionMatch: "unknown",
    detectedGameVersion: null,
    versionReason: `No version metadata or update date found (target v${targetGameVersion}).`,
  };
}

export async function POST(req: Request) {
  const authError = requireAdminAuth(req);
  if (authError) return authError;

  const rl = checkRateLimit("modio", getTrustedClientIp(req), {
    limit: 30,
    windowMs: 60_000,
  });
  if (!rl.ok) {
    return NextResponse.json(
      { error: `Rate limit exceeded. Try again in ${rl.retryAfterSec}s.` },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  try {
    const body = await req.json();
    const parsed = BodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please enter a valid MODIO_API_KEY first." },
        { status: 400 }
      );
    }

    const { apiKey, query, sideFilter = "all", versionFilter = "all" } = parsed.data;
    const gameVersion = parsed.data.gameVersion || "1.3.1.3";
    const page = parsed.data.page ?? 1;
    const limit = 24;
    const offset = (page - 1) * limit;
    const sortParam = SORT_MAP[parsed.data.sort || "downloads"] || "-downloads_total";
    const rawBaseUrl = (parsed.data.apiUrl || "https://api.mod.io/v1").replace(/\/+$/, "");
    let baseUrl: string;
    try {
      const checked = assertAllowedHttpsUrl(rawBaseUrl, ["api.mod.io"]);
      baseUrl = checked.toString().replace(/\/+$/, "");
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Disallowed MODIO_API_URL." },
        { status: 400 }
      );
    }

    let gameId = GAME_ID_CACHE.get(baseUrl);
    if (!gameId) {
      const gr = await fetch(
        `${baseUrl}/games?api_key=${encodeURIComponent(apiKey)}&name_id=corekeeper`,
        { signal: AbortSignal.timeout(8000), redirect: "error" }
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
      { signal: AbortSignal.timeout(8000), redirect: "error" }
    );
    if (!mr.ok) {
      return NextResponse.json(
        { error: `mod.io mods fetch failed (HTTP ${mr.status}).` },
        { status: 502 }
      );
    }
    const md = (await mr.json()) as {
      result_total?: number;
      data?: RawMod[];
    };

    const total = md.result_total ?? 0;
    const analyzed = (md.data || [])
      .filter((m) => m.status === 1 && m.modfile && (m.modfile.version || m.modfile.download?.binary_url))
      .map((m) => {
        const tagNames = (m.tags || []).map((t) => (t.name || "").trim()).filter(Boolean);
        const updatedEpochSec = m.modfile?.date_updated ?? m.date_updated ?? null;
        const updatedAt = updatedEpochSec ? new Date(updatedEpochSec * 1000).toISOString() : null;
        const sideInfo = analyzeSide(m, tagNames);
        const verInfo = analyzeVersion(m, tagNames, gameVersion, updatedEpochSec);
        const fileVersion = m.modfile?.version || "latest";
        const logoUrl = m.logo?.thumb_320x180 || m.logo?.original || null;
        const profileUrl = m.profile_url || `https://mod.io/g/corekeeper/m/${m.name_id}`;

        return {
          id: m.id,
          slug: m.name_id,
          name: m.name,
          summary: m.summary || "",
          image: logoUrl,
          logoUrl,
          version: fileVersion,
          fileVersion,
          downloads: m.stats?.downloads_total || 0,
          subscribers: m.stats?.subscribers_total ?? 0,
          ratingPct: m.stats?.ratings_percentage_positive ?? null,
          tags: tagNames.slice(0, 6),
          hasDependencies: Boolean(m.dependencies),
          needsCoreLib: sideInfo.requiresCoreLib,
          requiresCoreLib: sideInfo.requiresCoreLib,
          maybeClientOnly: sideInfo.side === "client-only",
          side: sideInfo.side,
          sideLabel: sideInfo.sideLabel,
          sideReason: sideInfo.sideReason,
          versionMatch: verInfo.versionMatch,
          detectedGameVersion: verInfo.detectedGameVersion,
          versionReason: verInfo.versionReason,
          updatedAt,
          date_updated: updatedEpochSec,
          url: profileUrl,
          profileUrl,
        };
      });

    const filtered = analyzed.filter((mod) => {
      if (sideFilter === "server" && mod.side !== "server-ready") return false;
      if (sideFilter === "both" && mod.side !== "both") return false;
      if (sideFilter === "hide-client" && mod.side === "client-only") return false;
      if (versionFilter === "compatible" && mod.versionMatch !== "compatible") return false;
      return true;
    });

    return NextResponse.json({
      ok: true,
      gameId,
      gameVersion,
      total,
      totalBeforeFilter: analyzed.length,
      page,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      mods: filtered,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to fetch mod.io mods" },
      { status: 500 }
    );
  }
}
