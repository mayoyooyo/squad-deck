import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";

export const ADMIN_COOKIE_NAME = "sd_admin_session";
export const FRIEND_COOKIE_NAME = "sd_friend_session";
const SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 60 * 1000; // 1 minute
const MAX_RATE_LIMIT_ENTRIES = 10_000;

interface RateLimitEntry {
  count: number;
  lockedUntil: number;
}

const failedAttempts = new Map<string, RateLimitEntry>();

export function getConfiguredAdminPin(): string {
  return (process.env.SQUAD_DECK_ADMIN_PIN || process.env.ADMIN_PIN || "").trim();
}

export function getConfiguredFriendPin(): string {
  return (process.env.SQUAD_DECK_FRIEND_PIN || process.env.FRIEND_PIN || "").trim();
}

export function isAdminPinConfigured(): boolean {
  return getConfiguredAdminPin().length > 0;
}

export function isFriendPinConfigured(): boolean {
  return getConfiguredFriendPin().length > 0;
}

/**
 * Production fails closed: server management requires an explicit ADMIN_PIN.
 * Local dev allows unblocked testing when no PIN is configured, while locking immediately once set.
 */
export function isAdminAuthRequired(): boolean {
  return isAdminPinConfigured() || process.env.NODE_ENV === "production";
}

function getSigningKey(role: "admin" | "friend" = "admin"): string {
  const explicit = (process.env.SQUAD_DECK_SESSION_SECRET || "").trim();
  const pin = role === "admin" ? getConfiguredAdminPin() : getConfiguredFriendPin();
  return explicit ? `${explicit}:${role}:${pin}` : `squad-deck-${role}:${pin}`;
}

function safeEqual(aStr: string, bStr: string): boolean {
  const a = Buffer.from(aStr);
  const b = Buffer.from(bStr);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function signRoleSessionToken(role: "admin" | "friend", now = Date.now()): string {
  const exp = now + SESSION_TTL_MS;
  const payload = `${role}.${exp}`;
  const sig = createHmac("sha256", getSigningKey(role)).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

export function signAdminSessionToken(now = Date.now()): string {
  return signRoleSessionToken("admin", now);
}

export function verifyRoleSessionToken(
  role: "admin" | "friend",
  token: string | undefined | null,
  now = Date.now()
): boolean {
  const configured = role === "admin" ? isAdminPinConfigured() : isFriendPinConfigured();
  if (!token || !configured) return false;
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== role) return false;
  const exp = Number(parts[1]);
  if (!Number.isFinite(exp) || exp <= now) return false;

  const payload = `${parts[0]}.${parts[1]}`;
  const expectedSig = createHmac("sha256", getSigningKey(role))
    .update(payload)
    .digest("base64url");

  return safeEqual(parts[2], expectedSig);
}

export function verifyAdminSessionToken(
  token: string | undefined | null,
  now = Date.now()
): boolean {
  return verifyRoleSessionToken("admin", token, now);
}

export function verifyAdminPinValue(candidate: string): boolean {
  const configured = getConfiguredAdminPin();
  if (!configured) return false;
  return safeEqual(candidate.trim(), configured);
}

export function verifyFriendPinValue(candidate: string): boolean {
  const configured = getConfiguredFriendPin();
  if (!configured) return false;
  return safeEqual(candidate.trim(), configured);
}

export function isRequestFriendWakeAllowed(req: Request): boolean {
  // Admin always has wake permission
  if (isRequestAdminAuthenticated(req)) return true;
  if (!isFriendPinConfigured()) return false;
  const token = extractCookieValue(req.headers.get("cookie"), FRIEND_COOKIE_NAME);
  return verifyRoleSessionToken("friend", token);
}

export function extractCookieValue(
  cookieHeader: string | null,
  name: string
): string | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(";");
  for (const part of parts) {
    const eqIdx = part.indexOf("=");
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim();
    if (key === name) {
      return decodeURIComponent(part.slice(eqIdx + 1).trim());
    }
  }
  return null;
}

export function isRequestAdminAuthenticated(req: Request): boolean {
  if (!isAdminAuthRequired()) return true;
  if (!isAdminPinConfigured()) return false;
  const token = extractCookieValue(req.headers.get("cookie"), ADMIN_COOKIE_NAME);
  return verifyAdminSessionToken(token);
}

