import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { accounts, enrichQueue, games, users } from "@/db/schema";
import { invalidateLibraryCache } from "@/lib/cache";
import { APP_CONFIG } from "@/lib/config";
import { safeJsonParse, steamHeaderUrl } from "@/lib/utils";
import { fetchPublicOwnedGames } from "./public";

export const STEAM_OPENID_ENDPOINT = "https://steamcommunity.com/openid/login";
export const STEAM_LINK_STATE_COOKIE = "sd_steam_link_state";
export const STEAM_LINK_STATE_TTL_MS = 10 * 60 * 1000; // 10 minutes
export const DEFAULT_APP_PUBLIC_URL = "https://ggame.3513100.xyz";

const CLAIMED_ID_RE = /^https?:\/\/steamcommunity\.com\/openid\/id\/(\d{17})\/?$/;
const VALID_HOST_RE = /^[a-zA-Z0-9.-]+(?::\d{1,5})?$/;

function getStateSecret(): string {
  const secret = (process.env.SQUAD_DECK_SESSION_SECRET || "").trim();
  const pin = (process.env.SQUAD_DECK_ADMIN_PIN || process.env.ADMIN_PIN || "").trim();
  const key = (process.env.STEAM_WEB_API_KEY || "").trim();
  return `steam-openid:${secret || pin || key || "squad-deck-local-fallback"}`;
}

function getFallbackPublicUrl(): string {
  const raw = (process.env.APP_PUBLIC_URL || DEFAULT_APP_PUBLIC_URL).trim();
  return raw.replace(/\/+$/, "");
}

function safeEqual(aStr: string, bStr: string): boolean {
  const a = Buffer.from(aStr);
  const b = Buffer.from(bStr);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/**
 * Resolves the public origin for Steam OpenID return_to & realm:
 * prefers x-forwarded-proto/x-forwarded-host, then Host header, then APP_PUBLIC_URL fallback.
 */
export function resolvePublicOrigin(req: Request): string {
  const fallback = getFallbackPublicUrl();
  let fallbackUrl: URL;
  try {
    fallbackUrl = new URL(fallback);
  } catch {
    fallbackUrl = new URL(DEFAULT_APP_PUBLIC_URL);
  }

  const fwdProtoRaw = req.headers.get("x-forwarded-proto")?.split(",")[0].trim().toLowerCase();
  const fwdHostRaw = req.headers.get("x-forwarded-host")?.split(",")[0].trim();
  const hostRaw = req.headers.get("host")?.trim();

  if (fwdHostRaw && VALID_HOST_RE.test(fwdHostRaw)) {
    const proto = fwdProtoRaw === "http" || fwdProtoRaw === "https"
      ? fwdProtoRaw
      : fwdHostRaw.toLowerCase() === fallbackUrl.host.toLowerCase()
        ? fallbackUrl.protocol.replace(":", "")
        : req.url.startsWith("https://")
          ? "https"
          : "http";
    return `${proto}://${fwdHostRaw}`;
  }

  if (hostRaw && VALID_HOST_RE.test(hostRaw) && !hostRaw.startsWith("0.0.0.0")) {
    const proto = fwdProtoRaw === "http" || fwdProtoRaw === "https"
      ? fwdProtoRaw
      : hostRaw.toLowerCase() === fallbackUrl.host.toLowerCase()
        ? fallbackUrl.protocol.replace(":", "")
        : req.url.startsWith("https://")
          ? "https"
          : "http";
    return `${proto}://${hostRaw}`;
  }

  return fallbackUrl.origin;
}

export function createSteamLinkState(
  userId: string,
  now = Date.now()
): { nonce: string; cookieValue: string } {
  const nonce = randomBytes(24).toString("base64url");
  const exp = now + STEAM_LINK_STATE_TTL_MS;
  const payload = `${nonce}.${userId}.${exp}`;
  const sig = createHmac("sha256", getStateSecret()).update(payload).digest("base64url");
  return { nonce, cookieValue: `${payload}.${sig}` };
}

export function verifySteamLinkState(
  cookieValue: string | null | undefined,
  queryState: string | null | undefined,
  expectedUserId: string,
  now = Date.now()
): boolean {
  if (!cookieValue || !queryState) return false;
  const parts = cookieValue.split(".");
  if (parts.length !== 4) return false;
  const [nonce, userId, expStr, sig] = parts;
  if (!nonce || !userId || !expStr || !sig) return false;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp <= now) return false;
  if (!safeEqual(nonce, queryState)) return false;
  if (!safeEqual(userId, expectedUserId)) return false;

  const payload = `${nonce}.${userId}.${expStr}`;
  const expectedSig = createHmac("sha256", getStateSecret()).update(payload).digest("base64url");
  return safeEqual(sig, expectedSig);
}

