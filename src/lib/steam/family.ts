import { steamHeaderUrl } from "@/lib/utils";

export interface NormalizedLibraryApp {
  appid: number;
  name: string;
  headerImage: string;
  source: "own" | "family" | "squad";
  ownerSteamids: string[];
  copyCount: number;
  playable: boolean;
  excludeReason: string | null;
  playtimeMinutes: number;
  lastPlayedAt: number | null;
  acquiredAt: number | null;
}

export interface FamilyGroupInfo {
  familyGroupId: string;
  familyName: string;
  ownerSteamId: string;
  members: Array<{
    steamId: string;
    displayName: string;
    role: number;
  }>;
}

export interface SteamFamilyProvider {
  getFamilyGroup(accessToken: string): Promise<FamilyGroupInfo>;
  getSharedLibraryApps(
    accessToken: string,
    familyGroupId: string,
    ownerSteamId?: string
  ): Promise<NormalizedLibraryApp[]>;
}

export interface RawFamilyApp {
  appid: number;
  name?: string;
  owner_steamids?: string[];
  rt_time_acquired?: number;
  rt_last_played?: number;
  rt_playtime?: number;
  exclude_reason?: number;
  img_icon_hash?: string;
  capsule_filename?: string;
}

const EXCLUDE_REASONS: Record<number, string> = {
  1: "Excluded by developer / publisher",
  2: "Account locked or VAC banned",
  3: "Region or DRM restricted",
  4: "Excluded by family owner",
};

export function parseFamilySharedAppsResponse(
  rawApps: RawFamilyApp[],
  primarySteamId?: string
): NormalizedLibraryApp[] {
  const byApp = new Map<number, NormalizedLibraryApp>();

  for (const app of rawApps) {
    if (!app || typeof app.appid !== "number") continue;
    const owners = Array.isArray(app.owner_steamids)
      ? Array.from(new Set(app.owner_steamids.map(String)))
      : [];
    const copyCount = Math.max(1, owners.length);
    const isOwn = Boolean(primarySteamId && owners.includes(primarySteamId));
    const excludeCode = app.exclude_reason ?? 0;
    const excludeReason =
      excludeCode > 0
        ? EXCLUDE_REASONS[excludeCode] ?? `Excluded (code ${excludeCode})`
        : null;

    byApp.set(app.appid, {
      appid: app.appid,
      name: app.name?.trim() || `Steam App ${app.appid}`,
      headerImage: steamHeaderUrl(app.appid),
      source: isOwn ? "own" : "family",
      ownerSteamids: owners,
      copyCount,
      playable: excludeCode === 0,
      excludeReason,
      playtimeMinutes: Math.max(0, Math.round((app.rt_playtime ?? 0) / 60)),
      lastPlayedAt: app.rt_last_played ? app.rt_last_played * 1000 : null,
      acquiredAt: app.rt_time_acquired ? app.rt_time_acquired * 1000 : null,
    });
  }

  return Array.from(byApp.values());
}

/**
 * Live adapter for Steam's IFamilyGroupsService.
 * Security: `accessToken` is kept strictly in memory for the single fetch call and never logged.
 */
export class LiveSteamFamilyProvider implements SteamFamilyProvider {
  async getFamilyGroup(accessToken: string): Promise<FamilyGroupInfo> {
    const url = new URL(
      "https://api.steampowered.com/IFamilyGroupsService/GetFamilyGroupForUser/v1/"
    );
    url.searchParams.set("access_token", accessToken);
    url.searchParams.set("include_family_group_response", "true");

    const res = await fetch(url.toString(), {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(10000),
      cache: "no-store",
    });

    if (!res.ok) {
      throw new Error(
        `Steam Family Group lookup failed (HTTP ${res.status}). Your webapi_token may have expired.`
      );
    }

    const data = (await res.json()) as {
      response?: {
        family_groupid?: string;
        family_group?: {
          name?: string;
          members?: Array<{ steamid?: string; role?: number }>;
        };
      };
    };

    const familyGroupId = data.response?.family_groupid;
    if (!familyGroupId || familyGroupId === "0") {
      throw new Error(
        "No active Steam Family group found for this token. Try Squad Mode with public SteamID64s instead."
      );
    }

    const members = (data.response?.family_group?.members ?? []).map((m, idx) => ({
      steamId: String(m.steamid ?? ""),
      displayName: `Family Member ${idx + 1}`,
      role: m.role ?? 1,
    }));

    return {
      familyGroupId: String(familyGroupId),
      familyName: data.response?.family_group?.name || "Steam Family",
      ownerSteamId: members[0]?.steamId || "",
      members,
    };
  }

  async getSharedLibraryApps(
    accessToken: string,
    familyGroupId: string,
    ownerSteamId?: string
  ): Promise<NormalizedLibraryApp[]> {
    const url = new URL(
      "https://api.steampowered.com/IFamilyGroupsService/GetSharedLibraryApps/v1/"
    );
    url.searchParams.set("access_token", accessToken);
    url.searchParams.set("family_groupid", familyGroupId);
    url.searchParams.set("include_own", "true");
    url.searchParams.set("include_excluded", "true");

    const res = await fetch(url.toString(), {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(10000),
      cache: "no-store",
    });

    if (!res.ok) {
      throw new Error(
        `Steam Shared Library lookup failed (HTTP ${res.status}).`
      );
    }

    const data = (await res.json()) as {
      response?: {
        apps?: RawFamilyApp[];
        owner_steamid?: string;
      };
    };

    const apps = data.response?.apps ?? [];
    return parseFamilySharedAppsResponse(
      apps,
      ownerSteamId || data.response?.owner_steamid
    );
  }
}
