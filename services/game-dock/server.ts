import { timingSafeEqual } from "node:crypto";
import { createSocket } from "node:dgram";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { connect } from "node:net";
import { cpus, freemem, totalmem } from "node:os";
import { join, resolve, sep } from "node:path";

const VERSION = "2.1.0";
const PORT = Math.max(1, Number(process.env.PORT || 4090));
const AGENT_TOKEN = (process.env.GAME_DOCK_AGENT_TOKEN || "").trim();
const DATA_ROOT = resolve(process.env.GAME_DOCK_DATA_ROOT || "/srv/squad-deck");
const HOST_DATA_ROOT = (process.env.GAME_DOCK_HOST_DATA_ROOT || "").trim().replace(/\/+$/, "");
const PROBE_HOST = (process.env.GAME_DOCK_PROBE_HOST || "host.docker.internal").trim();
const BACKUP_ROOT = join(DATA_ROOT, "backups");
const SERVERS_ROOT = join(DATA_ROOT, "servers");
const POLL_INTERVAL_MS = Math.max(
  15_000,
  Number(process.env.GAME_DOCK_POLL_INTERVAL_MS || 60_000)
);
const BACKUP_INTERVAL_MS = Math.max(
  60_000,
  Number(process.env.GAME_DOCK_BACKUP_INTERVAL_MS || 24 * 60 * 60 * 1000)
);
const BACKUP_HOUR_RAW = (process.env.GAME_DOCK_BACKUP_HOUR || "").trim();
const BACKUP_HOUR =
  BACKUP_HOUR_RAW !== "" && Number.isInteger(Number(BACKUP_HOUR_RAW))
    ? Math.min(23, Math.max(0, Number(BACKUP_HOUR_RAW)))
    : null;
const STATUS_CACHE_TTL_MS = 10_000;
const STATS_CACHE_TTL_MS = 10_000;
const OVERVIEW_CACHE_TTL_MS = 5_000;
const DOCKER_VERSION_CACHE_TTL_MS = 60_000;
const MAX_JSON_BODY_BYTES = 1024 * 1024; // 1 MB
const SAFE_ID_RE = /^[a-z0-9][a-z0-9-]{0,48}$/;
const SAFE_BACKUP_NAME_RE = /^[a-z0-9][a-z0-9-]*-\d{4}-\d{2}-\d{2}T[\d-]+Z\.tar\.gz$/;

function isSafeBackupFilename(name: string): boolean {
  if (!name || name.includes("..") || name.includes("/") || name.includes("\\") || name.includes("\0")) {
    return false;
  }
  return SAFE_BACKUP_NAME_RE.test(name);
}

function hasControlInjection(value: unknown): boolean {
  return typeof value === "string" && /[\r\n\0]/.test(value);
}

function validateSpecConfig(spec: {
  id?: string;
  name?: string;
  catalogId?: string;
  config?: Record<string, string>;
  composeYaml?: string;
}): string | null {
  if (spec.id && hasControlInjection(spec.id)) return "Invalid control characters in id";
  if (spec.name && hasControlInjection(spec.name)) return "Invalid control characters in name";
  if (spec.catalogId && hasControlInjection(spec.catalogId)) {
    return "Invalid control characters in catalogId";
  }
  if (spec.composeYaml && spec.composeYaml.includes("\0")) {
    return "Invalid null byte in composeYaml";
  }
  if (spec.config && typeof spec.config === "object") {
    for (const [k, v] of Object.entries(spec.config)) {
      if (hasControlInjection(k) || hasControlInjection(String(v ?? ""))) {
        return `Invalid control characters in config entry "${k}"`;
      }
    }
  }
  return null;
}

async function readJsonBody<T>(
  req: Request,
  opts?: { allowEmpty?: boolean }
): Promise<{ ok: true; data: T } | { ok: false; status: number; error: string }> {
  const clRaw = req.headers.get("content-length");
  if (clRaw !== null) {
    const cl = Number(clRaw);
    if (Number.isFinite(cl) && cl > MAX_JSON_BODY_BYTES) {
      return { ok: false, status: 413, error: "Request body exceeds 1 MB limit" };
    }
  }
  if (!req.body) {
    return opts?.allowEmpty
      ? { ok: true, data: {} as T }
      : { ok: false, status: 400, error: "Request body required" };
  }
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_JSON_BODY_BYTES) {
        await reader.cancel().catch(() => {});
        return { ok: false, status: 413, error: "Request body exceeds 1 MB limit" };
      }
      chunks.push(value);
    }
  } catch {
    return { ok: false, status: 400, error: "Failed to read request body" };
  }
  if (total === 0) {
    return opts?.allowEmpty
      ? { ok: true, data: {} as T }
      : { ok: false, status: 400, error: "Request body required" };
  }
  const text = Buffer.concat(chunks).toString("utf8");
  try {
    return { ok: true, data: JSON.parse(text) as T };
  } catch {
    return { ok: false, status: 400, error: "Invalid JSON body" };
  }
}
const CORE_KEEPER_SESSION_RE = /Started session with info:\s*([A-Za-z0-9]{8,40})/;
const CORE_KEEPER_CONNECT_RE = /Connected to userid:(\d+)/;
const CORE_KEEPER_DISCONNECT_RE = /Disconnected from userid:(\d+)/;

interface ContainerStats {
  cpuPct: number;
  memUsageMb: number;
  memLimitMb: number;
  uptime: string;
}

interface HostMetrics {
  hostRamMb: number;
  usedRamMb: number;
  availableRamMb: number;
  swapTotalMb: number;
  swapUsedMb: number;
  freeDiskMb: number | null;
  cpuCores: number;
  dockerVersion: string | null;
}

interface CrashInfo {
  oomKilled: boolean;
  exitCode: number;
  error: string;
}

interface ServerSnapshot {
  status: "online" | "booting" | "stopped";
  running: boolean;
  playerCount: number;
  gameId: string | null;
  stats: ContainerStats | null;
  bootedAt: number | null;
  lastPlayerSeenAt: number | null;
  idleTimeoutMinutes: number;
  pinAwake: boolean;
  autoSleepRemainingSec: number | null;
  crash: CrashInfo | null;
  lastBackupAt: number | null;
}

interface OverviewPayload {
  ok: true;
  cachedAt: number;
  host: HostMetrics;
  servers: Record<string, ServerSnapshot>;
}

interface ServerMeta {
  id: string;
  catalogId: string;
  hostPort: number;
  queryPort?: number;
  queryProtocol?: string;
  stopGraceSeconds?: number;
  bootGraceMinutes: number;
  containerDataPath?: string;
  rconPort?: number | null;
  rconPassword?: string;
  idleTimeoutMinutes: number;
  pinAwake: boolean;
  autoBackup: boolean;
  backupKeep: number;
  bootedAt: number;
  lastPlayerSeenAt: number;
  lastPlayerCount: number;
  lastBackupAt: number;
  stoppedIntentionally?: boolean;
}

const statsCache = new Map<string, { stats: ContainerStats | null; checkedAt: number }>();
const statusCache = new Map<string, { running: boolean; checkedAt: number }>();
const lastKnownGameId = new Map<string, string>();
let overviewCache: OverviewPayload | null = null;
let dockerVersionCache: { version: string | null; checkedAt: number } | null = null;

// Mutex guards against overlapping maintenance cycles or concurrent start/stop/restore
let isMaintenanceRunning = false;
const activeServerLocks = new Set<string>();

mkdirSync(SERVERS_ROOT, { recursive: true });
mkdirSync(BACKUP_ROOT, { recursive: true });

function invalidateCaches(id?: string): void {
  overviewCache = null;
  if (id) {
    statusCache.delete(id);
    statsCache.delete(id);
  } else {
    statusCache.clear();
    statsCache.clear();
  }
}

function parseMemToMb(raw: string): number {
  const m = raw.trim().match(/^([\d.]+)\s*([KMGT]?i?B)$/i);
  if (!m) return 0;
  const val = Number(m[1]);
  const unit = m[2].toLowerCase();
  if (unit.startsWith("t")) return val * 1024 * 1024;
  if (unit.startsWith("g")) return val * 1024;
  if (unit.startsWith("k")) return val / 1024;
  if (unit === "b") return val / (1024 * 1024);
  return val;
}

