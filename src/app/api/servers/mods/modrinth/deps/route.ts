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
  MODRINTH_LOADERS,
  MODRINTH_SLUG_RE,
  type ModrinthDepItem,
  type ModrinthDepsResult,
} from "@/lib/servers/modrinth";

const DEPS_CACHE = createBoundedCache<string, ModrinthDepsResult>({
  maxEntries: 300,
  ttlMs: 15 * 60 * 1000,
});

const MODRINTH_UA = "squad-deck/2.8.0 (https://github.com/mayoyooyo/squad-deck)";
const MAX_MODRINTH_BYTES = 1024 * 1024;

interface RawVersion {
  version_number?: string;
  version_type?: string;
  dependencies?: Array<{
    project_id?: string | null;
    version_id?: string | null;
    dependency_type?: string;
  }>;
}

interface RawProjectSummary {
  id?: string;
  slug?: string;
  title?: string;
  icon_url?: string | null;
}

export async function GET(req: Request) {
  const authError = requireAdminAuth(req);
  if (authError) return authError;

  const rl = checkRateLimit("modrinth-deps", getTrustedClientIp(req), {
    limit: 60,
    windowMs: 60_000,
  });
  if (!rl.ok) {
    return NextResponse.json(
      { error: `Rate limit exceeded. Try again in ${rl.retryAfterSec}s.` },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  const { searchParams } = new URL(req.url);
  const slug = (searchParams.get("slug") || "").trim();
  const version = (searchParams.get("version") || "").trim().slice(0, 40);
  const loader = (searchParams.get("loader") || "").trim().toLowerCase().slice(0, 24);

  if (!slug || !MODRINTH_SLUG_RE.test(slug)) {
    return NextResponse.json({ error: "Invalid Modrinth project slug." }, { status: 400 });
  }

  const cacheKey = `${slug}|${loader}|${version}`;
  const cached = DEPS_CACHE.get(cacheKey);
  if (cached) {
    return NextResponse.json(cached, {
      headers: { "Cache-Control": "private, max-age=300" },
    });
  }

  try {
    const versionUrl = new URL(
      `https://api.modrinth.com/v2/project/${encodeURIComponent(slug)}/version`
    );
    if (MODRINTH_LOADERS.has(loader)) {
      versionUrl.searchParams.set("loaders", JSON.stringify([loader]));
    }
    if (version && version.toUpperCase() !== "LATEST") {
      versionUrl.searchParams.set("game_versions", JSON.stringify([version]));
    }

    const safeVersionUrl = assertAllowedHttpsUrl(versionUrl.toString(), ["api.modrinth.com"]);

    const result = await singleflight<ModrinthDepsResult>(`modrinth-deps:${cacheKey}`, async () => {
      const res = await fetch(safeVersionUrl.toString(), {
        headers: {
          Accept: "application/json",
          "User-Agent": MODRINTH_UA,
        },
        signal: AbortSignal.timeout(8000),
        redirect: "error",
        cache: "no-store",
      });

      if (res.status === 404) {
        const missing: ModrinthDepsResult = {
          slug,
          compatible: false,
          versionNumber: null,
          versionType: null,
          requiredDeps: [],
          incompatibleDeps: [],
        };
        DEPS_CACHE.set(cacheKey, missing);
        return missing;
      }

      if (!res.ok) {
        throw new Error(`Modrinth returned HTTP ${res.status}`);
      }

      const text = await readResponseTextWithLimit(res, MAX_MODRINTH_BYTES);
      const versions = JSON.parse(text) as RawVersion[];
      if (!Array.isArray(versions) || versions.length === 0) {
        const empty: ModrinthDepsResult = {
          slug,
          compatible: false,
          versionNumber: null,
          versionType: null,
          requiredDeps: [],
          incompatibleDeps: [],
        };
        DEPS_CACHE.set(cacheKey, empty);
        return empty;
      }

      // Prefer release build if available, otherwise latest match
      const chosen =
        versions.find((v) => v.version_type === "release") ?? versions[0];
      const rawDeps = (chosen.dependencies ?? []).filter(
        (d) =>
          d.project_id &&
          (d.dependency_type === "required" || d.dependency_type === "incompatible")
      );

      const depProjectIds = Array.from(
        new Set(rawDeps.map((d) => d.project_id!).slice(0, 20))
      );

      const metaMap = new Map<string, RawProjectSummary>();
      if (depProjectIds.length > 0) {
        const projectsUrl = new URL("https://api.modrinth.com/v2/projects");
        projectsUrl.searchParams.set("ids", JSON.stringify(depProjectIds));
        const safeProjectsUrl = assertAllowedHttpsUrl(projectsUrl.toString(), ["api.modrinth.com"]);

        const pRes = await fetch(safeProjectsUrl.toString(), {
          headers: {
            Accept: "application/json",
            "User-Agent": MODRINTH_UA,
          },
          signal: AbortSignal.timeout(8000),
          redirect: "error",
          cache: "no-store",
        });

        if (pRes.ok) {
          const pText = await readResponseTextWithLimit(pRes, MAX_MODRINTH_BYTES);
          const summaries = JSON.parse(pText) as RawProjectSummary[];
          if (Array.isArray(summaries)) {
            for (const s of summaries) {
              if (s.id) metaMap.set(s.id, s);
            }
          }
        }
      }

      const requiredDeps: ModrinthDepItem[] = [];
      const incompatibleDeps: ModrinthDepItem[] = [];
      const seen = new Set<string>();

      for (const d of rawDeps) {
        const pid = d.project_id!;
        const meta = metaMap.get(pid);
        const resolvedSlug = meta?.slug || "";
        if (!resolvedSlug || seen.has(`${d.dependency_type}:${resolvedSlug}`)) continue;
        seen.add(`${d.dependency_type}:${resolvedSlug}`);

        const item: ModrinthDepItem = {
          projectId: pid,
          slug: resolvedSlug,
          title: meta?.title || resolvedSlug,
          iconUrl:
            typeof meta?.icon_url === "string" && meta.icon_url.startsWith("https://")
              ? meta.icon_url
              : null,
          dependencyType:
            d.dependency_type === "incompatible" ? "incompatible" : "required",
          versionId: d.version_id || null,
        };
        if (item.dependencyType === "required") requiredDeps.push(item);
        else incompatibleDeps.push(item);
      }

      const out: ModrinthDepsResult = {
        slug,
        compatible: true,
        versionNumber: chosen.version_number || null,
        versionType: chosen.version_type || null,
        requiredDeps,
        incompatibleDeps,
      };
      DEPS_CACHE.set(cacheKey, out);
      return out;
    });

    return NextResponse.json(result, {
      headers: { "Cache-Control": "private, max-age=300" },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to inspect Modrinth dependencies." },
      { status: 502 }
    );
  }
}
