import { NextResponse } from "next/server";

interface ThunderstorePkg {
  name: string;
  full_name: string;
  owner: string;
  package_url: string;
  date_updated: string;
  versions?: Array<{
    version_number: string;
    description?: string;
    downloads?: number;
    icon?: string;
    dependencies?: string[];
  }>;
}

interface ModItem {
  id: string;
  name: string;
  owner: string;
  version: string;
  description: string;
  downloads: number;
  icon: string | null;
  url: string;
}

let MOD_CACHE: { mods: ModItem[]; fetchedAt: number } | null = null;
const TTL_MS = 1000 * 60 * 30;

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") || "").trim().toLowerCase();

  try {
    if (!MOD_CACHE || Date.now() - MOD_CACHE.fetchedAt > TTL_MS) {
      const res = await fetch("https://thunderstore.io/c/core-keeper/api/v1/package/", {
        headers: { "User-Agent": "SquadDeck/0.9.4" },
        signal: AbortSignal.timeout(9000),
      });
      if (!res.ok) {
        return NextResponse.json({ ok: true, mods: [], source: "thunderstore" });
      }
      const raw = (await res.json()) as ThunderstorePkg[];
      const mods: ModItem[] = (Array.isArray(raw) ? raw : [])
        .filter((p) => p.versions && p.versions.length > 0 && p.name !== "r2modman")
        .map((p) => {
          const latest = p.versions![0];
          const totalDownloads = (p.versions || []).reduce((sum, v) => sum + (v.downloads || 0), 0);
          return {
            id: p.full_name,
            name: p.name.replace(/_/g, " "),
            owner: p.owner,
            version: latest.version_number,
            description: latest.description || "",
            downloads: totalDownloads,
            icon: latest.icon || null,
            url: p.package_url,
          };
        })
        .sort((a, b) => b.downloads - a.downloads)
        .slice(0, 120);

      MOD_CACHE = { mods, fetchedAt: Date.now() };
    }

    const filtered = q
      ? MOD_CACHE.mods.filter(
          (m) =>
            m.name.toLowerCase().includes(q) ||
            m.owner.toLowerCase().includes(q) ||
            m.description.toLowerCase().includes(q)
        )
      : MOD_CACHE.mods;

    return NextResponse.json({
      ok: true,
      source: "thunderstore",
      total: MOD_CACHE.mods.length,
      mods: filtered.slice(0, 18),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to fetch Core Keeper mods" },
      { status: 500 }
    );
  }
}
