import {
  createHash,
  createHmac,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import { NextResponse } from "next/server";
import { eq, lt } from "drizzle-orm";
import { db, getSqlite } from "@/db";
import { accounts, families, familyMembers, sessions, users } from "@/db/schema";

export const ADMIN_COOKIE_NAME = "sd_admin_session";
export const FRIEND_COOKIE_NAME = "sd_friend_session";
export const USER_COOKIE_NAME = "sd_user_session";

const SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours (PIN sessions)
export const USER_SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days (user login sessions)
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 60 * 1000; // 1 minute
const MAX_RATE_LIMIT_ENTRIES = 10_000;
const SCRYPT_KEYLEN = 64;

const INVITE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export type UserRole = "host" | "member";
export type FamilyRole = "head" | "member";

export interface SessionUser {
  id: string;
  username: string;
  displayName: string;
  role: UserRole; // "host" when family head (backwards compatibility)
  familyId: string | null;
  familyName: string | null;
  familyRole: FamilyRole | null;
  familyInviteCode: string | null;
  familyGroupId: string | null;
  steamId: string | null;
  steamDisplayName: string | null;
  steamAvatarUrl: string | null;
  steamIsPrimary: boolean;
  steamVerified: boolean;
  steamVisibilityState: number | null;
  ownedGameCount: number;
}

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
 * Production fails closed: server management requires a signed-in user session OR explicit Admin PIN.
 */
export function isAdminAuthRequired(): boolean {
  return isAdminPinConfigured() || hasAnyUsers() || process.env.NODE_ENV === "production";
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

// ---------------------------------------------------------------------------
// Invite Code Generation (8-char unambiguous uppercase alphanumeric)
// ---------------------------------------------------------------------------

export function generateInviteCode(length = 8): string {
  const bytes = randomBytes(length * 2);
  let out = "";
  for (let i = 0; i < bytes.length && out.length < length; i++) {
    out += INVITE_ALPHABET[bytes[i] % INVITE_ALPHABET.length];
  }
  return out;
}

export function generateUniqueInviteCode(): string {
  for (let i = 0; i < 12; i++) {
    const code = generateInviteCode(8);
    const exists = db
      .select({ id: families.id })
      .from(families)
      .where(eq(families.inviteCode, code))
      .get();
    if (!exists) return code;
  }
  return generateInviteCode(10);
}

// ---------------------------------------------------------------------------
// Password Hashing (salted scrypt + constant-time compare)
// ---------------------------------------------------------------------------

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(password, salt, SCRYPT_KEYLEN).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const derived = scryptSync(password, salt, SCRYPT_KEYLEN);
    const expected = Buffer.from(expectedHex, "hex");
    if (derived.length !== expected.length) return false;
    return timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

export function hashSessionToken(rawToken: string): string {
  return createHash("sha256").update(rawToken).digest("hex");
}

// ---------------------------------------------------------------------------
// DB-Backed User Sessions
// ---------------------------------------------------------------------------

export function getUserCount(): number {
  try {
    const row = getSqlite()
      .query("SELECT COUNT(*) AS cnt FROM users")
      .get() as { cnt: number } | null;
    return Number(row?.cnt ?? 0);
  } catch {
    return 0;
  }
}

export function hasAnyUsers(): boolean {
  return getUserCount() > 0;
}

export function countOwnedGamesForSteamId(steamId: string | null): number {
  if (!steamId) return 0;
  try {
    const pattern = `%"${steamId}"%`;
    const row = getSqlite()
      .query("SELECT COUNT(*) AS cnt FROM games WHERE owner_steamids_json LIKE ?")
      .get(pattern) as { cnt: number } | null;
    return Number(row?.cnt ?? 0);
  } catch {
    return 0;
  }
}

export function createUserSession(
  userId: string,
  now = Date.now()
): { token: string; expiresAt: number } {
  try {
    db.delete(sessions).where(lt(sessions.expiresAt, now)).run();
  } catch {
    // ignore cleanup error
  }

  const token = randomBytes(32).toString("base64url");
  const tokenHash = hashSessionToken(token);
  const expiresAt = now + USER_SESSION_TTL_MS;

  db.insert(sessions)
    .values({
      tokenHash,
      userId,
      expiresAt,
      createdAt: now,
    })
    .run();

  return { token, expiresAt };
}

export function deleteUserSession(rawToken: string | null | undefined): void {
  if (!rawToken) return;
  try {
    const tokenHash = hashSessionToken(rawToken);
    db.delete(sessions).where(eq(sessions.tokenHash, tokenHash)).run();
  } catch {
    // ignore
  }
}

export function deleteAllUserSessions(userId: string): void {
  try {
    db.delete(sessions).where(eq(sessions.userId, userId)).run();
  } catch {
    // ignore
  }
}

export function getSessionUser(req: Request, now = Date.now()): SessionUser | null {
  const rawToken = extractCookieValue(req.headers.get("cookie"), USER_COOKIE_NAME);
  if (!rawToken || rawToken.length < 16) return null;

  try {
    const tokenHash = hashSessionToken(rawToken);
    const session = db
      .select({
        userId: sessions.userId,
        expiresAt: sessions.expiresAt,
      })
      .from(sessions)
      .where(eq(sessions.tokenHash, tokenHash))
      .get();

    if (!session) return null;
    if (session.expiresAt <= now) {
      db.delete(sessions).where(eq(sessions.tokenHash, tokenHash)).run();
      return null;
    }

    const user = db
      .select({
        id: users.id,
        username: users.username,
        displayName: users.displayName,
        role: users.role,
        familyGroupId: users.familyGroupId,
        steamId: users.steamId,
      })
      .from(users)
      .where(eq(users.id, session.userId))
      .get();

    if (!user) return null;

    const membership = db
      .select({
        familyId: familyMembers.familyId,
        role: familyMembers.role,
      })
      .from(familyMembers)
      .where(eq(familyMembers.userId, user.id))
      .get();

    const family = membership
      ? db
          .select({
            id: families.id,
            name: families.name,
            inviteCode: families.inviteCode,
            steamFamilyGroupId: families.steamFamilyGroupId,
          })
          .from(families)
          .where(eq(families.id, membership.familyId))
          .get()
      : null;

    const familyRole: FamilyRole | null = membership
      ? membership.role === "head"
        ? "head"
        : "member"
      : null;

    const steamAcc = user.steamId
      ? db
          .select({
            displayName: accounts.displayName,
            avatarUrl: accounts.avatarUrl,
            isPrimary: accounts.isPrimary,
            familyGroupId: accounts.familyGroupId,
            isVerified: accounts.isVerified,
            visibilityState: accounts.visibilityState,
          })
          .from(accounts)
          .where(eq(accounts.steamId, user.steamId))
          .get()
      : null;

    const compatRole: UserRole =
      familyRole === "head" || user.role === "host" ? "host" : "member";

    return {
      id: user.id,
      username: user.username,
      displayName: user.displayName,
      role: compatRole,
      familyId: family?.id ?? null,
      familyName: family?.name ?? null,
      familyRole,
      familyInviteCode: family && familyRole === "head" ? family.inviteCode : null,
      familyGroupId: family?.id || user.familyGroupId || steamAcc?.familyGroupId || null,
      steamId: user.steamId,
      steamDisplayName: steamAcc?.displayName ?? null,
      steamAvatarUrl: steamAcc?.avatarUrl ?? null,
      steamIsPrimary: Boolean(steamAcc?.isPrimary) || familyRole === "head",
      steamVerified: Boolean(steamAcc?.isVerified),
      steamVisibilityState: steamAcc?.visibilityState ?? null,
      ownedGameCount: countOwnedGamesForSteamId(user.steamId),
    };
  } catch {
    return null;
  }
}

export function setUserSessionCookie(
  res: NextResponse,
  token: string,
  req: Request
): void {
  res.cookies.set(USER_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttpsRequest(req),
    path: "/",
    maxAge: Math.floor(USER_SESSION_TTL_MS / 1000),
  });
}

export function clearUserSessionCookie(res: NextResponse, req: Request): void {
  res.cookies.set(USER_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttpsRequest(req),
    path: "/",
    maxAge: 0,
  });
}

