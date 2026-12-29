import { NextResponse } from "next/server";

export interface ModrinthHit {
  slug: string;
  title: string;
  description: string;
  downloads: number;
  iconUrl: string | null;
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") || "").trim();
  const version = (searchParams.get("version") || "").trim();
  const loader = (searchParams.get("loader") || "").trim().toLowerCase();

  if (!q) {
    return NextResponse.json({ hits: [] });
  }

  try {
    const facets: string[][] = [["project_type:mod"]];
    if (version && version.toUpperCase() !== "LATEST") {
      facets.push([`versions:${version}`]);
    }
    if (["paper", "fabric", "forge", "neoforge"].includes(loader)) {
      facets.push([`categories:${loader}`]);
    }

    const url = new URL("https://api.modrinth.com/v2/search");
    url.searchParams.set("query", q);
    url.searchParams.set("limit", "8");
    url.searchParams.set("facets", JSON.stringify(facets));

    const res = await fetch(url.toString(), {
      headers: {
        Accept: "application/json",
        "User-Agent": "squad-deck/0.4.0",
      },
      signal: AbortSignal.timeout(6000),
      cache: "no-store",
    });

    if (!res.ok) {
      return NextResponse.json(
        { error: `Modrinth returned HTTP ${res.status}`, hits: [] },
        { status: 502 }
      );
    }

    const data = (await res.json()) as {
      hits?: Array<{
        slug?: string;
        title?: string;
        description?: string;
        downloads?: number;
        icon_url?: string;
      }>;
    };

    const hits: ModrinthHit[] = (data.hits ?? [])
      .filter((h) => h.slug && h.title)
      .map((h) => ({
        slug: h.slug!,
        title: h.title!,
        description: h.description || "",
        downloads: h.downloads ?? 0,
        iconUrl: h.icon_url || null,
      }));

    return NextResponse.json({ hits });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Modrinth search failed", hits: [] },
      { status: 502 }
    );
  }
}