async function getDockerVersion(): Promise<string | null> {
  if (dockerVersionCache && Date.now() - dockerVersionCache.checkedAt < DOCKER_VERSION_CACHE_TTL_MS) {
    return dockerVersionCache.version;
  }
  const dockerCheck = await runCmd([
    "docker",
    "version",
    "--format",
    "{{.Server.Version}}",
  ]);
  const version = dockerCheck.ok && dockerCheck.stdout ? dockerCheck.stdout : null;
  dockerVersionCache = { version, checkedAt: Date.now() };
  return version;
}

function getHostMemoryInfo(): {
  hostRamMb: number;
  usedRamMb: number;
  availableRamMb: number;
  swapTotalMb: number;
  swapUsedMb: number;
} {
  let memTotalKb = Math.round(totalmem() / 1024);
  let memAvailKb = Math.round(freemem() / 1024);
  let swapTotalKb = 0;
  let swapFreeKb = 0;

  // Prefer host-mounted LXCFS /proc/meminfo for accurate CT total RAM/swap
  const meminfoPath = existsSync("/host-proc/meminfo")
    ? "/host-proc/meminfo"
    : "/proc/meminfo";
  try {
    if (existsSync(meminfoPath)) {
      const meminfo = readFileSync(meminfoPath, "utf8");
      const mTotal = meminfo.match(/^MemTotal:\s+(\d+)\s+kB$/m);
      const mAvail = meminfo.match(/^MemAvailable:\s+(\d+)\s+kB$/m);
      const sTotal = meminfo.match(/^SwapTotal:\s+(\d+)\s+kB$/m);
      const sFree = meminfo.match(/^SwapFree:\s+(\d+)\s+kB$/m);
      if (mTotal) memTotalKb = Number(mTotal[1]);
      if (mAvail) memAvailKb = Number(mAvail[1]);
      if (sTotal) swapTotalKb = Number(sTotal[1]);
      if (sFree) swapFreeKb = Number(sFree[1]);
    }
  } catch {
    // Fallback to os.totalmem/freemem
  }

  // On Proxmox LXC + nested Docker, LXCFS reports calling Docker container's usage
  // rather than the CT's root usage. Read CT cgroup v2 files directly when mounted.
  try {
    if (
      existsSync("/host-cgroup/memory.current") &&
      existsSync("/host-cgroup/memory.stat")
    ) {
      const memCurrentBytes = Number(readFileSync("/host-cgroup/memory.current", "utf8").trim());
      const memStat = readFileSync("/host-cgroup/memory.stat", "utf8");
      const fileMatch = memStat.match(/^file\s+(\d+)$/m);
      const slabMatch = memStat.match(/^slab_reclaimable\s+(\d+)$/m);
      const fileBytes = fileMatch ? Number(fileMatch[1]) : 0;
      const slabBytes = slabMatch ? Number(slabMatch[1]) : 0;
      const memTotalBytes = memTotalKb * 1024;
      if (Number.isFinite(memCurrentBytes) && memTotalBytes > 0) {
        const availBytes = Math.max(
          0,
          Math.min(memTotalBytes, memTotalBytes - memCurrentBytes + fileBytes + slabBytes)
        );
        memAvailKb = Math.round(availBytes / 1024);
      }
    }
    if (existsSync("/host-cgroup/memory.swap.current")) {
      const swapCurrentBytes = Number(
        readFileSync("/host-cgroup/memory.swap.current", "utf8").trim()
      );
      if (Number.isFinite(swapCurrentBytes)) {
        const swapUsedKb = Math.round(swapCurrentBytes / 1024);
        swapFreeKb = Math.max(0, swapTotalKb - swapUsedKb);
      }
    }
  } catch {
    // Fallback to meminfo values
  }

  const hostRamMb = Math.round(memTotalKb / 1024);
  const availableRamMb = Math.max(0, Math.min(hostRamMb, Math.round(memAvailKb / 1024)));
  const usedRamMb = Math.max(0, hostRamMb - availableRamMb);
  const swapTotalMb = Math.round(swapTotalKb / 1024);
  const swapUsedMb = Math.max(
    0,
    Math.min(swapTotalMb, Math.round((swapTotalKb - swapFreeKb) / 1024))
  );

  return { hostRamMb, usedRamMb, availableRamMb, swapTotalMb, swapUsedMb };
}

async function getHostMetrics(): Promise<HostMetrics> {
  const mem = getHostMemoryInfo();
  const [freeDiskMb, dockerVersion] = await Promise.all([
    getFreeDiskMb(DATA_ROOT),
    getDockerVersion(),
  ]);
  return {
    ...mem,
    freeDiskMb,
    cpuCores: cpus().length,
    dockerVersion,
  };
}

async function getContainerStats(id: string): Promise<ContainerStats | null> {
  const cached = statsCache.get(id);
  if (cached && Date.now() - cached.checkedAt < STATS_CACHE_TTL_MS) return cached.stats;
  const containerName = `sd-${id}`;
  const [res, psRes] = await Promise.all([
    runCmd([
      "docker",
      "stats",
      "--no-stream",
      "--format",
      "{{.CPUPerc}}|{{.MemUsage}}",
      containerName,
    ]),
    runCmd(["docker", "ps", "--filter", `name=^/${containerName}$`, "--format", "{{.Status}}"]),
  ]);
  if (!res.ok || !res.stdout.trim()) {
    statsCache.set(id, { stats: null, checkedAt: Date.now() });
    return null;
  }
  const [cpuRaw = "0%", memRaw = "0MiB / 0MiB"] = res.stdout.trim().split("|");
  const [usedRaw = "0MiB", limitRaw = "0MiB"] = memRaw.split("/");
  const stats: ContainerStats = {
    cpuPct: Math.round((Number(cpuRaw.replace("%", "")) || 0) * 10) / 10,
    memUsageMb: Math.round(parseMemToMb(usedRaw)),
    memLimitMb: Math.round(parseMemToMb(limitRaw)),
    uptime: psRes.ok ? psRes.stdout.trim() : "",
  };
  statsCache.set(id, { stats, checkedAt: Date.now() });
  return stats;
}

async function getBatchContainerStats(
  runningIds: string[],
  uptimeById: Map<string, string>
): Promise<Map<string, ContainerStats>> {
  const result = new Map<string, ContainerStats>();
  if (runningIds.length === 0) return result;
  const names = runningIds.map((id) => `sd-${id}`);
  const res = await runCmd([
    "docker",
    "stats",
    "--no-stream",
    "--format",
    "{{.Name}}|{{.CPUPerc}}|{{.MemUsage}}",
    ...names,
  ]);
  if (!res.ok || !res.stdout.trim()) return result;

  const now = Date.now();
  for (const line of res.stdout.trim().split("\n")) {
    const [name = "", cpuRaw = "0%", memRaw = "0MiB / 0MiB"] = line.trim().split("|");
    if (!name.startsWith("sd-")) continue;
    const id = name.slice(3);
    const [usedRaw = "0MiB", limitRaw = "0MiB"] = memRaw.split("/");
    const stats: ContainerStats = {
      cpuPct: Math.round((Number(cpuRaw.replace("%", "")) || 0) * 10) / 10,
      memUsageMb: Math.round(parseMemToMb(usedRaw)),
      memLimitMb: Math.round(parseMemToMb(limitRaw)),
      uptime: uptimeById.get(id) || "",
    };
    result.set(id, stats);
    statsCache.set(id, { stats, checkedAt: now });
  }
  return result;
}

async function withServerLock<T>(id: string, fn: () => Promise<T>): Promise<T | "busy"> {
  if (activeServerLocks.has(id)) return "busy";
  activeServerLocks.add(id);
  try {
    return await fn();
  } finally {
    activeServerLocks.delete(id);
  }
}

