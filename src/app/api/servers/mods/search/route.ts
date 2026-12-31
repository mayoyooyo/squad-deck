import { NextResponse } from "next/server";
import { requireAdminAuth } from "@/lib/auth";
import {
  assertAllowedHttpsUrl,
  checkRateLimit,
  createBoundedCache,
  getTrustedClientIp,
  readResponseTextWithLimit,
  singleflight,
} from "@/lib/security";
import {
  buildModrinthSearchUrl,
  classifyModrinthSide,
  type ModrinthHit,
  type ModrinthSideFilter,
  type ModrinthSort,
} from "@/lib/servers/modrinth";

export type { ModrinthHit };

interface SearchResponsePayload {
  hits: ModrinthHit[];
  totalHits: number;
  page: number;
  totalPages: number;
  projectType: "mod" | "plugin";
  loader: string;
  version: string;
}

const SEARCH_CACHE = createBoundedCache<string, SearchResponsePayload>({
  maxEntries: 200,
  ttlMs: 5 * 60 * 1000,
});

const ALLOWED_SORTS = new Set<ModrinthSort>([
  "downloads",
  "relevance",
  "follows",
  "updated",
  "newest",
]);
const ALLOWED_SIDES = new Set<ModrinthSideFilter>([
  "compatible",
  "server-only",
  "both",
  "all",
]);

const MODRINTH_UA = "squad-deck/2.4.0 (https://github.com/mayoyooyo/squad-deck)";
const MAX_MODRINTH_BYTES = 2 * 1024 * 1024;

export async function GET(req: Request) {
  const authError = requireAdminAuth(req);
  if (authError) return authError;

  const rl = checkRateLimit("modrinth-search", getTrustedClientIp(req), {
    limit: 45,
    windowMs: 60_000,
  });
  if (!rl.ok) {
    return NextResponse.json(
      { error: `Rate limit exceeded. Try again in ${rl.retryAfterSec}s.`, hits: [] },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") || "").trim().slice(0, 80);
  const version = (searchParams.get("version") || "").trim().slice(0, 40);
  const loader = (searchParams.get("loader") || "").trim().toLowerCase().slice(0, 24);
  const category = (searchParams.get("category") || "").trim().toLowerCase().slice(0, 32);

  const rawSort = (searchParams.get("sort") || "downloads").trim().toLowerCase() as ModrinthSort;
  const sort: ModrinthSort = ALLOWED_SORTS.has(rawSort) ? rawSort : "downloads";

  const rawSide = (searchParams.get("side") || "compatible").trim().toLowerCase() as ModrinthSideFilter;
  const side: ModrinthSideFilter = ALLOWED_SIDES.has(rawSide) ? rawSide : "compatible";

  const rawPage = Number(searchParams.get("page") || "1");
  const page = Number.isFinite(rawPage) ? Math.min(50, Math.max(1, Math.floor(rawPage))) : 1;
  const rawLimit = Number(searchParams.get("limit") || "12");
  const limit = Number.isFinite(rawLimit) ? Math.min(24, Math.max(1, Math.floor(rawLimit))) : 12;

  const { url: rawUrl, projectType } = buildModrinthSearchUrl({
    query: q,
    version,
    loader,
    category,
    sort,
    side,
    page,
    limit,
  });

  const cached = SEARCH_CACHE.get(rawUrl);
  if (cached) {
    return NextResponse.json(cached, {
      headers: { "Cache-Control": "private, max-age=120" },
    });
  }

  try {
    const safeUrl = assertAllowedHttpsUrl(rawUrl, ["api.modrinth.com"]);

    const payload = await singleflight<SearchResponsePayload>(`modrinth:${safeUrl.toString()}`, async () => {
      const res = await fetch(safeUrl.toString(), {
        headers: {
          Accept: "application/json",
          "User-Agent": MODRINTH_UA,
        },
        signal: AbortSignal.timeout(8000),
        redirect: "error",
        cache: "no-store",
      });

      if (!res.ok) {
        throw new Error(`Modrinth returned HTTP ${res.status}`);
      }

      const text = await readResponseTextWithLimit(res, MAX_MODRINTH_BYTES);
      const data = JSON.parse(text) as {
        total_hits?: number;
        hits?: Array<{
          project_id?: string;
          slug?: string;
          title?: string;
          description?: string;
          author?: string;
          project_type?: string;
          downloads?: number;
          follows?: number;
          icon_url?: string | null;
          display_categories?: string[];
          categories?: string[];
          client_side?: string;
          server_side?: string;
          date_modified?: string;
        }>;
      };

      const hits: ModrinthHit[] = (data.hits ?? [])
        .filter((h) => h.slug && h.title)
        .map((h) => {
          const classified = classifyModrinthSide(h.client_side, h.server_side);
          const pType = h.project_type === "plugin" || projectType === "plugin" ? "plugin" : "mod";
          const safeIcon =
            typeof h.icon_url === "string" && h.icon_url.startsWith("https://")
              ? h.icon_url
              : null;
          return {
            projectId: h.project_id || h.slug!,
            slug: h.slug!,
            title: h.title!,
            description: h.description || "",
            author: h.author || "",
            projectType: pType,
            downloads: h.downloads ?? 0,
            follows: h.follows ?? 0,
            iconUrl: safeIcon,
            categories: (h.display_categories ?? h.categories ?? []).slice(0, 4),
            clientSide: classified.clientSide,
            serverSide: classified.serverSide,
            sideLabel: classified.sideLabel,
            serverCompatible: classified.serverCompatible,
            updatedAt: h.date_modified || null,
            url: `https://modrinth.com/${pType}/${encodeURIComponent(h.slug!)}`,
          };
        });

      const totalHits = Math.max(hits.length, data.total_hits ?? 0);
      const totalPages = Math.max(1, Math.ceil(totalHits / limit));

      const result: SearchResponsePayload = {
        hits,
        totalHits,
        page,
        totalPages,
        projectType,
        loader,
        version,
      };
      SEARCH_CACHE.set(rawUrl, result);
      return result;
    });

    return NextResponse.json(payload, {
      headers: { "Cache-Control": "private, max-age=120" },
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Modrinth search failed",
        hits: [],
        totalHits: 0,
        page,
        totalPages: 1,
        projectType,
        loader,
        version,
      },
      { status: 502 }
    );
  }
}
