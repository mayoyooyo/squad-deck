import type { PlayitStatus } from "@/lib/servers/playit";
import { APP_CONFIG } from "@/lib/config";
import type { AllocatedPortMapping } from "@/lib/servers/catalog";
import { getRuntimeSettings } from "@/lib/settings";

export type ServerAction = "start" | "stop" | "restart" | "pin" | "unpin" | "update";

export interface ContainerStats {
  cpuPct: number;
  memUsageMb: number;
  memLimitMb: number;
  uptime: string;
}

export interface AgentResult {
  mode: "live_agent" | "local_preview";
  ok: boolean;
  status?: "online" | "booting" | "sleeping" | "stopped";
  detail: string;
}

export interface HostMetrics {
  hostRamMb: number;
  usedRamMb: number;
  availableRamMb: number;
  swapTotalMb: number;
  swapUsedMb: number;
  freeDiskMb: number | null;
  cpuCores: number;
  dockerVersion?: string | null;
}

export interface AgentCrashInfo {
  oomKilled: boolean;
  exitCode: number;
  error: string;
}

export interface AgentServerSnapshot {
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
  crash?: AgentCrashInfo | null;
  lastBackupAt?: number | null;
}

export interface AgentOverview {
  ok: boolean;
  mode: "live_agent" | "local_preview";
  cachedAt?: number;
  host: HostMetrics | null;
  servers: Record<string, AgentServerSnapshot>;
}

export interface AgentHealth {
  mode: "live_agent" | "local_preview";
  reachable: boolean;
  hostRamMb: number;
  hostRamReserveMb: number;
  availableRamMb?: number;
  freeDiskMb?: number | null;
  cpuCores?: number;
  dockerVersion?: string;
}

export interface AgentProvisionSpec {
  id: string;
  catalogId: string;
  name: string;
  containerName: string;
  image: string;
  flavor: string;
  version: string;
  ramLimitMb: number;
  cpuLimit: number;
  hostPort: number;
  companionPort: number | null;
  extraPorts: AllocatedPortMapping[];
  protocol: string;
  idleTimeoutMinutes: number;
  maxPlayers: number;
  mods: string[];
  config: Record<string, string>;
  composeYaml: string;
  queryProtocol?: string;
  queryPort?: number;
  stopGraceSeconds?: number;
  bootGraceMinutes?: number;
  containerDataPath?: string;
  rconPort?: number | null;
}

export function isLiveAgentConfigured(): boolean {
  return Boolean(APP_CONFIG.GAME_DOCK_AGENT_URL.trim());
}

function getAgentHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (APP_CONFIG.GAME_DOCK_AGENT_TOKEN) {
    headers.Authorization = `Bearer ${APP_CONFIG.GAME_DOCK_AGENT_TOKEN}`;
  }
  return headers;
}

function getAgentBaseUrl(): string {
  return APP_CONFIG.GAME_DOCK_AGENT_URL.replace(/\/+$/, "");
}