function isAuthorized(req: Request): boolean {
  if (!AGENT_TOKEN) return false;
  const header = req.headers.get("authorization") || "";
  if (!header.startsWith("Bearer ")) return false;
  const token = header.slice(7).trim();
  const a = Buffer.from(token);
  const b = Buffer.from(AGENT_TOKEN);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function getServerDir(id: string): string {
  if (!SAFE_ID_RE.test(id)) throw new Error("Invalid server id");
  const dir = resolve(SERVERS_ROOT, id);
  if (!dir.startsWith(`${SERVERS_ROOT}${sep}`)) {
    throw new Error("Path outside allowlisted DATA_ROOT");
  }
  return dir;
}

function getBackupDir(id: string): string {
  if (!SAFE_ID_RE.test(id)) throw new Error("Invalid server id");
  const dir = resolve(BACKUP_ROOT, id);
  if (!dir.startsWith(`${BACKUP_ROOT}${sep}`)) {
    throw new Error("Path outside allowlisted BACKUP_ROOT");
  }
  return dir;
}

function rewriteBindMountForHost(composeYaml: string, serverId: string): string {
  if (!HOST_DATA_ROOT) return composeYaml;
  const hostPath = `${HOST_DATA_ROOT}/servers/${serverId}/srv-data/${serverId}`;
  return composeYaml.replace(
    new RegExp(`- \\./srv-data/${serverId}:`, "g"),
    `- ${hostPath}:`
  );
}

function resolveQueryProtocol(meta: { catalogId?: string; queryProtocol?: string }): string {
  if (meta.catalogId === "core-keeper" || meta.queryProtocol === "core-keeper-logs") {
    return "core-keeper-logs";
  }
  if (meta.queryProtocol) return meta.queryProtocol;
  return meta.catalogId === "minecraft" ? "mc-slp" : "a2s";
}

function loadMeta(id: string): ServerMeta | null {
  try {
    const file = join(getServerDir(id), "meta.json");
    if (!existsSync(file)) return null;
    return JSON.parse(readFileSync(file, "utf8")) as ServerMeta;
  } catch {
    return null;
  }
}

function saveMeta(meta: ServerMeta): void {
  const dir = getServerDir(meta.id);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "meta.json"), JSON.stringify(meta, null, 2), "utf8");
}

async function runCmd(
  args: string[],
  cwd?: string
): Promise<{ ok: boolean; stdout: string; stderr: string; exitCode: number }> {
  try {
    const proc = Bun.spawn(args, { cwd, stdout: "pipe", stderr: "pipe" });
    const [stdout, stderr, exitCode] = await Promise.all([
      new Response(proc.stdout).text(),
      new Response(proc.stderr).text(),
      proc.exited,
    ]);
    return { ok: exitCode === 0, stdout: stdout.trim(), stderr: stderr.trim(), exitCode };
  } catch (err) {
    return {
      ok: false,
      stdout: "",
      stderr: err instanceof Error ? err.message : String(err),
      exitCode: 127,
    };
  }
}

function encodeVarInt(value: number): Buffer {
  const bytes: number[] = [];
  let v = value >>> 0;
  do {
    let temp = v & 0x7f;
    v >>>= 7;
    if (v !== 0) temp |= 0x80;
    bytes.push(temp);
  } while (v !== 0);
  return Buffer.from(bytes);
}

async function probeMinecraftPlayers(port: number, host = PROBE_HOST): Promise<number | null> {
  return new Promise((resolvePromise) => {
    const socket = connect({ host, port });
    let settled = false;
    const chunks: Buffer[] = [];
    const done = (val: number | null) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolvePromise(val);
    };

    socket.setTimeout(3000, () => done(null));
    socket.on("error", () => done(null));
    socket.on("connect", () => {
      const hostBuf = Buffer.from(host, "utf8");
      const portBuf = Buffer.alloc(2);
      portBuf.writeUInt16BE(port, 0);
      const handshakeBody = Buffer.concat([
        encodeVarInt(0x00),
        encodeVarInt(767),
        encodeVarInt(hostBuf.length),
        hostBuf,
        portBuf,
        encodeVarInt(0x01),
      ]);
      const handshake = Buffer.concat([encodeVarInt(handshakeBody.length), handshakeBody]);
      socket.write(Buffer.concat([handshake, Buffer.from([0x01, 0x00])]));
    });
    socket.on("data", (buf: Buffer) => {
      chunks.push(buf);
      const text = Buffer.concat(chunks).toString("utf8");
      const jsonStart = text.indexOf("{");
      if (jsonStart !== -1) {
        try {
          const parsed = JSON.parse(text.slice(jsonStart)) as {
            players?: { online?: number };
          };
          if (typeof parsed.players?.online === "number") {
            done(parsed.players.online);
          }
        } catch {
          // Wait for remaining packet bytes
        }
      }
    });
  });
}

async function probeA2SPlayers(port: number, host = PROBE_HOST): Promise<number | null> {
  return new Promise((resolvePromise) => {
    const client = createSocket("udp4");
    let settled = false;
    const done = (val: number | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        client.close();
      } catch {
        // ignore
      }
      resolvePromise(val);
    };

    const timer = setTimeout(() => done(null), 2500);
    const payload = Buffer.concat([
      Buffer.from([0xff, 0xff, 0xff, 0xff, 0x54]),
      Buffer.from("Source Engine Query\0", "ascii"),
    ]);

    client.on("error", () => done(null));
    client.on("message", (msg: Buffer) => {
      if (msg.length >= 9 && msg[4] === 0x41) {
        client.send(Buffer.concat([payload, msg.subarray(5, 9)]), port, host);
        return;
      }
      if (msg.length > 10 && msg[4] === 0x49) {
        let idx = 6;
        for (let s = 0; s < 4; s++) {
          const nul = msg.indexOf(0x00, idx);
          if (nul === -1) return done(null);
          idx = nul + 1;
        }
        idx += 2;
        if (idx < msg.length) return done(msg[idx]);
      }
      done(null);
    });
    client.send(payload, port, host);
  });
}

async function probeCoreKeeperLogs(
  id: string
): Promise<{ playerCount: number; gameId: string | null }> {
  const res = await runCmd(["docker", "logs", "--tail", "300", `sd-${id}`]);
  const combined = [res.stdout, res.stderr].filter(Boolean).join("\n");
  const activeUsers = new Set<string>();
  let gameId: string | null = null;

  if (combined) {
    for (const line of combined.split(/\r?\n/)) {
      const sessionMatch = line.match(CORE_KEEPER_SESSION_RE);
      if (sessionMatch) {
        gameId = sessionMatch[1];
        activeUsers.clear();
        continue;
      }
      const connectMatch = line.match(CORE_KEEPER_CONNECT_RE);
      if (connectMatch) {
        activeUsers.add(connectMatch[1]);
        continue;
      }
      const disconnectMatch = line.match(CORE_KEEPER_DISCONNECT_RE);
      if (disconnectMatch) {
        activeUsers.delete(disconnectMatch[1]);
      }
    }
  }

  if (gameId) {
    lastKnownGameId.set(id, gameId);
  } else {
    gameId = lastKnownGameId.get(id) ?? null;
  }

  return { playerCount: activeUsers.size, gameId };
}

async function probeServer(
  meta: ServerMeta
): Promise<{ playerCount: number | null; gameId: string | null }> {
  const proto = resolveQueryProtocol(meta);
  if (proto === "core-keeper-logs") {
    return probeCoreKeeperLogs(meta.id);
  }
  const port = meta.queryPort ?? meta.hostPort;
  if (proto === "mc-slp") {
    return { playerCount: await probeMinecraftPlayers(port), gameId: null };
  }
  if (proto === "a2s") {
    return { playerCount: await probeA2SPlayers(port), gameId: null };
  }
  return { playerCount: null, gameId: null };
}

function computeAutoSleepRemainingSec(
  meta: ServerMeta | null,
  running: boolean,
  playerCount: number,
  now: number
): number | null {
  if (!meta || !running || meta.pinAwake || playerCount > 0) return null;
  const bootGraceMs = Math.max(0, meta.bootGraceMinutes ?? 10) * 60 * 1000;
  const timeoutMs = Math.max(5, meta.idleTimeoutMinutes || 15) * 60 * 1000;
  const bootedAt = meta.bootedAt || now;
  const lastSeen = meta.lastPlayerSeenAt || bootedAt;
  const sleepAt = Math.max(bootedAt + bootGraceMs, lastSeen + timeoutMs);
  return Math.max(0, Math.round((sleepAt - now) / 1000));
}

/**
 * Pure Node TCP Source RCON client (works even if container lacks rcon-cli).
 */
function encodeRconPacket(id: number, type: number, body: string): Buffer {
  const bodyBuf = Buffer.from(body, "utf8");
  const len = 4 + 4 + bodyBuf.length + 2;
  const buf = Buffer.alloc(4 + len);
  buf.writeInt32LE(len, 0);
  buf.writeInt32LE(id, 4);
  buf.writeInt32LE(type, 8);
  bodyBuf.copy(buf, 12);
  buf.writeInt16LE(0, 12 + bodyBuf.length);
  return buf;
}

