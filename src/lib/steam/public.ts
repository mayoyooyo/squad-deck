import { steamHeaderUrl } from "@/lib/utils";
import type { NormalizedLibraryApp } from "./family";

export interface RawOwnedGame {
  appid: number;
  name?: string;
  playtime_forever?: number;
  rtime_last_played?: number;
}

export interface SquadMemberGames {
  steamId: string;
  displayName?: string;
  games: RawOwnedGame[];
}

export function mergeSquadOwnedGames(
  members: SquadMemberGames[],
  primarySteamId?: string
): NormalizedLibraryApp[] {
  const merged = new Map<
    number,
    {
      appid: number;
      name: string;
      owners: Set<string>;
      playtimeMinutes: number;
      lastPlayedAt: number | null;
    }
  >();

  for (const member of members) {
    for (const game of member.games) {
      if (!game || typeof game.appid !== "number") continue;
      const existing = merged.get(game.appid);
      const lastPlayed = game.rtime_last_played
        ? game.rtime_last_played * 1000
        : null;
      const playtime = Math.max(0, game.playtime_forever ?? 0);

      if (!existing) {
        merged.set(game.appid, {
          appid: game.appid,
          name: game.name?.trim() || `Steam App ${game.appid}`,
          owners: new Set([member.steamId]),
          playtimeMinutes:
            primarySteamId && member.steamId === primarySteamId
              ? playtime
              : playtime,
          lastPlayedAt: lastPlayed,
        });
      } else {
        existing.owners.add(member.steamId);
        if (game.name && existing.name.startsWith("Steam App ")) {
          existing.name = game.name.trim();
        }
        if (primarySteamId && member.steamId === primarySteamId) {
          existing.playtimeMinutes = playtime;
        } else if (!primarySteamId) {
          existing.playtimeMinutes = Math.max(existing.playtimeMinutes, playtime);
        }
        if (lastPlayed && (!existing.lastPlayedAt || lastPlayed > existing.lastPlayedAt)) {
          existing.lastPlayedAt = lastPlayed;
        }
      }
    }
  }

  return Array.from(merged.values()).map((entry) => {
    const ownerSteamids = Array.from(entry.owners);
    const isOwn = Boolean(primarySteamId && entry.owners.has(primarySteamId));
    return {
      appid: entry.appid,
      name: entry.name,
      headerImage: steamHeaderUrl(entry.appid),
      source: isOwn ? "own" : "squad",
      ownerSteamids,
      copyCount: ownerSteamids.length,
      playable: true,
      excludeReason: null,
      playtimeMinutes: entry.playtimeMinutes,
      lastPlayedAt: entry.lastPlayedAt,
      acquiredAt: null,
    };
  });
}

export async function resolveVanityOrSteamId(
  input: string,
  apiKey?: string
): Promise<string> {
  const cleaned = input.trim().replace(/\/+$/, "");
  // Direct SteamID64
  if (/^\d{17}$/.test(cleaned)) {
    return cleaned;
  }
  // Extract from steamcommunity URL
  const profileMatch = cleaned.match(/steamcommunity\.com\/profiles\/(\d{17})/i);
  if (profileMatch) {
    return profileMatch[1];
  }
  const vanityMatch = cleaned.match(/steamcommunity\.com\/id\/([^/]+)/i);
  const vanityName = vanityMatch ? vanityMatch[1] : cleaned;

  if (!apiKey) {
    throw new Error(
      `Cannot resolve vanity URL "${vanityName}" without a Steam Web API key. Provide a 17-digit SteamID64 or set STEAM_WEB_API_KEY.`
    );
  }

  const url = new URL(
    "https://api.steampowered.com/ISteamUser/ResolveVanityURL/v1/"
  );
  url.searchParams.set("key", apiKey);
  url.searchParams.set("vanityurl", vanityName);

  const res = await fetch(url.toString(), {
    signal: AbortSignal.timeout(10000),
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Failed to resolve vanity "${vanityName}" (HTTP ${res.status})`);
  }
  const data = (await res.json()) as {
    response?: { success?: number; steamid?: string };
  };
  if (data.response?.success !== 1 || !data.response.steamid) {
    throw new Error(`Steam vanity URL "${vanityName}" not found.`);
  }
  return data.response.steamid;
}

export async function fetchPublicOwnedGames(
  steamId: string,
  apiKey: string
): Promise<RawOwnedGame[]> {
  const url = new URL(
    "https://api.steampowered.com/IPlayerService/GetOwnedGames/v1/"
  );
  url.searchParams.set("key", apiKey);
  url.searchParams.set("steamid", steamId);
  url.searchParams.set("include_appinfo", "true");
  url.searchParams.set("include_played_free_games", "true");

  const res = await fetch(url.toString(), {
    signal: AbortSignal.timeout(10000),
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(
      `GetOwnedGames failed for ${steamId} (HTTP ${res.status}). Ensure profile Game Details are public.`
    );
  }
  const data = (await res.json()) as {
    response?: { games?: RawOwnedGame[] };
  };
  return data.response?.games ?? [];
}
