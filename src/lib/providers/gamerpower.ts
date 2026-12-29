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
  status?: string;
}

function detectStore(platforms: string): FreeGameEntry["store"] {
  const p = platforms.toLowerCase();
  if (p.includes("epic")) return "epic";
  if (p.includes("steam")) return "steam";
  if (p.includes("gog")) return "gog";
  return "other";
}

export async function fetchGamerPowerFreeGames(): Promise<FreeGameEntry[]> {
  const res = await fetch(
    "https://www.gamerpower.com/api/giveaways?platform=pc&type=game&sort-by=popularity",
    {
      headers: { "User-Agent": "SquadDeck/0.9.3" },
      signal: AbortSignal.timeout(9000),
    }
  );
  if (!res.ok) return [];
  const rows = (await res.json()) as GamerPowerGiveaway[];
  if (!Array.isArray(rows)) return [];

  return rows
    .filter((r) => r.status !== "Expired" && r.open_giveaway_url && r.title)
    .slice(0, 40)
    .map((r) => {
      const store = detectStore(r.platforms || "");
      const endMs =
        r.end_date && r.end_date !== "N/A" ? Date.parse(r.end_date.replace(" ", "T") + "Z") : NaN;
      const desc = (r.description || "").toLowerCase();
      const isCoop = /co-op|coop|multiplayer|online/.test(desc);
      return {
        id: `gamerpower:${r.id}`,
        title: r.title.replace(/\s*Giveaway$/i, "").trim(),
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