export function buildSteamOpenIdRedirectUrl(returnToUrl: string, realm: string): string {
  const url = new URL(STEAM_OPENID_ENDPOINT);
  url.searchParams.set("openid.ns", "http://specs.openid.net/auth/2.0");
  url.searchParams.set("openid.mode", "checkid_setup");
  url.searchParams.set("openid.return_to", returnToUrl);
  url.searchParams.set("openid.realm", realm);
  url.searchParams.set(
    "openid.identity",
    "http://specs.openid.net/auth/2.0/identifier_select"
  );
  url.searchParams.set(
    "openid.claimed_id",
    "http://specs.openid.net/auth/2.0/identifier_select"
  );
  return url.toString();
}

export async function verifySteamOpenIdCallback(
  searchParams: URLSearchParams
): Promise<{ ok: true; steamId: string } | { ok: false; error: string }> {
  const mode = searchParams.get("openid.mode");
  if (mode !== "id_res") {
    return { ok: false, error: "Invalid OpenID mode" };
  }

  const opEndpoint = searchParams.get("openid.op_endpoint");
  if (opEndpoint && opEndpoint !== STEAM_OPENID_ENDPOINT) {
    return { ok: false, error: "Unexpected OpenID provider endpoint" };
  }

  const claimedId = searchParams.get("openid.claimed_id") || "";
  const identity = searchParams.get("openid.identity") || claimedId;
  const claimedMatch = claimedId.match(CLAIMED_ID_RE);
  const identityMatch = identity.match(CLAIMED_ID_RE);
  if (!claimedMatch || !identityMatch || claimedMatch[1] !== identityMatch[1]) {
    return { ok: false, error: "Invalid Steam OpenID claimed_id" };
  }

  const signed = searchParams.get("openid.signed");
  const sig = searchParams.get("openid.sig");
  if (!signed || !sig) {
    return { ok: false, error: "Missing OpenID signature fields" };
  }

  const body = new URLSearchParams();
  for (const [k, v] of searchParams.entries()) {
    if (k.startsWith("openid.")) {
      body.set(k, v);
    }
  }
  body.set("openid.mode", "check_authentication");

  try {
    const res = await fetch(STEAM_OPENID_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
      signal: AbortSignal.timeout(10000),
      cache: "no-store",
    });
    if (!res.ok) {
      return { ok: false, error: `Steam verification HTTP ${res.status}` };
    }
    const text = await res.text();
    if (!/^is_valid\s*:\s*true$/m.test(text)) {
      return { ok: false, error: "Steam OpenID signature verification failed" };
    }
    return { ok: true, steamId: claimedMatch[1] };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Steam verification request failed",
    };
  }
}

export interface SteamPlayerSummary {
  steamId: string;
  displayName: string;
  avatarUrl: string | null;
  visibilityState: number | null;
}

