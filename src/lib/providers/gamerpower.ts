import type { FreeGameEntry } from "./epic-free";

interface GamerPowerGiveaway {
  id: number;
  title: string;
  worth?: string;
  thumbnail?: string;
  image?: string;
  open_giveaway_url?: string;
  end_date?: string;
  platforms?: string;
  description?: string;
  type?: string;
  status?: string;
}

const JUNK_TITLE_RE =
  /\b(dlc|pack|bundle|skin|avatar|soundtrack|wallpaper|demo|beta|alpha|key|loot|xp boost|currency|coin|chest|starter|bundle|trial|prologue|simulator|hentai|nsfw|driving simulator)\b/i;

function detectQualityStore(platforms: string): FreeGameEntry["store"] | null {
  const p = platforms.toLowerCase();
  if (p.includes("itch.io") || p.includes("indiegala") || p.includes("drm-free")) return null;
  if (p.includes("epic games")) return "epic";
  if (p.includes("steam")) return "steam";
  if (p.includes("gog")) return "gog";
  return null;
}

function parseWorthDollars(worth?: string): number {
  if (!worth || worth === "N/A") return 0;
  const n = Number(worth.replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) ? n : 0;
}

export async function fetchGamerPowerFreeGames(): Promise<FreeGameEntry[]> {
  const res = await fetch(
    "https://www.gamerpower.com/api/giveaways?platform=pc&type=game&sort-by=value",
    {
      headers: { "User-Agent": "SquadDeck/0.9.4" },
      signal: AbortSignal.timeout(9000),
    }
  );
  if (!res.ok) return [];
  const rows = (await res.json()) as GamerPowerGiveaway[];
  if (!Array.isArray(rows)) return [];

  return rows
    .filter((r) => {
      if (r.status === "Expired" || !r.open_giveaway_url || !r.title) return false;
      const store = detectQualityStore(r.platforms || "");
      if (!store) return false;
      if (JUNK_TITLE_RE.test(r.title)) return false;
      const worthUsd = parseWorthDollars(r.worth);
      // Keep only real paid games (>= $5 value) or official Steam/Epic store giveaways
      if (worthUsd > 0 && worthUsd < 5) return false;
      if (worthUsd === 0 && store === "gog") return false;
      return true;
    })
    .slice(0, 20)
    .map((r) => {
      const store = detectQualityStore(r.platforms || "")!;
      const endMs =
        r.end_date && r.end_date !== "N/A" ? Date.parse(r.end_date.replace(" ", "T") + "Z") : NaN;
      const desc = (r.description || "").toLowerCase();
      const isCoop = /co-op|coop|multiplayer|online/.test(desc);
      return {
        id: `gamerpower:${r.id}`,
        title: r.title.replace(/\s*\((Steam|Epic Games|GOG)\)\s*/gi, " ").replace(/\s*Giveaway$/i, "").trim(),
        store,
        url: r.open_giveaway_url!,
        imageUrl: r.image || r.thumbnail || null,
        isCoop,
        originalPriceText: r.worth && r.worth !== "N/A" ? r.worth : null,
        startsAt: null,
        expiresAt: Number.isFinite(endMs) ? endMs : null,
      };
    });
}