async function sendSourceRcon(
  host: string,
  port: number,
  password: string,
  command: string
): Promise<{ ok: boolean; output: string }> {
  return new Promise((resolvePromise) => {
    const socket = connect({ host, port });
    let stage: "auth" | "cmd" = "auth";
    let settled = false;
    const done = (ok: boolean, output: string) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolvePromise({ ok, output });
    };

    socket.setTimeout(4000, () => done(false, "RCON connection timed out"));
    socket.on("error", (err) => done(false, err.message));
    socket.on("connect", () => {
      socket.write(encodeRconPacket(1, 3, password)); // SERVERDATA_AUTH
    });
    socket.on("data", (buf: Buffer) => {
      if (buf.length < 12) return;
      const respId = buf.readInt32LE(4);
      if (stage === "auth") {
        if (respId === -1) return done(false, "RCON authentication failed");
        stage = "cmd";
        socket.write(encodeRconPacket(2, 2, command)); // SERVERDATA_EXECCOMMAND
      } else {
        const len = buf.readInt32LE(0);
        const bodyEnd = Math.min(buf.length - 2, 4 + len - 2);
        const body = buf.subarray(12, Math.max(12, bodyEnd)).toString("utf8").trim();
        done(true, body || "(command executed)");
      }
    });
  });
}

async function performBackup(
  id: string,
  keep: number,
  tag?: string
): Promise<{ ok: boolean; filename?: string; sizeBytes?: number; error?: string }> {
  const dir = getServerDir(id);
  const bDir = getBackupDir(id);
  mkdirSync(bDir, { recursive: true });
  const dataDir = join(dir, "srv-data", id);
  mkdirSync(dataDir, { recursive: true });

  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const filename = `${id}-${tag ? `${tag}-` : ""}${stamp}.tar.gz`;
  const archivePath = join(bDir, filename);

  const tarRes = await runCmd(["tar", "-czf", archivePath, "-C", dataDir, "."]);
  if (!tarRes.ok) {
    return { ok: false, error: tarRes.stderr || "tar backup failed" };
  }

  const archives = readdirSync(bDir)
    .filter((f) => f.endsWith(".tar.gz"))
    .map((f) => ({ f, mtime: statSync(join(bDir, f)).mtimeMs }))
    .sort((a, b) => b.mtime - a.mtime);
  for (const old of archives.slice(keep)) {
    rmSync(join(bDir, old.f), { force: true });
  }

  const meta = loadMeta(id);
  if (meta) {
    meta.lastBackupAt = Date.now();
    saveMeta(meta);
  }

  const st = statSync(archivePath);
  return { ok: true, filename, sizeBytes: st.size };
}

async function isContainerRunning(id: string, useCache = true): Promise<boolean> {
  const cached = statusCache.get(id);
  if (useCache && cached && Date.now() - cached.checkedAt < STATUS_CACHE_TTL_MS) {
    return cached.running;
  }
  const inspect = await runCmd([
    "docker",
    "inspect",
    "-f",
    "{{.State.Running}}",
    `sd-${id}`,
  ]);
  const running = inspect.ok && inspect.stdout.trim() === "true";
  statusCache.set(id, { running, checkedAt: Date.now() });
  return running;
}

async function getOverview(forceRefresh = false): Promise<OverviewPayload> {
  const now = Date.now();
  if (!forceRefresh && overviewCache && now - overviewCache.cachedAt < OVERVIEW_CACHE_TTL_MS) {
    return overviewCache;
  }

  const [host, psRes] = await Promise.all([
    getHostMetrics(),
    runCmd([
      "docker",
      "ps",
      "-a",
      "--filter",
      "name=^/sd-",
      "--format",
      "{{.Names}}|{{.State}}|{{.Status}}",
    ]),
  ]);

  const psMap = new Map<string, { running: boolean; state: string; uptime: string }>();
  const uptimeById = new Map<string, string>();
  if (psRes.ok && psRes.stdout.trim()) {
    for (const line of psRes.stdout.trim().split("\n")) {
      const [name = "", state = "", uptime = ""] = line.trim().split("|");
      if (!name.startsWith("sd-")) continue;
      const id = name.slice(3);
      if (!SAFE_ID_RE.test(id)) continue;
      const running = state === "running";
      psMap.set(id, { running, state, uptime });
      if (running) uptimeById.set(id, uptime);
      statusCache.set(id, { running, checkedAt: now });
    }
  }

  let dirIds: string[] = [];
  try {
    dirIds = readdirSync(SERVERS_ROOT).filter((e) => SAFE_ID_RE.test(e));
  } catch {
    dirIds = [];
  }
  const allIds = Array.from(new Set([...dirIds, ...psMap.keys()]));
  const runningIds = allIds.filter((id) => psMap.get(id)?.running === true);

  const statsPromise = getBatchContainerStats(runningIds, uptimeById);

  const entries = await Promise.all(
    allIds.map(async (id): Promise<[string, ServerSnapshot]> => {
      const meta = loadMeta(id);
      const ps = psMap.get(id);
      const running = ps?.running === true;

      if (!running) {
        lastKnownGameId.delete(id);
        const crash = ps ? await getCrashInfo(id, meta) : null;
        return [
          id,
          {
            status: "stopped",
            running: false,
            playerCount: 0,
            gameId: null,
            stats: null,
            bootedAt: meta?.bootedAt || null,
            lastPlayerSeenAt: meta?.lastPlayerSeenAt || null,
            idleTimeoutMinutes: meta?.idleTimeoutMinutes ?? 15,
            pinAwake: Boolean(meta?.pinAwake),
            autoSleepRemainingSec: null,
            crash,
            lastBackupAt: meta?.lastBackupAt || null,
          },
        ];
      }

      let effectiveStatus: "online" | "booting" = "online";
      let playerCount = 0;
      let gameId: string | null = null;
      let autoSleepRemainingSec: number | null = null;

      if (meta) {
        const probe = await probeServer(meta);
        gameId = probe.gameId;
        const proto = resolveQueryProtocol(meta);
        if (probe.playerCount !== null) {
          playerCount = probe.playerCount;
          const prevCount = meta.lastPlayerCount;
          const shouldSave =
            prevCount !== playerCount || (playerCount > 0 && now - (meta.lastPlayerSeenAt || 0) > 15_000);
          meta.lastPlayerCount = playerCount;
          if (playerCount > 0) meta.lastPlayerSeenAt = now;
          if (shouldSave) saveMeta(meta);

          if (proto === "core-keeper-logs") {
            const graceMs = Math.max(0, meta.bootGraceMinutes ?? 10) * 60 * 1000;
            effectiveStatus =
              gameId || now - (meta.bootedAt || 0) >= graceMs ? "online" : "booting";
          } else {
            effectiveStatus = "online";
          }
          autoSleepRemainingSec = computeAutoSleepRemainingSec(meta, true, playerCount, now);
        } else {
          const graceMs = Math.max(1, meta.bootGraceMinutes || 5) * 60 * 1000;
          effectiveStatus = now - (meta.bootedAt || 0) < graceMs ? "booting" : "online";
          playerCount = meta.lastPlayerCount ?? 0;
        }
      }

      return [
        id,
        {
          status: effectiveStatus,
          running: true,
          playerCount,
          gameId,
          stats: null, // filled from batch stats below
          bootedAt: meta?.bootedAt || null,
          lastPlayerSeenAt: meta?.lastPlayerSeenAt || null,
          idleTimeoutMinutes: meta?.idleTimeoutMinutes ?? 15,
          pinAwake: Boolean(meta?.pinAwake),
          autoSleepRemainingSec,
          crash: null,
          lastBackupAt: meta?.lastBackupAt || null,
        },
      ];
    })
  );

  const batchStats = await statsPromise;
  const servers: Record<string, ServerSnapshot> = {};
  for (const [id, snapshot] of entries) {
    if (snapshot.running) {
      snapshot.stats = batchStats.get(id) ?? null;
    }
    servers[id] = snapshot;
  }

  overviewCache = {
    ok: true,
    cachedAt: now,
    host,
    servers,
  };
  return overviewCache;
}