export async function fetchSteamPlayerSummary(
  steamId: string
): Promise<SteamPlayerSummary | null> {
  const apiKey = (process.env.STEAM_WEB_API_KEY || "").trim();
  if (!apiKey || !/^\d{17}$/.test(steamId)) return null;

  try {
    const url = new URL(
      "https://api.steampowered.com/ISteamUser/GetPlayerSummaries/v2/"
    );
    url.searchParams.set("key", apiKey);
    url.searchParams.set("steamids", steamId);
    const res = await fetch(url.toString(), {
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      response?: {
        players?: Array<{
          steamid?: string;
          personaname?: string;
          avatarmedium?: string;
          avatarfull?: string;
          communityvisibilitystate?: number;
        }>;
      };
    };
    const p = data.response?.players?.[0];
    if (!p) return null;
    return {
      steamId,
      displayName: p.personaname?.trim() || `Steam ${steamId.slice(-6)}`,
      avatarUrl: p.avatarmedium || p.avatarfull || null,
      visibilityState:
        typeof p.communityvisibilitystate === "number"
          ? p.communityvisibilitystate
          : null,
    };
  } catch {
    return null;
  }
}

export interface SingleSyncResult {
  ok: boolean;
  steamId: string;
  syncedCount: number;
  queuedForEnrichment: number;
  displayName: string | null;
  avatarUrl: string | null;
  visibilityState: number | null;
  warning: string | null;
}

/**
 * Syncs a single Steam user's profile summary and owned games without overwriting
 * other family members' ownership inside `games.owner_steamids_json`.
 */
export async function syncSingleSteamAccount(
  steamId: string,
  opts?: { userId?: string | null; familyId?: string | null; isPrimary?: boolean }
): Promise<SingleSyncResult> {
  const apiKey = (process.env.STEAM_WEB_API_KEY || "").trim();
  const now = Date.now();
  const summary = await fetchSteamPlayerSummary(steamId);

  const existingAcc = db
    .select()
    .from(accounts)
    .where(eq(accounts.steamId, steamId))
    .get();

  const resolvedName =
    summary?.displayName || existingAcc?.displayName || `Steam ${steamId.slice(-6)}`;
  const resolvedAvatar = summary?.avatarUrl ?? existingAcc?.avatarUrl ?? null;
  const resolvedVis = summary?.visibilityState ?? existingAcc?.visibilityState ?? null;

  if (existingAcc) {
    db.update(accounts)
      .set({
        displayName: resolvedName,
        avatarUrl: resolvedAvatar,
        visibilityState: resolvedVis,
        linkedUserId: opts?.userId ?? existingAcc.linkedUserId,
        familyGroupId:
          opts?.familyId !== undefined ? opts.familyId : existingAcc.familyGroupId,
        isPrimary:
          opts?.isPrimary !== undefined
            ? opts.isPrimary
              ? 1
              : existingAcc.isPrimary
            : existingAcc.isPrimary,
      })
      .where(eq(accounts.steamId, steamId))
      .run();
  }

  if (opts?.userId && summary?.displayName) {
    db.update(users)
      .set({ displayName: summary.displayName, updatedAt: now })
      .where(eq(users.id, opts.userId))
      .run();
  }

  if (!apiKey) {
    invalidateLibraryCache();
    return {
      ok: false,
      steamId,
      syncedCount: 0,
      queuedForEnrichment: 0,
      displayName: resolvedName,
      avatarUrl: resolvedAvatar,
      visibilityState: resolvedVis,
      warning: "STEAM_WEB_API_KEY is not configured on the server.",
    };
  }

  if (resolvedVis !== null && resolvedVis !== 3) {
    invalidateLibraryCache();
    return {
      ok: false,
      steamId,
      syncedCount: 0,
      queuedForEnrichment: 0,
      displayName: resolvedName,
      avatarUrl: resolvedAvatar,
      visibilityState: resolvedVis,
      warning:
        "Steam profile is not public. Set Profile & Game Details to Public on Steam, then click Sync My Games.",
    };
  }

  try {
    const owned = await fetchPublicOwnedGames(steamId, apiKey);
    let syncedCount = 0;
    let queued = 0;

    db.transaction(() => {
      for (const g of owned) {
        if (!g || typeof g.appid !== "number" || g.appid <= 0) continue;
        const appid = g.appid;
        const playtime = Math.max(0, g.playtime_forever ?? 0);
        const lastPlayed = g.rtime_last_played ? g.rtime_last_played * 1000 : null;
        const name = g.name?.trim() || `Steam App ${appid}`;

        const existing = db
          .select({
            name: games.name,
            ownerSteamidsJson: games.ownerSteamidsJson,
            playtimeMinutes: games.playtimeMinutes,
            lastPlayedAt: games.lastPlayedAt,
            enrichedAt: games.enrichedAt,
            source: games.source,
          })
          .from(games)
          .where(eq(games.appid, appid))
          .get();

        if (!existing) {
          db.insert(games)
            .values({
              appid,
              name,
              headerImage: steamHeaderUrl(appid),
              source: opts?.isPrimary ? "own" : "family",
              ownerSteamidsJson: JSON.stringify([steamId]),
              copyCount: 1,
              playable: 1,
              playtimeMinutes: playtime,
              lastPlayedAt: lastPlayed,
            })
            .run();
        } else {
          const currentOwners = safeJsonParse<string[]>(existing.ownerSteamidsJson, []);
          const ownerSet = new Set(currentOwners);
          ownerSet.add(steamId);
          const mergedOwners = Array.from(ownerSet);
          const nextPlaytime = Math.max(existing.playtimeMinutes ?? 0, playtime);
          const nextLastPlayed =
            lastPlayed && (!existing.lastPlayedAt || lastPlayed > existing.lastPlayedAt)
              ? lastPlayed
              : existing.lastPlayedAt;
          const nextName =
            existing.name.startsWith("Steam App ") && g.name ? name : existing.name;

          db.update(games)
            .set({
              name: nextName,
              ownerSteamidsJson: JSON.stringify(mergedOwners),
              copyCount: mergedOwners.length,
              playtimeMinutes: nextPlaytime,
              lastPlayedAt: nextLastPlayed,
              source: opts?.isPrimary ? "own" : existing.source,
            })
            .where(eq(games.appid, appid))
            .run();
        }

        const needsEnrich =
          !existing?.enrichedAt || now - existing.enrichedAt > APP_CONFIG.ENRICH_TTL_MS;
        if (needsEnrich) {
          db.insert(enrichQueue)
            .values({
              appid,
              status: "pending",
              attempts: 0,
              lastError: null,
              nextRetryAt: null,
            })
            .onConflictDoUpdate({
              target: enrichQueue.appid,
              set: {
                status: "pending",
                lastError: null,
                nextRetryAt: null,
              },
            })
            .run();
          queued++;
        }
        syncedCount++;
      }

      db.update(accounts)
        .set({ lastSyncedAt: now })
        .where(eq(accounts.steamId, steamId))
        .run();
    });

    invalidateLibraryCache();
    return {
      ok: true,
      steamId,
      syncedCount,
      queuedForEnrichment: queued,
      displayName: resolvedName,
      avatarUrl: resolvedAvatar,
      visibilityState: resolvedVis,
      warning:
        syncedCount === 0
          ? "No games returned. Ensure Game Details are set to Public in Steam Privacy Settings."
          : null,
    };
  } catch (err) {
    invalidateLibraryCache();
    return {
      ok: false,
      steamId,
      syncedCount: 0,
      queuedForEnrichment: 0,
      displayName: resolvedName,
      avatarUrl: resolvedAvatar,
      visibilityState: resolvedVis,
      warning:
        err instanceof Error ? err.message : "Failed to sync owned games from Steam.",
    };
  }
}

export const STEAM_LOGIN_STATE_COOKIE = "sd_steam_login_state";

export function createLoginStateCookie(now = Date.now()): { nonce: string; cookieValue: string } {
  const nonce = randomBytes(24).toString("base64url");
  const exp = now + STEAM_LINK_STATE_TTL_MS;
  const payload = `login.${nonce}.${exp}`;
  const sig = createHmac("sha256", getStateSecret()).update(payload).digest("base64url");
  return { nonce, cookieValue: `${payload}.${sig}` };
}

export function verifyLoginStateCookie(
  cookieValue: string | null | undefined,
  queryState: string | null | undefined,
  now = Date.now()
): boolean {
  if (!cookieValue || !queryState) return false;
  const parts = cookieValue.split(".");
  if (parts.length !== 4 || parts[0] !== "login") return false;
  const [, nonce, expStr, sig] = parts;
  if (!nonce || !expStr || !sig) return false;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp <= now) return false;
  if (!safeEqual(nonce, queryState)) return false;
  const payload = `login.${nonce}.${expStr}`;
  const expectedSig = createHmac("sha256", getStateSecret()).update(payload).digest("base64url");
  return safeEqual(sig, expectedSig);
}