export function requireUserAuth(
  req: Request
): { user: SessionUser; error: null } | { user: null; error: NextResponse } {
  if (req.method !== "GET" && req.method !== "HEAD" && req.method !== "OPTIONS") {
    const csrfError = assertSameOrigin(req);
    if (csrfError) return { user: null, error: csrfError };
  }
  const user = getSessionUser(req);
  if (!user) {
    return {
      user: null,
      error: NextResponse.json(
        { error: "Authentication required. Please sign in first.", authRequired: true },
        { status: 401 }
      ),
    };
  }
  return { user, error: null };
}

/**
 * Checks whether the request carries a valid legacy Admin PIN cookie (NOT a regular user session).
 */
export function isRequestAdminPinAuthenticated(req: Request): boolean {
  if (!isAdminPinConfigured()) return false;
  const token = extractCookieValue(req.headers.get("cookie"), ADMIN_COOKIE_NAME);
  return verifyAdminSessionToken(token);
}

/**
 * Checks whether the caller is a Family Head (for the target family, if specified) OR holds a valid Admin PIN session.
 */
export function isRequestFamilyHead(
  req: Request,
  targetFamilyId?: string | null
): boolean {
  if (isRequestAdminPinAuthenticated(req)) return true;
  const user = getSessionUser(req);
  if (!user || !user.familyId || user.familyRole !== "head") return false;
  if (targetFamilyId && user.familyId !== targetFamilyId) return false;
  return true;
}