async function runMaintenanceCycle(): Promise<void> {
  if (isMaintenanceRunning) return;
  isMaintenanceRunning = true;
  try {
    const now = Date.now();
    let entries: string[] = [];
    try {
      entries = readdirSync(SERVERS_ROOT).filter((e) => SAFE_ID_RE.test(e));
    } catch {
      return;
    }

    for (const id of entries) {
      if (activeServerLocks.has(id)) continue;
      const meta = loadMeta(id);
      if (!meta) continue;

      const inBackupWindow = BACKUP_HOUR === null || new Date(now).getHours() === BACKUP_HOUR;
      if (meta.autoBackup && inBackupWindow && now - (meta.lastBackupAt || 0) >= BACKUP_INTERVAL_MS) {
        const dataDir = join(getServerDir(id), "srv-data", id);
        if (existsSync(dataDir)) {
          await withServerLock(id, async () => {
            const res = await performBackup(id, meta.backupKeep || 7);
            if (res.ok) console.log(`[scheduled-backup] ${id} -> ${res.filename}`);
          });
        }
      }

      const running = await isContainerRunning(id, false);
      if (!running) {
        lastKnownGameId.delete(id);
        continue;
      }

      const probe = await probeServer(meta);
      const players = probe.playerCount;
      if (players !== null) {
        meta.lastPlayerCount = players;
        if (players > 0) meta.lastPlayerSeenAt = now;
        saveMeta(meta);
      }

      if (meta.pinAwake || players === null || players > 0) continue;

      const bootGraceMs = Math.max(0, meta.bootGraceMinutes ?? 10) * 60 * 1000;
      const elapsedBootMs = now - (meta.bootedAt || 0);
      if (elapsedBootMs < bootGraceMs) {
        const graceRemSec = Math.max(0, Math.round((bootGraceMs - elapsedBootMs) / 1000));
        console.log(`[auto-sleep] ${id}: 0 players, in boot grace (${graceRemSec}s remaining)`);
        continue;
      }

      const idleMs = now - (meta.lastPlayerSeenAt || meta.bootedAt || now);
      const timeoutMs = Math.max(5, meta.idleTimeoutMinutes || 15) * 60 * 1000;

      if (idleMs >= timeoutMs) {
        await withServerLock(id, async () => {
          console.log(
            `[auto-sleep] ${id} idle ${Math.round(idleMs / 60000)}m (limit ${meta.idleTimeoutMinutes}m). Backing up & stopping...`
          );
          if (meta.autoBackup) {
            const bRes = await performBackup(id, meta.backupKeep || 7);
            if (bRes.ok) {
              console.log(`[auto-sleep] ${id} pre-stop backup -> ${bRes.filename}`);
            } else {
              console.warn(`[auto-sleep] ${id} pre-stop backup failed: ${bRes.error}`);
            }
          }
          const dir = getServerDir(id);
          const grace = String(meta.stopGraceSeconds || 60);
          meta.stoppedIntentionally = true;
          meta.lastPlayerCount = 0;
          saveMeta(meta);
          await runCmd(["docker", "compose", "-f", join(dir, "compose.yml"), "stop", "-t", grace], dir);
          invalidateCaches(id);
          lastKnownGameId.delete(id);
          console.log(`[auto-sleep] ${id} stopped.`);
        });
      } else {
        const remSec = Math.max(0, Math.round((timeoutMs - idleMs) / 1000));
        console.log(
          `[auto-sleep] ${id}: 0 players, sleeping in ${Math.ceil(remSec / 60)}m (${remSec}s left, idle ${Math.round(idleMs / 1000)}s / ${Math.round(timeoutMs / 1000)}s)`
        );
      }
    }
  } finally {
    isMaintenanceRunning = false;
  }
}

const pollTimer = setInterval(() => {
  runMaintenanceCycle().catch((err) =>
    console.error("[maintenance-error]", err instanceof Error ? err.message : err)
  );
}, POLL_INTERVAL_MS);

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const MIN_FREE_DISK_MB = Math.max(
  0,
  Number(process.env.GAME_DOCK_MIN_FREE_DISK_MB || 512)
);

async function getFreeDiskMb(dir: string): Promise<number | null> {
  // Use POSIX format (-Pk) so BusyBox df never wraps long device mapper paths
  const res = await runCmd(["df", "-Pk", dir]);
  if (!res.ok) return null;
  const lines = res.stdout.trim().split("\n");
  if (lines.length < 2) return null;
  const cols = lines[lines.length - 1].trim().split(/\s+/);
  const availKb = Number(cols[3]);
  return Number.isFinite(availKb) ? Math.round(availKb / 1024) : null;
}

async function getCrashInfo(id: string, meta?: ServerMeta | null): Promise<CrashInfo | null> {
  const res = await runCmd([
    "docker",
    "inspect",
    "--format",
    "{{.State.OOMKilled}}|{{.State.ExitCode}}|{{.State.Error}}",
    `sd-${id}`,
  ]);
  if (!res.ok || !res.stdout.trim()) return null;
  const [oomRaw = "false", exitRaw = "0", errRaw = ""] = res.stdout.trim().split("|");
  const exitCode = Number(exitRaw) || 0;
  const oomKilled = oomRaw.toLowerCase() === "true";
  const resolvedMeta = meta !== undefined ? meta : loadMeta(id);
  if (resolvedMeta?.stoppedIntentionally && !oomKilled) return null;
  if (!oomKilled && exitCode === 0 && !errRaw) return null;
  return { oomKilled, exitCode, error: errRaw };
}