export async function getAgentHealth(): Promise<AgentHealth> {
  const runtime = getRuntimeSettings();
  if (!isLiveAgentConfigured()) {
    return {
      mode: "local_preview",
      reachable: false,
      hostRamMb: runtime.hostRamMb,
      hostRamReserveMb: runtime.hostRamReserveMb,
    };
  }

  try {
    const res = await fetch(`${getAgentBaseUrl()}/health`, {
      headers: getAgentHeaders(),
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) {
      return {
        mode: "live_agent",
        reachable: false,
        hostRamMb: runtime.hostRamMb,
        hostRamReserveMb: runtime.hostRamReserveMb,
      };
    }
    const data = (await res.json().catch(() => ({}))) as {
      hostRamMb?: number;
      availableRamMb?: number;
      freeDiskMb?: number | null;
      cpuCores?: number;
      dockerVersion?: string;
    };
    return {
      mode: "live_agent",
      reachable: true,
      hostRamMb: data.hostRamMb ?? runtime.hostRamMb,
      hostRamReserveMb: runtime.hostRamReserveMb,
      availableRamMb: data.availableRamMb,
      freeDiskMb: data.freeDiskMb ?? null,
      cpuCores: data.cpuCores,
      dockerVersion: data.dockerVersion,
    };
  } catch {
    return {
      mode: "live_agent",
      reachable: false,
      hostRamMb: runtime.hostRamMb,
      hostRamReserveMb: runtime.hostRamReserveMb,
    };
  }
}

export async function provisionServerOnAgent(
  spec: AgentProvisionSpec
): Promise<AgentResult> {
  if (!isLiveAgentConfigured()) {
    return {
      mode: "local_preview",
      ok: true,
      status: "stopped",
      detail: `Created "${spec.name}" in Local Preview mode (Docker Compose YAML ready).`,
    };
  }

  const res = await fetch(`${getAgentBaseUrl()}/api/servers`, {
    method: "POST",
    headers: getAgentHeaders(),
    body: JSON.stringify(spec),
    signal: AbortSignal.timeout(20000),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => res.statusText);
    return {
      mode: "live_agent",
      ok: false,
      detail: `Agent failed to provision server (${res.status}): ${text}`,
    };
  }

  const data = (await res.json().catch(() => ({}))) as {
    status?: "online" | "booting" | "sleeping" | "stopped";
    message?: string;
  };
  return {
    mode: "live_agent",
    ok: true,
    status: data.status ?? "stopped",
    detail: data.message || `Provisioned "${spec.name}" on Debian sidecar.`,
  };
}

export async function updateServerOnAgent(
  serverId: string,
  spec: AgentProvisionSpec
): Promise<AgentResult> {
  if (!isLiveAgentConfigured()) {
    return {
      mode: "local_preview",
      ok: true,
      detail: `Updated "${spec.name}" configuration in Local Preview mode.`,
    };
  }

  const res = await fetch(
    `${getAgentBaseUrl()}/api/servers/${encodeURIComponent(serverId)}`,
    {
      method: "PATCH",
      headers: getAgentHeaders(),
      body: JSON.stringify(spec),
      signal: AbortSignal.timeout(15000),
    }
  );

  if (!res.ok) {
    const text = await res.text().catch(() => res.statusText);
    return {
      mode: "live_agent",
      ok: false,
      detail: `Agent failed to update server (${res.status}): ${text}`,
    };
  }

  return {
    mode: "live_agent",
    ok: true,
    detail: `Updated "${spec.name}" on Debian sidecar.`,
  };
}

export async function deleteServerOnAgent(
  serverId: string,
  removeData = false
): Promise<AgentResult> {
  if (!isLiveAgentConfigured()) {
    return {
      mode: "local_preview",
      ok: true,
      detail: `Removed server "${serverId}" from Local Preview registry.`,
    };
  }

  const res = await fetch(
    `${getAgentBaseUrl()}/api/servers/${encodeURIComponent(serverId)}?removeData=${removeData ? "true" : "false"}`,
    {
      method: "DELETE",
      headers: getAgentHeaders(),
      signal: AbortSignal.timeout(15000),
    }
  );

  if (!res.ok) {
    const text = await res.text().catch(() => res.statusText);
    return {
      mode: "live_agent",
      ok: false,
      detail: `Agent failed to delete container (${res.status}): ${text}`,
    };
  }

  return {
    mode: "live_agent",
    ok: true,
    detail: `Removed container "${serverId}" on Debian sidecar (world data preserved: ${!removeData}).`,
  };
}

/**
 * Forwards lifecycle actions to the authenticated game-dock sidecar on Debian when configured.
 * Falls back cleanly to Local Preview mode so the UI and config generator work standalone on Mac.
 */
export async function dispatchServerAction(
  serverId: string,
  action: ServerAction,
  payload?: Record<string, unknown>
): Promise<AgentResult> {
  if (!isLiveAgentConfigured()) {
    const nextStatus =
      action === "start" || action === "restart" || action === "update"
        ? "online"
        : action === "stop"
          ? "stopped"
          : undefined;
    return {
      mode: "local_preview",
      ok: true,
      status: nextStatus,
      detail: `Simulated "${action}" in Local Preview mode (configure GAME_DOCK_AGENT_URL for live Debian Docker control).`,
    };
  }

  const res = await fetch(
    `${getAgentBaseUrl()}/api/servers/${encodeURIComponent(serverId)}/${action}`,
    {
      method: "POST",
      headers: getAgentHeaders(),
      body: JSON.stringify(payload ?? {}),
      signal: AbortSignal.timeout(action === "update" ? 120000 : 15000),
    }
  );

  if (!res.ok) {
    const text = await res.text().catch(() => res.statusText);
    return {
      mode: "live_agent",
      ok: false,
      detail: `Agent returned ${res.status}: ${text}`,
    };
  }

  const data = (await res.json().catch(() => ({}))) as {
    status?: "online" | "booting" | "sleeping" | "stopped";
    message?: string;
  };
  return {
    mode: "live_agent",
    ok: true,
    status: data.status,
    detail: data.message || `Agent executed "${action}" successfully.`,
  };
}

export async function getServerLogsFromAgent(
  serverId: string,
  tail = 150
): Promise<{ mode: "live_agent" | "local_preview"; ok: boolean; lines: string[]; detail?: string }> {
  if (!isLiveAgentConfigured()) {
    return {
      mode: "local_preview",
      ok: true,
      lines: [
        "[local-preview] No live game-dock sidecar configured.",
        "[local-preview] Set GAME_DOCK_AGENT_URL and GAME_DOCK_AGENT_TOKEN to stream live container logs.",
      ],
    };
  }

  const boundedTail = Math.min(500, Math.max(10, Math.floor(tail)));
  const res = await fetch(
    `${getAgentBaseUrl()}/api/servers/${encodeURIComponent(serverId)}/logs?tail=${boundedTail}`,
    {
      headers: getAgentHeaders(),
      signal: AbortSignal.timeout(8000),
    }
  );

  if (!res.ok) {
    const text = await res.text().catch(() => res.statusText);
    return {
      mode: "live_agent",
      ok: false,
      lines: [],
      detail: `Agent returned ${res.status}: ${text}`,
    };
  }

  const data = (await res.json().catch(() => ({}))) as { lines?: string[] };
  return {
    mode: "live_agent",
    ok: true,
    lines: Array.isArray(data.lines) ? data.lines : [],
  };
}

export interface BackupEntry {
  filename: string;
  sizeBytes: number;
  createdAt: number;
}

export async function createServerBackupOnAgent(
  serverId: string,
  keepCount = 7
): Promise<{
  mode: "live_agent" | "local_preview";
  ok: boolean;
  backup?: BackupEntry;
  detail: string;
}> {
  if (!isLiveAgentConfigured()) {
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    return {
      mode: "local_preview",
      ok: true,
      backup: {
        filename: `${serverId}-${stamp}.tar.gz`,
        sizeBytes: 0,
        createdAt: Date.now(),
      },
      detail: `Simulated backup snapshot in Local Preview mode (connect game-dock for real tar.gz backups).`,
    };
  }

  const res = await fetch(
    `${getAgentBaseUrl()}/api/servers/${encodeURIComponent(serverId)}/backup`,
    {
      method: "POST",
      headers: getAgentHeaders(),
      body: JSON.stringify({ keep: Math.min(30, Math.max(1, keepCount)) }),
      signal: AbortSignal.timeout(60000),
    }
  );

  if (!res.ok) {
    const text = await res.text().catch(() => res.statusText);
    return {
      mode: "live_agent",
      ok: false,
      detail: `Agent backup failed (${res.status}): ${text}`,
    };
  }

  const data = (await res.json().catch(() => ({}))) as {
    backup?: BackupEntry;
    message?: string;
  };
  return {
    mode: "live_agent",
    ok: true,
    backup: data.backup,
    detail: data.message || `Created backup archive for "${serverId}".`,
  };
}

export async function listServerBackupsOnAgent(serverId: string): Promise<{
  mode: "live_agent" | "local_preview";
  ok: boolean;
  backups: BackupEntry[];
  detail?: string;
}> {
  if (!isLiveAgentConfigured()) {
    return {
      mode: "local_preview",
      ok: true,
      backups: [],
      detail: "Connect game-dock sidecar to browse real archive files on disk.",
    };
  }

  const res = await fetch(
    `${getAgentBaseUrl()}/api/servers/${encodeURIComponent(serverId)}/backups`,
    {
      headers: getAgentHeaders(),
      signal: AbortSignal.timeout(8000),
    }
  );

  if (!res.ok) {
    const text = await res.text().catch(() => res.statusText);
    return {
      mode: "live_agent",
      ok: false,
      backups: [],
      detail: `Agent returned ${res.status}: ${text}`,
    };
  }

  const data = (await res.json().catch(() => ({}))) as { backups?: BackupEntry[] };
  return {
    mode: "live_agent",
    ok: true,
    backups: Array.isArray(data.backups) ? data.backups : [],
  };
}

export async function restoreServerBackupOnAgent(
  serverId: string,
  filename: string
): Promise<{
  mode: "live_agent" | "local_preview";
  ok: boolean;
  detail: string;
}> {
  if (!isLiveAgentConfigured()) {
    return {
      mode: "local_preview",
      ok: true,
      detail: `Simulated restore from "${filename}" in Local Preview mode.`,
    };
  }

  const res = await fetch(
    `${getAgentBaseUrl()}/api/servers/${encodeURIComponent(serverId)}/restore`,
    {
      method: "POST",
      headers: getAgentHeaders(),
      body: JSON.stringify({ filename }),
      signal: AbortSignal.timeout(90000),
    }
  );

  if (!res.ok) {
    const text = await res.text().catch(() => res.statusText);
    return {
      mode: "live_agent",
      ok: false,
      detail: `Agent restore failed (${res.status}): ${text}`,
    };
  }

  const data = (await res.json().catch(() => ({}))) as { message?: string };
  return {
    mode: "live_agent",
    ok: true,
    detail: data.message || `Restored "${serverId}" from ${filename}.`,
  };
}

export async function sendServerCommandToAgent(
  serverId: string,
  command: string
): Promise<{
  mode: "live_agent" | "local_preview";
  ok: boolean;
  output: string;
  detail: string;
}> {
  if (!isLiveAgentConfigured()) {
    return {
      mode: "local_preview",
      ok: true,
      output: `[local-preview] Executed "${command}" on ${serverId} (simulated).`,
      detail: `Simulated command "${command}" in Local Preview mode.`,
    };
  }

  const res = await fetch(
    `${getAgentBaseUrl()}/api/servers/${encodeURIComponent(serverId)}/command`,
    {
      method: "POST",
      headers: getAgentHeaders(),
      body: JSON.stringify({ command }),
      signal: AbortSignal.timeout(10000),
    }
  );

  if (!res.ok) {
    const text = await res.text().catch(() => res.statusText);
    return {
      mode: "live_agent",
      ok: false,
      output: "",
      detail: `Agent command failed (${res.status}): ${text}`,
    };
  }

  const data = (await res.json().catch(() => ({}))) as {
    output?: string;
    message?: string;
  };
  return {
    mode: "live_agent",
    ok: true,
    output: data.output || "",
    detail: data.message || `Sent command "${command}".`,
  };
}

export async function getServerStatusFromAgent(serverId: string): Promise<{
  mode: "live_agent" | "local_preview";
  ok: boolean;
  status?: "online" | "booting" | "sleeping" | "stopped";
  playerCount?: number;
}> {
  if (!isLiveAgentConfigured()) {
    return { mode: "local_preview", ok: true };
  }

  try {
    const res = await fetch(
      `${getAgentBaseUrl()}/api/servers/${encodeURIComponent(serverId)}/status`,
      {
        headers: getAgentHeaders(),
        signal: AbortSignal.timeout(4000),
      }
    );
    if (!res.ok) return { mode: "live_agent", ok: false };
    const data = (await res.json().catch(() => ({}))) as {
      status?: "online" | "booting" | "sleeping" | "stopped";
      playerCount?: number;
    };
    return {
      mode: "live_agent",
      ok: true,
      status: data.status,
      playerCount: data.playerCount,
    };
  } catch {
    return { mode: "live_agent", ok: false };
  }
}

export async function getServerStatsFromAgent(serverId: string): Promise<{
  mode: "live_agent" | "local_preview";
  ok: boolean;
  stats: ContainerStats | null;
}> {
  if (!isLiveAgentConfigured()) {
    return { mode: "local_preview", ok: true, stats: null };
  }
  try {
    const res = await fetch(
      `${getAgentBaseUrl()}/api/servers/${encodeURIComponent(serverId)}/stats`,
      {
        headers: getAgentHeaders(),
        signal: AbortSignal.timeout(5000),
      }
    );
    if (!res.ok) return { mode: "live_agent", ok: false, stats: null };
    const data = (await res.json().catch(() => ({}))) as { stats?: ContainerStats | null };
    return { mode: "live_agent", ok: true, stats: data.stats ?? null };
  } catch {
    return { mode: "live_agent", ok: false, stats: null };
  }
}

export async function downloadServerBackupFromAgent(
  serverId: string,
  filename: string
): Promise<{ ok: boolean; status: number; body?: ArrayBuffer; error?: string }> {
  if (!isLiveAgentConfigured()) {
    return {
      ok: false,
      status: 404,
      error: "Live game-dock sidecar is not configured (no archive on disk in Local Preview).",
    };
  }
  const res = await fetch(
    `${getAgentBaseUrl()}/api/servers/${encodeURIComponent(serverId)}/backups/${encodeURIComponent(filename)}`,
    {
      headers: getAgentHeaders(),
      signal: AbortSignal.timeout(60000),
    }
  );
  if (!res.ok) {
    const text = await res.text().catch(() => res.statusText);
    return { ok: false, status: res.status, error: text };
  }
  return { ok: true, status: 200, body: await res.arrayBuffer() };
}

export async function deleteServerBackupOnAgent(
  serverId: string,
  filename: string
): Promise<{ mode: "live_agent" | "local_preview"; ok: boolean; detail: string }> {
  if (!isLiveAgentConfigured()) {
    return {
      mode: "local_preview",
      ok: true,
      detail: `Simulated delete of "${filename}" in Local Preview mode.`,
    };
  }
  const res = await fetch(
    `${getAgentBaseUrl()}/api/servers/${encodeURIComponent(serverId)}/backups/${encodeURIComponent(filename)}`,
    {
      method: "DELETE",
      headers: getAgentHeaders(),
      signal: AbortSignal.timeout(10000),
    }
  );
  if (!res.ok) {
    const text = await res.text().catch(() => res.statusText);
    return { ok: false, mode: "live_agent", detail: `Agent returned ${res.status}: ${text}` };
  }
  return { ok: true, mode: "live_agent", detail: `Deleted backup "${filename}".` };
}

const overviewInFlight = new Map<boolean, Promise<AgentOverview>>();

export async function getOverviewFromAgent(
  forceRefresh = false
): Promise<AgentOverview> {
  if (!isLiveAgentConfigured()) {
    return {
      ok: false,
      mode: "local_preview",
      host: null,
      servers: {},
    };
  }

  const existing = overviewInFlight.get(forceRefresh);
  if (existing) return existing;

  const task = (async (): Promise<AgentOverview> => {
    try {
      const qs = forceRefresh ? "?refresh=1" : "";
      const res = await fetch(`${getAgentBaseUrl()}/api/overview${qs}`, {
        headers: getAgentHeaders(),
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) {
        return {
          ok: false,
          mode: "live_agent",
          host: null,
          servers: {},
        };
      }
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        cachedAt?: number;
        host?: HostMetrics | null;
        servers?: Record<string, AgentServerSnapshot>;
      } | null;
      if (!data || !data.host) {
        return {
          ok: false,
          mode: "live_agent",
          host: null,
          servers: {},
        };
      }
      return {
        ok: true,
        mode: "live_agent",
        cachedAt: data.cachedAt,
        host: data.host,
        servers: data.servers ?? {},
      };
    } catch {
      return {
        ok: false,
        mode: "live_agent",
        host: null,
        servers: {},
      };
    } finally {
      overviewInFlight.delete(forceRefresh);
    }
  })();

  overviewInFlight.set(forceRefresh, task);
  return task;
}


const PLAYIT_COMPOSE_HINT =
  "PLAYIT_SECRET=<your_secret> docker compose --profile host --profile tunnel up -d playit";

export async function getPlayitStatusFromAgent(): Promise<PlayitStatus> {
  const fallback = (mode: "live_agent" | "local_preview", detail?: string): PlayitStatus => ({
    available: false,
    exists: false,
    running: false,
    status: "unavailable",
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
    checkedAt: Date.now(),
    mode,
    composeHint: PLAYIT_COMPOSE_HINT,
    detail,
  });

  if (!isLiveAgentConfigured()) {
    return fallback("local_preview", "game-dock agent is not configured.");
  }

  try {
    const res = await fetch(`${getAgentBaseUrl()}/api/playit/status`, {
      headers: getAgentHeaders(),
      signal: AbortSignal.timeout(6000),
      cache: "no-store",
    });
    if (!res.ok) {
      return fallback("live_agent", `game-dock returned HTTP ${res.status}`);
    }
    const data = (await res.json()) as Partial<PlayitStatus>;
    return {
      available: true,
      exists: Boolean(data.exists),
      running: Boolean(data.running),
      status: data.status || "unknown",
      startedAt: data.startedAt ?? null,
      restartCount: Number(data.restartCount ?? 0),
      networkMode: data.networkMode ?? null,
      hasSecretKey: Boolean(data.hasSecretKey),
      agentId: data.agentId ?? null,
      accountStatus: data.accountStatus ?? null,
      tunnelCount: Number(data.tunnelCount ?? 0),
      pendingTunnelCount: Number(data.pendingTunnelCount ?? 0),
      disabledTunnelCount: Number(data.disabledTunnelCount ?? 0),
      claimUrl: data.claimUrl ?? null,
      lastError: data.lastError ?? null,
      connected: Boolean(data.connected),
      dashboardUrl: data.dashboardUrl || "https://playit.gg/account/agents",
      checkedAt: Date.now(),
      mode: "live_agent",
      composeHint: PLAYIT_COMPOSE_HINT,
    };
  } catch (err) {
    return fallback(
      "live_agent",
      err instanceof Error ? err.message : "Failed to reach game-dock."
    );
  }
}

export async function restartPlayitOnAgent(): Promise<{ ok: boolean; detail: string }> {
  if (!isLiveAgentConfigured()) {
    return { ok: false, detail: "game-dock agent is not configured." };
  }
  try {
    const res = await fetch(`${getAgentBaseUrl()}/api/playit/restart`, {
      method: "POST",
      headers: getAgentHeaders(),
      signal: AbortSignal.timeout(15000),
      cache: "no-store",
    });
    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      message?: string;
      error?: string;
    } | null;
    if (!res.ok || !data?.ok) {
      return {
        ok: false,
        detail: data?.error || `Failed to restart playit-agent (HTTP ${res.status}).`,
      };
    }
    return { ok: true, detail: data.message || "Restarted playit-agent." };
  } catch (err) {
    return {
      ok: false,
      detail: err instanceof Error ? err.message : "Failed to reach game-dock.",
    };
  }
}
