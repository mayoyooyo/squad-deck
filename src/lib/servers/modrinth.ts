export type ModrinthSide = "required" | "optional" | "unsupported" | "unknown";
export type ModrinthSideFilter = "compatible" | "server-only" | "both" | "all";
export type ModrinthSort = "downloads" | "relevance" | "follows" | "updated" | "newest";
export type ModrinthProjectType = "mod" | "plugin";

export const MODRINTH_SLUG_RE = /^[a-zA-Z0-9_-]{1,80}$/;

export const MODRINTH_LOADERS = new Set(["paper", "fabric", "forge", "neoforge"]);

export const MODRINTH_CATEGORIES = [
  { id: "", label: "All" },
  { id: "optimization", label: "Optimization" },
  { id: "worldgen", label: "Worldgen" },
  { id: "utility", label: "Utility" },
  { id: "technology", label: "Tech" },
  { id: "magic", label: "Magic" },
  { id: "adventure", label: "Adventure" },
  { id: "storage", label: "Storage" },
  { id: "library", label: "Library" },
  { id: "management", label: "Management" },
  { id: "economy", label: "Economy" },
] as const;

export const MODRINTH_SORT_MAP: Record<ModrinthSort, string> = {
  downloads: "downloads",
  relevance: "relevance",
  follows: "follows",
  updated: "updated",
  newest: "newest",
};

export interface ModrinthHit {
  projectId: string;
  slug: string;
  title: string;
  description: string;
  author: string;
  projectType: ModrinthProjectType;
  downloads: number;
  follows: number;
  iconUrl: string | null;
  categories: string[];
  clientSide: ModrinthSide;
  serverSide: ModrinthSide;
  sideLabel: "Server Ready" | "Server Only" | "Client + Server" | "Client Only";
  serverCompatible: boolean;
  updatedAt: string | null;
  url: string;
}

export interface ModrinthDepItem {
  projectId: string;
  slug: string;
  title: string;
  iconUrl: string | null;
  dependencyType: "required" | "optional" | "incompatible" | "embedded";
  versionId: string | null;
}

export interface ModrinthDepsResult {
  slug: string;
  compatible: boolean;
  versionNumber: string | null;
  versionType: string | null;
  requiredDeps: ModrinthDepItem[];
  incompatibleDeps: ModrinthDepItem[];
}

export function resolveModrinthProjectType(loader: string): ModrinthProjectType {
  return loader.trim().toLowerCase() === "paper" ? "plugin" : "mod";
}

export function normalizeSide(raw: string | undefined | null): ModrinthSide {
  const v = (raw || "").trim().toLowerCase();
  if (v === "required" || v === "optional" || v === "unsupported") return v;
  return "unknown";
}

export function classifyModrinthSide(
  clientRaw: string | undefined | null,
  serverRaw: string | undefined | null
): {
  clientSide: ModrinthSide;
  serverSide: ModrinthSide;
  sideLabel: ModrinthHit["sideLabel"];
  serverCompatible: boolean;
} {
  const clientSide = normalizeSide(clientRaw);
  const serverSide = normalizeSide(serverRaw);

  if (serverSide === "unsupported") {
    return {
      clientSide,
      serverSide,
      sideLabel: "Client Only",
      serverCompatible: false,
    };
  }
  if (clientSide === "unsupported" && serverSide === "required") {
    return {
      clientSide,
      serverSide,
      sideLabel: "Server Only",
      serverCompatible: true,
    };
  }
  if (clientSide === "required" && serverSide === "required") {
    return {
      clientSide,
      serverSide,
      sideLabel: "Client + Server",
      serverCompatible: true,
    };
  }
  return {
    clientSide,
    serverSide,
    sideLabel: "Server Ready",
    serverCompatible: true,
  };
}

export function buildModrinthSearchUrl(params: {
  query?: string;
  version?: string;
  loader?: string;
  category?: string;
  sort?: ModrinthSort;
  side?: ModrinthSideFilter;
  page?: number;
  limit?: number;
}): { url: string; projectType: ModrinthProjectType } {
  const loader = (params.loader || "").trim().toLowerCase();
  const version = (params.version || "").trim();
  const category = (params.category || "").trim().toLowerCase();
  const query = (params.query || "").trim();
  const sort: ModrinthSort = params.sort && params.sort in MODRINTH_SORT_MAP ? params.sort : "downloads";
  const side: ModrinthSideFilter = params.side ?? "compatible";
  const limit = Math.min(24, Math.max(1, params.limit ?? 12));
  const page = Math.max(1, params.page ?? 1);
  const offset = (page - 1) * limit;

  const projectType = resolveModrinthProjectType(loader);
  const facets: string[][] = [[`project_type:${projectType}`]];

  if (version && version.toUpperCase() !== "LATEST") {
    facets.push([`versions:${version}`]);
  }
  if (MODRINTH_LOADERS.has(loader)) {
    facets.push([`categories:${loader}`]);
  }
  if (category && MODRINTH_CATEGORIES.some((c) => c.id === category)) {
    facets.push([`categories:${category}`]);
  }

  // Server compatibility facet filtering using Modrinth's documented side/environment values
  if (side === "compatible") {
    facets.push(["server_side:required", "server_side:optional"]);
  } else if (side === "server-only") {
    facets.push(["server_side:required"]);
    facets.push(["client_side:unsupported", "client_side:optional"]);
  } else if (side === "both") {
    facets.push(["server_side:required"]);
    facets.push(["client_side:required"]);
  }

  const url = new URL("https://api.modrinth.com/v2/search");
  if (query) url.searchParams.set("query", query);
  url.searchParams.set("index", MODRINTH_SORT_MAP[sort]);
  url.searchParams.set("limit", String(limit));
  url.searchParams.set("offset", String(offset));
  url.searchParams.set("facets", JSON.stringify(facets));

  return { url: url.toString(), projectType };
}