async function handleRequest(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";

  if (req.method === "GET" && path === "/health") {
    const host = await getHostMetrics();
    return json({
      ok: true,
      service: "game-dock",
      version: VERSION,
      pollIntervalSeconds: Math.round(POLL_INTERVAL_MS / 1000),
      probeHost: PROBE_HOST,
      hostDataRoot: HOST_DATA_ROOT || null,
      hostRamMb: host.hostRamMb,
      usedRamMb: host.usedRamMb,
      availableRamMb: host.availableRamMb,
      swapTotalMb: host.swapTotalMb,
      swapUsedMb: host.swapUsedMb,
      freeDiskMb: host.freeDiskMb,
      cpuCores: host.cpuCores,
      dockerAvailable: Boolean(host.dockerVersion),
      dockerVersion: host.dockerVersion ?? undefined,
    });
  }

  if (!AGENT_TOKEN) {
    return json({ error: "GAME_DOCK_AGENT_TOKEN is not configured" }, 503);
  }
  if (!isAuthorized(req)) {
    return json({ error: "Unauthorized" }, 401);
  }

  if (req.method === "GET" && path === "/api/playit/status") {
    const PLAYIT_CONTAINER = "playit-agent";
    const redactPlayit = (input: string) =>
      input
        .replace(/\b(SECRET_KEY|secret_key|secret|api_key|token|authorization)\s*[=:]\s*([^\s"',;]+)/gi, "$1=REDACTED")
        .replace(/\b[0-9a-f]{48,}\b/gi, "REDACTED");

    const insp = await runCmd([
      "docker",
      "inspect",
      PLAYIT_CONTAINER,
      "--format",
      "{{json .State}}|{{.HostConfig.NetworkMode}}|{{range .Config.Env}}{{println .}}{{end}}",
    ]);

    if (!insp.ok) {
      return json({
        ok: true,
        exists: false,
        running: false,
        status: "not_installed",
        startedAt: null,
        restartCount: 0,
        networkMode: null,
        hasSecretKey: false,
        agentId: null,
        accountStatus: null,
        tunnelCount: 0,
        pendingTunnelCount: 0,
        disabledTunnelCount: 0,
        claimUrl: null,
        lastError: null,
        connected: false,
        dashboardUrl: "https://playit.gg/account/agents",
      });
    }

    const firstPipe = insp.stdout.indexOf("|");
    const secondPipe = insp.stdout.indexOf("|", firstPipe + 1);
    const stateJson = firstPipe >= 0 ? insp.stdout.slice(0, firstPipe) : "{}";
    const networkMode =
      firstPipe >= 0 && secondPipe > firstPipe
        ? insp.stdout.slice(firstPipe + 1, secondPipe).trim() || null
        : null;
    const envBlock = secondPipe >= 0 ? insp.stdout.slice(secondPipe + 1) : "";
    const hasSecretKey = /^SECRET_KEY=.+/m.test(envBlock);

    let running = false;
    let status = "unknown";
    let startedAt: string | null = null;
    let restartCount = 0;
    try {
      const st = JSON.parse(stateJson) as {
        Running?: boolean;
        Status?: string;
        StartedAt?: string;
        RestartCount?: number;
      };
      running = Boolean(st.Running);
      status = st.Status || (running ? "running" : "stopped");
      startedAt = st.StartedAt || null;
      restartCount = Number(st.RestartCount ?? 0);
    } catch {
      // ignore malformed inspect output
    }

    const logsRes = await runCmd(["docker", "logs", "--tail", "100", PLAYIT_CONTAINER]);
    const rawLogs = [logsRes.stdout, logsRes.stderr].filter(Boolean).join("\n");

    const agentIdMatch = rawLogs.match(/agent_id=([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i);
    const statusMatch = rawLogs.match(/account_status="([^"]+)"/i);
    const tunnelMatch = rawLogs.match(/tunnel_count=(\d+)/i);
    const pendingMatch = rawLogs.match(/pending_tunnel_count=(\d+)/i);
    const disabledMatch = rawLogs.match(/disabled_tunnel_count=(\d+)/i);
    const claimMatches = Array.from(rawLogs.matchAll(/https:\/\/playit\.gg\/claim\/[A-Za-z0-9_-]+/g));
    const claimUrl = claimMatches.length > 0 ? claimMatches[claimMatches.length - 1][0] : null;
    const connected = running && /playit connected; tunnels loaded/i.test(rawLogs);

    const logLines = rawLogs.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    let lastError: string | null = null;
    for (let i = logLines.length - 1; i >= 0; i--) {
      if (/\bERROR\b/i.test(logLines[i])) {
        lastError = redactPlayit(logLines[i]).slice(0, 260);
        break;
      }
    }

    const agentId = agentIdMatch ? agentIdMatch[1] : null;
    return json({
      ok: true,
      exists: true,
      running,
      status,
      startedAt,
      restartCount,
      networkMode,
      hasSecretKey,
      agentId,
      accountStatus: statusMatch ? statusMatch[1] : null,
      tunnelCount: tunnelMatch ? Number(tunnelMatch[1]) : 0,
      pendingTunnelCount: pendingMatch ? Number(pendingMatch[1]) : 0,
      disabledTunnelCount: disabledMatch ? Number(disabledMatch[1]) : 0,
      claimUrl,
      lastError,
      connected,
      dashboardUrl: agentId
        ? `https://playit.gg/account/agents/${encodeURIComponent(agentId)}`
        : "https://playit.gg/account/agents",
    });
  }

  if (req.method === "POST" && path === "/api/playit/restart") {
    const res = await runCmd(["docker", "restart", "playit-agent"]);
    if (!res.ok) {
      return json(
        { ok: false, error: res.stderr || "Failed to restart playit-agent container." },
        500
      );
    }
    return json({ ok: true, message: "Restarted playit-agent container." });
  }

  if (req.method === "GET" && path === "/api/overview") {
    const forceRefresh = url.searchParams.get("refresh") === "1";
    const overview = await getOverview(forceRefresh);
    return json(overview);
  }

  if (req.method === "POST" || req.method === "PUT" || req.method === "PATCH") {
    const cl = Number(req.headers.get("content-length") || "0");
    if (Number.isFinite(cl) && cl > MAX_JSON_BODY_BYTES) {
      return json({ error: "Request body exceeds 1 MB limit" }, 413);
    }
  }

  if (req.method === "POST" && path === "/api/servers") {
    const parsed = await readJsonBody<{
      id?: string;
      catalogId?: string;
      name?: string;
      hostPort?: number;
      queryPort?: number;
      queryProtocol?: string;
      stopGraceSeconds?: number;
      bootGraceMinutes?: number;
      containerDataPath?: string;
      rconPort?: number | null;
      idleTimeoutMinutes?: number;
      config?: Record<string, string>;
      composeYaml?: string;
    }>(req);
    if (!parsed.ok) return json({ error: parsed.error }, parsed.status);
    const spec = parsed.data;
    if (!spec.id || !SAFE_ID_RE.test(spec.id) || !spec.composeYaml) {
      return json({ error: "Invalid server spec (id / composeYaml required)" }, 400);
    }
    const specErr = validateSpecConfig(spec);
    if (specErr) return json({ error: specErr }, 400);
    const dir = getServerDir(spec.id);
    mkdirSync(join(dir, "srv-data", spec.id), { recursive: true });
    writeFileSync(
      join(dir, "compose.yml"),
      rewriteBindMountForHost(spec.composeYaml, spec.id),
      "utf8"
    );

    const now = Date.now();
    const catalogId = spec.catalogId || "custom";
    saveMeta({
      id: spec.id,
      catalogId,
      hostPort: spec.hostPort || 25565,
      queryPort: spec.queryPort ?? spec.hostPort ?? 25565,
      queryProtocol: resolveQueryProtocol({ catalogId, queryProtocol: spec.queryProtocol }),
      stopGraceSeconds: spec.stopGraceSeconds ?? 60,
      bootGraceMinutes: spec.bootGraceMinutes ?? 10,
      containerDataPath: spec.containerDataPath || "/data",
      rconPort: spec.rconPort ?? null,
      rconPassword: spec.config?.password || undefined,
      idleTimeoutMinutes: Math.max(5, Number(spec.idleTimeoutMinutes || 15)),
      pinAwake: false,
      autoBackup: spec.config?.autoBackup !== "false",
      backupKeep: Math.min(30, Math.max(1, Number(spec.config?.backupKeep || 7))),
      bootedAt: now,
      lastPlayerSeenAt: now,
      lastPlayerCount: 0,
      lastBackupAt: 0,
    });
    invalidateCaches(spec.id);

    return json(
      { ok: true, status: "stopped", message: `Wrote compose.yml for "${spec.name || spec.id}".` },
      201
    );
  }

  const match = path.match(/^\/api\/servers\/([a-z0-9-]+)(?:\/([a-z]+)(?:\/([a-zA-Z0-9._-]+))?)?$/);
  if (!match) return json({ error: "Not found" }, 404);
  const serverId = match[1];
  const sub = match[2] || "";
  const arg = match[3] || "";

  let dir: string;
  try {
    dir = getServerDir(serverId);
  } catch (err) {
    return json({ error: (err as Error).message }, 400);
  }
  const composeFile = join(dir, "compose.yml");

  if (req.method === "GET" && sub === "logs" && arg === "stream") {
    if (!existsSync(composeFile)) return json({ error: "No compose.yml" }, 404);
    const enc = new TextEncoder();
    let timer: ReturnType<typeof setInterval> | null = null;
    const stream = new ReadableStream({
      async start(controller) {
        const push = async () => {
          const logs = await runCmd(
            ["docker", "compose", "-f", composeFile, "logs", "--no-color", "--tail", "200"],
            dir
          );
          const lines = (logs.stdout || logs.stderr || "").split("\n").filter(Boolean);
          try {
            controller.enqueue(enc.encode(`data: ${JSON.stringify({ lines, mode: "live_agent" })}\n\n`));
          } catch {
            if (timer) clearInterval(timer);
          }
        };
        await push();
        timer = setInterval(() => {
          push().catch(() => {});
        }, 3000);
        req.signal.addEventListener("abort", () => {
          if (timer) clearInterval(timer);
          try {
            controller.close();
          } catch {
            // already closed
          }
        });
      },
      cancel() {
        if (timer) clearInterval(timer);
      },
    });
    return new Response(stream, {
      status: 200,
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
      },
    });
  }

  if (req.method === "PATCH" && !sub) {
    const parsed = await readJsonBody<{
      idleTimeoutMinutes?: number;
      queryPort?: number;
      queryProtocol?: string;
      stopGraceSeconds?: number;
      config?: Record<string, string>;
      composeYaml?: string;
    }>(req);
    if (!parsed.ok) return json({ error: parsed.error }, parsed.status);
    const spec = parsed.data;
    if (!spec.composeYaml) return json({ error: "composeYaml required" }, 400);
    const specErr = validateSpecConfig(spec);
    if (specErr) return json({ error: specErr }, 400);
    mkdirSync(join(dir, "srv-data", serverId), { recursive: true });
    writeFileSync(composeFile, rewriteBindMountForHost(spec.composeYaml, serverId), "utf8");

    const meta = loadMeta(serverId);
    if (meta) {
      if (spec.idleTimeoutMinutes) meta.idleTimeoutMinutes = Math.max(5, spec.idleTimeoutMinutes);
      if (spec.queryPort) meta.queryPort = spec.queryPort;
      if (spec.queryProtocol || meta.catalogId === "core-keeper") {
        meta.queryProtocol = resolveQueryProtocol({
          catalogId: meta.catalogId,
          queryProtocol: spec.queryProtocol ?? meta.queryProtocol,
        });
      }
      if (spec.stopGraceSeconds) meta.stopGraceSeconds = spec.stopGraceSeconds;
      if (spec.config?.password !== undefined) meta.rconPassword = spec.config.password || undefined;
      if (spec.config?.autoBackup !== undefined) meta.autoBackup = spec.config.autoBackup !== "false";
      if (spec.config?.backupKeep) {
        meta.backupKeep = Math.min(30, Math.max(1, Number(spec.config.backupKeep)));
      }
      saveMeta(meta);
    }

    if (await isContainerRunning(serverId, false)) {
      const up = await runCmd(["docker", "compose", "-f", composeFile, "up", "-d"], dir);
      if (!up.ok) return json({ error: up.stderr || "Failed to recreate container" }, 500);
    }
    invalidateCaches(serverId);
    return json({ ok: true, message: `Updated compose.yml for ${serverId}.` });
  }

  if (req.method === "DELETE" && !sub) {
    const locked = await withServerLock(serverId, async () => {
      const removeData = url.searchParams.get("removeData") === "true";
      if (existsSync(composeFile)) {
        await runCmd(["docker", "compose", "-f", composeFile, "down"], dir);
      }
      if (removeData && existsSync(dir)) {
        rmSync(dir, { recursive: true, force: true });
      }
      invalidateCaches(serverId);
      lastKnownGameId.delete(serverId);
    });
    if (locked === "busy") return json({ error: "Server operation in progress" }, 409);
    return json({ ok: true, message: `Stopped & removed container ${serverId}.` });
  }

  if (!existsSync(composeFile) && sub !== "backups") {
    return json({ error: `No compose.yml provisioned for ${serverId}` }, 404);
  }

  if (req.method === "GET" && sub === "status") {
    const now = Date.now();
    const running = await isContainerRunning(serverId, true);
    const meta = loadMeta(serverId);
    let effectiveStatus: "online" | "booting" | "stopped" = "stopped";
    let playerCount = 0;
    let gameId: string | null = null;
    let autoSleepRemainingSec: number | null = null;
    if (running) {
      if (meta) {
        const probe = await probeServer(meta);
        gameId = probe.gameId;
        const proto = resolveQueryProtocol(meta);
        if (probe.playerCount !== null) {
          playerCount = probe.playerCount;
          if (proto === "core-keeper-logs") {
            const graceMs = Math.max(0, meta.bootGraceMinutes ?? 10) * 60 * 1000;
            effectiveStatus =
              gameId || now - (meta.bootedAt || 0) >= graceMs ? "online" : "booting";
          } else {
            effectiveStatus = "online";
          }
          meta.lastPlayerCount = playerCount;
          if (playerCount > 0) meta.lastPlayerSeenAt = now;
          saveMeta(meta);
          autoSleepRemainingSec = computeAutoSleepRemainingSec(meta, true, playerCount, now);
        } else {
          const graceMs = Math.max(1, meta.bootGraceMinutes || 5) * 60 * 1000;
          effectiveStatus = now - (meta.bootedAt || 0) < graceMs ? "booting" : "online";
          playerCount = meta.lastPlayerCount ?? 0;
        }
      } else {
        effectiveStatus = "online";
      }
    }
    const crash = !running ? await getCrashInfo(serverId, meta) : null;
    return json({
      ok: true,
      status: effectiveStatus,
      playerCount,
      gameId,
      autoSleepRemainingSec,
      crash,
      lastBackupAt: meta?.lastBackupAt || null,
    });
  }

  if (req.method === "GET" && sub === "stats") {
    const running = await isContainerRunning(serverId, true);
    if (!running) return json({ ok: true, stats: null });
    const stats = await getContainerStats(serverId);
    return json({ ok: true, stats });
  }

  if (req.method === "POST" && sub === "update") {
    const locked = await withServerLock(serverId, async () => {
      const meta = loadMeta(serverId);
      const dataDir = join(dir, "srv-data", serverId);
      if (meta?.autoBackup && existsSync(dataDir)) {
        await performBackup(serverId, meta.backupKeep || 7, "pre-update");
      }
      const pull = await runCmd(["docker", "compose", "-f", composeFile, "pull"], dir);
      if (!pull.ok) return { ok: false as const, error: pull.stderr || pull.stdout || "docker compose pull failed" };
      const wasRunning = await isContainerRunning(serverId, false);
      if (wasRunning) {
        const up = await runCmd(["docker", "compose", "-f", composeFile, "up", "-d"], dir);
        if (!up.ok) return { ok: false as const, error: up.stderr || "docker compose up failed" };
        if (meta) {
          const now = Date.now();
          meta.bootedAt = now;
          meta.lastPlayerSeenAt = now;
          meta.stoppedIntentionally = false;
          saveMeta(meta);
        }
        invalidateCaches(serverId);
        statusCache.set(serverId, { running: true, checkedAt: Date.now() });
        lastKnownGameId.delete(serverId);
      }
      return { ok: true as const, wasRunning };
    });
    if (locked === "busy") return json({ error: "Server operation in progress" }, 409);
    if (!locked.ok) return json({ error: locked.error }, 500);
    return json({
      ok: true,
      status: locked.wasRunning ? "booting" : "stopped",
      message: `Updated image for ${serverId}${locked.wasRunning ? " and recreated container" : ""}.`,
    });
  }

  if (req.method === "POST" && sub === "start") {
    const locked = await withServerLock(serverId, async () => {
      const up = await runCmd(["docker", "compose", "-f", composeFile, "up", "-d"], dir);
      if (!up.ok) return { ok: false as const, error: up.stderr || up.stdout || "docker compose up failed" };
      invalidateCaches(serverId);
      statusCache.set(serverId, { running: true, checkedAt: Date.now() });
      lastKnownGameId.delete(serverId);
      const meta = loadMeta(serverId);
      if (meta) {
        const now = Date.now();
        meta.bootedAt = now;
        meta.lastPlayerSeenAt = now;
        meta.lastPlayerCount = 0;
        meta.stoppedIntentionally = false;
        saveMeta(meta);
      }
      return { ok: true as const };
    });
    if (locked === "busy") return json({ error: "Server operation in progress" }, 409);
    if (!locked.ok) return json({ error: locked.error }, 500);
    return json({ ok: true, status: "booting", message: `Started container ${serverId} (booting).` });
  }

  if (req.method === "POST" && sub === "stop") {
    const locked = await withServerLock(serverId, async () => {
      const meta = loadMeta(serverId);
      if (meta?.autoBackup) await performBackup(serverId, meta.backupKeep || 7);
      const grace = String(meta?.stopGraceSeconds || 60);
      if (meta) {
        meta.stoppedIntentionally = true;
        meta.lastPlayerCount = 0;
        saveMeta(meta);
      }
      const stop = await runCmd(["docker", "compose", "-f", composeFile, "stop", "-t", grace], dir);
      if (!stop.ok) return { ok: false as const, error: stop.stderr || "docker compose stop failed" };
      invalidateCaches(serverId);
      statusCache.set(serverId, { running: false, checkedAt: Date.now() });
      lastKnownGameId.delete(serverId);
      return { ok: true as const };
    });
    if (locked === "busy") return json({ error: "Server operation in progress" }, 409);
    if (!locked.ok) return json({ error: locked.error }, 500);
    return json({ ok: true, status: "stopped", message: `Gracefully stopped ${serverId}.` });
  }

  if (req.method === "POST" && sub === "restart") {
    const locked = await withServerLock(serverId, async () => {
      const meta = loadMeta(serverId);
      const grace = String(meta?.stopGraceSeconds || 60);
      const restart = await runCmd(["docker", "compose", "-f", composeFile, "restart", "-t", grace], dir);
      if (!restart.ok) return { ok: false as const, error: restart.stderr || "docker compose restart failed" };
      invalidateCaches(serverId);
      statusCache.set(serverId, { running: true, checkedAt: Date.now() });
      lastKnownGameId.delete(serverId);
      if (meta) {
        const now = Date.now();
        meta.bootedAt = now;
        meta.lastPlayerSeenAt = now;
        meta.lastPlayerCount = 0;
        meta.stoppedIntentionally = false;
        saveMeta(meta);
      }
      return { ok: true as const };
    });
    if (locked === "busy") return json({ error: "Server operation in progress" }, 409);
    if (!locked.ok) return json({ error: locked.error }, 500);
    return json({ ok: true, status: "booting", message: `Restarted container ${serverId}.` });
  }

  if (req.method === "POST" && (sub === "pin" || sub === "unpin")) {
    const meta = loadMeta(serverId);
    if (meta) {
      meta.pinAwake = sub === "pin";
      saveMeta(meta);
    }
    invalidateCaches(serverId);
    return json({ ok: true, message: `Updated pin state (${sub}) for ${serverId}.` });
  }

  if (req.method === "GET" && sub === "logs") {
    const tail = Math.min(500, Math.max(10, Number(url.searchParams.get("tail") || "150")));
    const logs = await runCmd(
      ["docker", "compose", "-f", composeFile, "logs", "--no-color", "--tail", String(tail)],
      dir
    );
    return json({ ok: true, lines: (logs.stdout || logs.stderr || "").split("\n").filter(Boolean) });
  }

  if (req.method === "POST" && sub === "command") {
    const parsed = await readJsonBody<{ command?: string }>(req, { allowEmpty: true });
    if (!parsed.ok) return json({ error: parsed.error }, parsed.status);
    const command = (parsed.data.command || "").trim();
    if (!command || command.length > 240 || hasControlInjection(command)) {
      return json({ error: "Invalid command" }, 400);
    }

    const execRes = await runCmd(["docker", "exec", `sd-${serverId}`, "rcon-cli", command]);
    if (execRes.ok) {
      return json({
        ok: true,
        output: execRes.stdout || "(command executed)",
        message: `Sent command "${command}".`,
      });
    }

    // Fallback to pure TCP Source RCON when rcon-cli isn't installed in the image
    const meta = loadMeta(serverId);
    if (meta?.rconPort && meta?.rconPassword) {
      const rcon = await sendSourceRcon(PROBE_HOST, meta.rconPort, meta.rconPassword, command);
      if (rcon.ok) {
        return json({ ok: true, output: rcon.output, message: `Sent RCON "${command}".` });
      }
      return json({ error: rcon.output }, 502);
    }

    return json(
      { error: execRes.stderr || "Command failed (ensure container is running with rcon-cli or RCON configured)." },
      502
    );
  }

  if (req.method === "POST" && sub === "backup") {
    const freeDisk = await getFreeDiskMb(BACKUP_ROOT);
    if (freeDisk !== null && freeDisk < MIN_FREE_DISK_MB) {
      return json(
        { error: `Low disk space (${freeDisk} MB free < ${MIN_FREE_DISK_MB} MB required for backup).` },
        507
      );
    }
    const parsed = await readJsonBody<{ keep?: number }>(req, { allowEmpty: true });
    if (!parsed.ok) return json({ error: parsed.error }, parsed.status);
    const keep = Math.min(30, Math.max(1, Number(parsed.data.keep || 7)));
    const locked = await withServerLock(serverId, () => performBackup(serverId, keep));
    if (locked === "busy") return json({ error: "Server operation in progress" }, 409);
    if (!locked.ok) return json({ error: locked.error }, 500);
    invalidateCaches(serverId);
    return json({
      ok: true,
      backup: {
        filename: locked.filename!,
        sizeBytes: locked.sizeBytes!,
        createdAt: Date.now(),
      },
      message: `Created backup ${locked.filename} (${Math.round((locked.sizeBytes || 0) / 1024)} KB).`,
    });
  }

  if (req.method === "GET" && sub === "backups" && !arg) {
    const bDir = getBackupDir(serverId);
    if (!existsSync(bDir)) return json({ ok: true, backups: [] });
    const backups = readdirSync(bDir)
      .filter((f) => f.endsWith(".tar.gz"))
      .map((filename) => {
        const st = statSync(join(bDir, filename));
        return { filename, sizeBytes: st.size, createdAt: st.mtimeMs };
      })
      .sort((a, b) => b.createdAt - a.createdAt);
    return json({ ok: true, backups });
  }

  if (req.method === "GET" && sub === "backups" && arg) {
    if (!isSafeBackupFilename(arg)) return json({ error: "Invalid backup filename" }, 400);
    const bDir = getBackupDir(serverId);
    const archivePath = resolve(bDir, arg);
    if (!archivePath.startsWith(`${bDir}${sep}`)) {
      return json({ error: "Invalid backup path" }, 400);
    }
    if (!existsSync(archivePath)) return json({ error: "Backup archive not found" }, 404);
    const file = readFileSync(archivePath);
    return new Response(file, {
      status: 200,
      headers: {
        "Content-Type": "application/gzip",
        "Content-Disposition": `attachment; filename="${arg}"`,
        "Content-Length": String(file.byteLength),
      },
    });
  }

  if (req.method === "DELETE" && sub === "backups" && arg) {
    if (!isSafeBackupFilename(arg)) return json({ error: "Invalid backup filename" }, 400);
    const bDir = getBackupDir(serverId);
    const archivePath = resolve(bDir, arg);
    if (!archivePath.startsWith(`${bDir}${sep}`)) {
      return json({ error: "Invalid backup path" }, 400);
    }
    if (!existsSync(archivePath)) return json({ error: "Backup archive not found" }, 404);
    rmSync(archivePath, { force: true });
    return json({ ok: true, deleted: arg });
  }

  if (req.method === "POST" && sub === "restore") {
    const parsed = await readJsonBody<{ filename?: string }>(req, { allowEmpty: true });
    if (!parsed.ok) return json({ error: parsed.error }, parsed.status);
    const filename = (parsed.data.filename || "").trim();
    if (!isSafeBackupFilename(filename)) return json({ error: "Invalid backup filename" }, 400);
    const bDir = getBackupDir(serverId);
    const archivePath = resolve(bDir, filename);
    if (!archivePath.startsWith(`${bDir}${sep}`)) {
      return json({ error: "Invalid backup path" }, 400);
    }
    if (!existsSync(archivePath)) return json({ error: "Backup archive not found" }, 404);

    const locked = await withServerLock(serverId, async () => {
      const wasRunning = await isContainerRunning(serverId, false);
      if (wasRunning) {
        const meta = loadMeta(serverId);
        if (meta) {
          meta.stoppedIntentionally = true;
          saveMeta(meta);
        }
        await runCmd(["docker", "compose", "-f", composeFile, "stop", "-t", String(meta?.stopGraceSeconds || 60)], dir);
      }
      await performBackup(serverId, 10, "pre-restore");
      const dataDir = join(dir, "srv-data", serverId);
      rmSync(dataDir, { recursive: true, force: true });
      mkdirSync(dataDir, { recursive: true });
      const extract = await runCmd(["tar", "-xzf", archivePath, "-C", dataDir]);
      if (!extract.ok) return { ok: false as const, error: extract.stderr || "tar restore failed" };
      if (wasRunning) {
        const meta = loadMeta(serverId);
        if (meta) {
          meta.stoppedIntentionally = false;
          saveMeta(meta);
        }
        await runCmd(["docker", "compose", "-f", composeFile, "up", "-d"], dir);
        invalidateCaches(serverId);
        statusCache.set(serverId, { running: true, checkedAt: Date.now() });
        lastKnownGameId.delete(serverId);
      } else {
        invalidateCaches(serverId);
      }
      return { ok: true as const, wasRunning };
    });

    if (locked === "busy") return json({ error: "Server operation in progress" }, 409);
    if (!locked.ok) return json({ error: locked.error }, 500);
    return json({
      ok: true,
      message: `Restored ${serverId} from ${filename}${locked.wasRunning ? " and restarted server" : ""}.`,
    });
  }

  return json({ error: "Method not allowed" }, 405);
}

const server = Bun.serve({
  port: PORT,
  hostname: "0.0.0.0",
  fetch: handleRequest,
});

const shutdown = (signal: string) => {
  console.log(`[game-dock] received ${signal}, shutting down cleanly...`);
  clearInterval(pollTimer);
  server.stop();
  process.exit(0);
};
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

console.log(
  `game-dock v${VERSION} listening on :${PORT} (probe: ${PROBE_HOST}, poll: ${Math.round(POLL_INTERVAL_MS / 1000)}s, root: ${DATA_ROOT})`
);
