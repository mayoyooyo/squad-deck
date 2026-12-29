import { NextResponse } from "next/server";
import { getCatalogById } from "@/lib/servers/catalog";

interface CacheEntry {
  tags: string[];
  image: string;
  fetchedAt: number;
  source: string;
}

const TAG_CACHE = new Map<string, CacheEntry>();
const TTL_MS = 1000 * 60 * 30; // 30 minutes

function parseDockerHubRepo(image: string): string | null {
  const withoutTag = image.split(":")[0];
  if (!withoutTag || withoutTag.startsWith("ghcr.io/") || withoutTag.startsWith("lscr.io/")) {
    return null;
  }
  if (!withoutTag.includes("/")) return `library/${withoutTag}`;
  return withoutTag;
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const id = (searchParams.get("id") || "").trim();
  if (!id) {
    return NextResponse.json({ error: "Missing catalog id" }, { status: 400 });
  }

  const entry = getCatalogById(id);
  if (!entry) {
    return NextResponse.json({ error: "Catalog entry not found" }, { status: 404 });
  }

  const cached = TAG_CACHE.get(entry.id);
  if (cached && Date.now() - cached.fetchedAt < TTL_MS) {
    return NextResponse.json({ ok: true, ...cached, cached: true });
  }

  const repo = parseDockerHubRepo(entry.image);
  let tags: string[] = entry.versionPresets?.length ? [...entry.versionPresets] : ["latest"];
  let source = "presets";

  if (repo) {
    try {
      const url = `https://hub.docker.com/v2/repositories/${repo}/tags?page_size=12&ordering=last_updated`;
      const res = await fetch(url, {
        headers: { "User-Agent": "SquadDeck/0.9.2" },
        signal: AbortSignal.timeout(7000),
      });
      if (res.ok) {
        const data = (await res.json()) as { results?: Array<{ name: string }> };
        const fetched = (data.results || [])
          .map((r) => r.name)
          .filter((n) => n && n.length <= 32);
        if (fetched.length > 0) {
          tags = Array.from(new Set(fetched)).slice(0, 12);
          source = "dockerhub";
        }
      }
    } catch {
      // fall back to presets
    }
  }

  const payload: CacheEntry = {
    tags,
    image: entry.image,
    fetchedAt: Date.now(),
    source,
  };
  TAG_CACHE.set(entry.id, payload);

  return NextResponse.json({ ok: true, ...payload, cached: false });
}
