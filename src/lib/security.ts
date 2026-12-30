/**
 * Shared security & resilience helpers: bounded caches, sliding-window rate limits,
 * trusted client IP extraction, singleflight request coalescing, and HTTPS allowlisting.
 */

export interface BoundedCache<K, V> {
  get: (key: K) => V | undefined;
  set: (key: K, value: V) => void;
  delete: (key: K) => boolean;
  clear: () => void;
  size: () => number;
}

export function createBoundedCache<K, V>(opts: {
  maxEntries: number;
  ttlMs: number;
}): BoundedCache<K, V> {
  const maxEntries = Math.max(1, opts.maxEntries);
  const ttlMs = Math.max(1, opts.ttlMs);
  const store = new Map<K, { value: V; expiresAt: number }>();

  const pruneExpired = (now: number) => {
    for (const [k, entry] of store.entries()) {
      if (entry.expiresAt <= now) store.delete(k);
    }
  };

  return {
    get(key: K): V | undefined {
      const entry = store.get(key);
      if (!entry) return undefined;
      if (entry.expiresAt <= Date.now()) {
        store.delete(key);
        return undefined;
      }
      store.delete(key);
      store.set(key, entry);
      return entry.value;
    },
    set(key: K, value: V): void {
      const now = Date.now();
      if (store.has(key)) store.delete(key);
      if (store.size >= maxEntries) {
        pruneExpired(now);
      }
      while (store.size >= maxEntries) {
        const oldestKey = store.keys().next().value;
        if (oldestKey === undefined) break;
        store.delete(oldestKey);
      }
      store.set(key, { value, expiresAt: now + ttlMs });
    },
    delete(key: K): boolean {
      return store.delete(key);
    },
    clear(): void {
      store.clear();
    },
    size(): number {
      return store.size;
    },
  };
}

const MAX_RATE_LIMIT_BUCKETS = 10_000;
const rateLimitBuckets = new Map<string, number[]>();

function pruneRateLimitBuckets(now: number, windowMs: number): void {
  for (const [key, timestamps] of rateLimitBuckets.entries()) {
    const cutoff = now - windowMs;
    if (timestamps.length === 0 || timestamps[timestamps.length - 1] <= cutoff) {
      rateLimitBuckets.delete(key);
    }
  }
  while (rateLimitBuckets.size >= MAX_RATE_LIMIT_BUCKETS) {
    const oldestKey = rateLimitBuckets.keys().next().value;
    if (oldestKey === undefined) break;
    rateLimitBuckets.delete(oldestKey);
  }
}

export function checkRateLimit(
  bucket: string,
  clientKey: string,
  opts: { limit: number; windowMs: number },
  now = Date.now()
): { ok: boolean; retryAfterSec: number } {
  const { limit, windowMs } = opts;
  const fullKey = `${bucket}:${clientKey}`;
  if (rateLimitBuckets.size > 500) {
    pruneRateLimitBuckets(now, windowMs);
  }
  const cutoff = now - windowMs;
  const existing = rateLimitBuckets.get(fullKey) ?? [];
  const active = existing.filter((ts) => ts > cutoff);

  if (active.length >= limit) {
    rateLimitBuckets.set(fullKey, active);
    const oldestActive = active[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((oldestActive + windowMs - now) / 1000));
    return { ok: false, retryAfterSec };
  }

  active.push(now);
  rateLimitBuckets.delete(fullKey);
  rateLimitBuckets.set(fullKey, active);
  return { ok: true, retryAfterSec: 0 };
}

export function getTrustedClientIp(req: Request): string {
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) {
    const parts = fwd
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length > 0) return parts[parts.length - 1];
  }
  return "local";
}

const g = globalThis as typeof globalThis & {
  __squadDeckSingleflight?: Map<string, Promise<unknown>>;
};

export async function singleflight<T>(key: string, fn: () => Promise<T>): Promise<T> {
  if (!g.__squadDeckSingleflight) {
    g.__squadDeckSingleflight = new Map<string, Promise<unknown>>();
  }
  const existing = g.__squadDeckSingleflight.get(key);
  if (existing) return existing as Promise<T>;

  const task = fn().finally(() => {
    g.__squadDeckSingleflight?.delete(key);
  });
  g.__squadDeckSingleflight.set(key, task);
  return task;
}

const IPV4_LITERAL_RE = /^\d{1,3}(?:\.\d{1,3}){3}$/;

export function assertAllowedHttpsUrl(
  raw: string,
  allowedHosts: string[],
  opts?: { allowSubdomains?: boolean }
): URL {
  const url = new URL(raw);
  if (url.protocol !== "https:") {
    throw new Error("Only https:// URLs are allowed.");
  }
  if (url.username || url.password) {
    throw new Error("URLs with embedded credentials are not allowed.");
  }
  if (url.port && url.port !== "443") {
    throw new Error("Only standard HTTPS port 443 is allowed.");
  }
  const hostname = url.hostname.toLowerCase().replace(/\.+$/, "");
  if (!hostname || hostname.includes(":") || IPV4_LITERAL_RE.test(hostname)) {
    throw new Error("IP literals are not allowed.");
  }
  const allowSubdomains = Boolean(opts?.allowSubdomains);
  const allowed = allowedHosts.some((entry) => {
    const target = entry.toLowerCase().replace(/\.+$/, "");
    if (!target) return false;
    return hostname === target || (allowSubdomains && hostname.endsWith(`.${target}`));
  });
  if (!allowed) {
    throw new Error(`Host "${hostname}" is not in the allowed host list.`);
  }
  return url;
}

export async function readResponseTextWithLimit(
  res: Response,
  maxBytes: number
): Promise<string> {
  if (!res.body) return "";
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let totalBytes = 0;
  let out = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel().catch(() => {});
        throw new Error(`Response exceeded ${maxBytes} bytes limit.`);
      }
      out += decoder.decode(value, { stream: true });
    }
    out += decoder.decode();
    return out;
  } finally {
    reader.releaseLock();
  }
}