/**
 * Gate for Family member management (add/remove/change role/transfer head/regenerate invite).
 * Requires `familyRole === "head"` (in the target family) OR a valid Admin PIN cookie.
 */
export function requireFamilyHeadAuth(
  req: Request,
  targetFamilyId?: string | null
):
  | { user: SessionUser | null; isPinAdmin: boolean; error: null }
  | { user: null; isPinAdmin: false; error: NextResponse } {
  if (req.method !== "GET" && req.method !== "HEAD" && req.method !== "OPTIONS") {
    const csrfError = assertSameOrigin(req);
    if (csrfError) return { user: null, isPinAdmin: false, error: csrfError };
  }

  const isPinAdmin = isRequestAdminPinAuthenticated(req);
  const user = getSessionUser(req);

  if (isPinAdmin) {
    return { user, isPinAdmin: true, error: null };
  }

  if (!user) {
    return {
      user: null,
      isPinAdmin: false,
      error: NextResponse.json(
        { error: "Family Head sign-in or Admin PIN required.", authRequired: true },
        { status: 401 }
      ),
    };
  }

  if (!user.familyId || user.familyRole !== "head") {
    return {
      user: null,
      isPinAdmin: false,
      error: NextResponse.json(
        { error: "Only the Family Head can manage family members and invites." },
        { status: 403 }
      ),
    };
  }

  if (targetFamilyId && user.familyId !== targetFamilyId) {
    return {
      user: null,
      isPinAdmin: false,
      error: NextResponse.json(
        { error: "You do not have permission to manage another family." },
        { status: 403 }
      ),
    };
  }

  return { user, isPinAdmin: false, error: null };
}

/**
 * Alias kept for backwards compatibility with any callers using requireHostOrAdminAuth.
 */
export function requireHostOrAdminAuth(req: Request): NextResponse | null {
  return requireAdminAuth(req);
}

export function pruneExpiredSessions(now = Date.now()): void {
  try {
    db.delete(sessions).where(lt(sessions.expiresAt, now)).run();
  } catch {
    // ignore
  }
}

// ---------------------------------------------------------------------------
// Legacy PIN Session Tokens (kept working alongside user accounts)
// ---------------------------------------------------------------------------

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
  if (isRequestAdminAuthenticated(req)) return true;
  if (getSessionUser(req) !== null) return true;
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

/**
 * v2.0 server access policy:
 * ANY valid signed-in user (in a Family or registered solo) OR a valid Admin PIN cookie
 * is authorized to manage/start/stop/create servers.
 */
export function isRequestAdminAuthenticated(req: Request): boolean {
  if (getSessionUser(req) !== null) return true;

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

  if (isRequestAdminAuthenticated(req)) return null;

  if (!isAdminPinConfigured() && !hasAnyUsers()) {
    return NextResponse.json(
      {
        error:
          "Server management is locked. Sign in or register at /login, or set SQUAD_DECK_ADMIN_PIN.",
        authRequired: true,
        pinConfigured: false,
      },
      { status: 503 }
    );
  }

  return NextResponse.json(
    {
      error: "Sign in or Admin PIN required. Please sign in at /login or unlock Server Deck.",
      authRequired: true,
      pinConfigured: isAdminPinConfigured(),
    },
    { status: 401 }
  );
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