/**
 * Returns a 401/503 NextResponse if the request is not authorized for server management,
 * or null when allowed to proceed.
 */
export function requireAdminAuth(req: Request): NextResponse | null {
  if (req.method !== "GET" && req.method !== "HEAD" && req.method !== "OPTIONS") {
    const csrfError = assertSameOrigin(req);
    if (csrfError) return csrfError;
  }
  if (!isAdminAuthRequired()) return null;

  if (!isAdminPinConfigured()) {
    return NextResponse.json(
      {
        error:
          "Server management is locked because SQUAD_DECK_ADMIN_PIN is not configured in the environment.",
        authRequired: true,
        pinConfigured: false,
      },
      { status: 503 }
    );
  }

  if (!isRequestAdminAuthenticated(req)) {
    return NextResponse.json(
      {
        error: "Admin PIN required. Please unlock Server Deck first.",
        authRequired: true,
        pinConfigured: true,
      },
      { status: 401 }
    );
  }

  return null;
}

export function getClientKey(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return req.headers.get("x-real-ip") || "local";
}

export function prunePinRateLimits(now = Date.now()): void {
  for (const [key, entry] of failedAttempts.entries()) {
    if (entry.lockedUntil > 0 && entry.lockedUntil <= now) {
      failedAttempts.delete(key);
    }
  }
  if (failedAttempts.size > MAX_RATE_LIMIT_ENTRIES) {
    const excess = failedAttempts.size - MAX_RATE_LIMIT_ENTRIES;
    let removed = 0;
    for (const key of failedAttempts.keys()) {
      failedAttempts.delete(key);
      removed++;
      if (removed >= excess) break;
    }
  }
}

export function checkPinRateLimit(
  clientKey: string,
  now = Date.now()
): { allowed: true } | { allowed: false; retryAfterSeconds: number } {
  if (failedAttempts.size > 500) prunePinRateLimits(now);
  const entry = failedAttempts.get(clientKey);
  if (!entry) return { allowed: true };
  if (entry.lockedUntil > now) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((entry.lockedUntil - now) / 1000)),
    };
  }
  if (entry.lockedUntil > 0 && entry.lockedUntil <= now) {
    failedAttempts.delete(clientKey);
  }
  return { allowed: true };
}

export function recordPinFailure(clientKey: string, now = Date.now()): void {
  prunePinRateLimits(now);
  const prev = failedAttempts.get(clientKey);
  const nextCount = (prev?.count ?? 0) + 1;
  failedAttempts.set(clientKey, {
    count: nextCount,
    lockedUntil: nextCount >= MAX_FAILED_ATTEMPTS ? now + LOCKOUT_MS : 0,
  });
}

export function getPinRateLimitMapSize(): number {
  return failedAttempts.size;
}

export function clearPinFailures(clientKey: string): void {
  failedAttempts.delete(clientKey);
}

export function isHttpsRequest(req: Request): boolean {
  const proto = req.headers.get("x-forwarded-proto");
  if (proto) return proto.split(",")[0].trim().toLowerCase() === "https";
  return req.url.startsWith("https://");
}

/**
 * Lightweight CSRF Origin check for cookie-authenticated mutating routes.
 * Allows requests with no Origin header (CLI / server-to-server / unit tests);
 * rejects cross-origin browser requests with 403.
 */
export function assertSameOrigin(req: Request): NextResponse | null {
  const origin = req.headers.get("origin");
  if (!origin) return null;
  let originHost = "";
  try {
    originHost = new URL(origin).host.toLowerCase();
  } catch {
    return NextResponse.json({ error: "Invalid Origin header" }, { status: 403 });
  }
  const forwardedHost = req.headers.get("x-forwarded-host")?.split(",")[0].trim().toLowerCase();
  const hostHeader = req.headers.get("host")?.trim().toLowerCase();
  let urlHost = "";
  try {
    urlHost = new URL(req.url).host.toLowerCase();
  } catch {
    // ignore malformed URL
  }
  const expected = forwardedHost || hostHeader || urlHost;
  if (expected && originHost !== expected) {
    return NextResponse.json(
      { error: "Cross-origin request rejected" },
      { status: 403 }
    );
  }
  return null;
}
