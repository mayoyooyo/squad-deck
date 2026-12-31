export interface PlayitLogInfo {
  agentId: string | null;
  accountStatus: string | null;
  tunnelCount: number;
  pendingTunnelCount: number;
  disabledTunnelCount: number;
  claimUrl: string | null;
  lastError: string | null;
  connected: boolean;
}

export interface PlayitStatus extends PlayitLogInfo {
  available: boolean;
  exists: boolean;
  running: boolean;
  status: string;
  startedAt: string | null;
  restartCount: number;
  networkMode: string | null;
  hasSecretKey: boolean;
  dashboardUrl: string;
  checkedAt: number;
  mode: "live_agent" | "local_preview";
  composeHint: string;
  detail?: string;
}

export function redactPlayitSecrets(input: string): string {
  return input
    .replace(/\b(SECRET_KEY|secret_key|secret|api_key|token|authorization)\s*[=:]\s*([^\s"',;]+)/gi, "$1=REDACTED")
    .replace(/\b[0-9a-f]{48,}\b/gi, "REDACTED");
}

export function parsePlayitLogs(rawLogs: string): PlayitLogInfo {
  const agentIdMatch = rawLogs.match(/agent_id=([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i);
  const statusMatch = rawLogs.match(/account_status="([^"]+)"/i);
  const tunnelMatch = rawLogs.match(/tunnel_count=(\d+)/i);
  const pendingMatch = rawLogs.match(/pending_tunnel_count=(\d+)/i);
  const disabledMatch = rawLogs.match(/disabled_tunnel_count=(\d+)/i);
  const claimMatches = Array.from(rawLogs.matchAll(/https:\/\/playit\.gg\/claim\/[A-Za-z0-9_-]+/g));
  const claimUrl = claimMatches.length > 0 ? claimMatches[claimMatches.length - 1][0] : null;

  const connected = /playit connected; tunnels loaded/i.test(rawLogs);

  const lines = rawLogs
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  let lastError: string | null = null;
  for (let i = lines.length - 1; i >= 0; i--) {
    if (/\bERROR\b/i.test(lines[i])) {
      lastError = redactPlayitSecrets(lines[i]).slice(0, 260);
      break;
    }
  }

  return {
    agentId: agentIdMatch ? agentIdMatch[1] : null,
    accountStatus: statusMatch ? statusMatch[1] : null,
    tunnelCount: tunnelMatch ? Number(tunnelMatch[1]) : 0,
    pendingTunnelCount: pendingMatch ? Number(pendingMatch[1]) : 0,
    disabledTunnelCount: disabledMatch ? Number(disabledMatch[1]) : 0,
    claimUrl,
    lastError,
    connected,
  };
}

export function buildPlayitDashboardUrl(agentId: string | null): string {
  return agentId
    ? `https://playit.gg/account/agents/${encodeURIComponent(agentId)}`
    : "https://playit.gg/account/agents";
}

export function getPlayitTunnelPreset(catalogId: string): {
  tunnelType: string;
  protocol: "tcp" | "udp" | "both";
  note: string;
} {
  if (catalogId === "minecraft") {
    return {
      tunnelType: "Minecraft Java",
      protocol: "tcp",
      note: "Select 'Minecraft Java' in playit.gg (free TCP tunnel).",
    };
  }
  if (catalogId === "core-keeper") {
    return {
      tunnelType: "UDP",
      protocol: "udp",
      note: "Core Keeper normally uses Steam Relay Game ID; tunnel only needed for direct IP.",
    };
  }
  return {
    tunnelType: "TCP+UDP",
    protocol: "both",
    note: "Match the server's published protocol and local port.",
  };
}
