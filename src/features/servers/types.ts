export type NetworkMode = "public" | "lan";

export interface AllocatedPortMapping {
  hostPort: number;
  containerPort: number;
  protocol: "tcp" | "udp" | "both";
  label: string;
}

export interface QuickCommand {
  label: string;
  command: string;
}

export interface CatalogEntry {
  id: string;
  appid: number | null;
  name: string;
  shortDesc: string;
  image: string;
  flavors: Array<{ id: string; label: string; defaultVersion: string }>;
  versionPresets?: string[];
  defaultPort: number;
  suggestedPort: number;
  suggestedCompanionPort: number | null;
  suggestedExtraPorts: AllocatedPortMapping[];
  protocol: "tcp" | "udp" | "both";
  minRamMb: number;
  recommendedRamMb: number;
  defaultCpu: number;
  defaultMaxPlayers: number;
  supportsMods: boolean;
  modHint: string;
  companionLabel?: string;
  companionPort?: number;
  ownedInLibrary: boolean;
  copyCount: number;
  provisionedCount: number;
  quickCommands?: QuickCommand[];
  isCustom?: boolean;
}

export interface ContainerStatsInfo {
  cpuPct: number;
  memUsageMb: number;
  memLimitMb: number;
  uptime: string;
}

export interface HostedServerItem {
  id: string;
  catalogId: string;
  catalogName: string;
  appid: number | null;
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
  pinAwake: boolean;
  status: "online" | "booting" | "sleeping" | "stopped";
  playerCount: number;
  maxPlayers: number;
  gameId?: string | null;
  autoSleepRemainingSec?: number | null;
  bootedAt?: number | null;
  lastPlayerSeenAt?: number | null;
  stats?: ContainerStatsInfo | null;
  crash?: { oomKilled: boolean; exitCode: number; error: string } | null;
  lastBackupAt?: number | null;
  mods: string[];
  config: Record<string, string>;
  hasPassword: boolean;
  lanIp: string;
  publicAddr: string;
  companionUrl: string;
  companionLabel: string | null;
  steamConnectUrls?: {
    lan: string | null;
    public: string | null;
  };
  quickCommands: QuickCommand[];
  composeSnippet: string;
}

export interface ActivityEntry {
  id: number;
  serverId: string;
  action: string;
  actor: string;
  detail: string;
  createdAt: number;
}

export interface BackupEntry {
  filename: string;
  sizeBytes: number;
  createdAt: number;
}

export interface HostBudget {
  hostRamMb: number;
  hostRamReserveMb: number;
  usableRamMb: number;
  allocatedRamMb: number;
  runningRamMb?: number;
  hostUsedRamMb: number;
  availableRamMb: number;
  swapTotalMb: number;
  swapUsedMb: number;
  freeDiskMb: number | null;
  runningActualRamMb: number;
  runningReservedRamMb: number;
}

export interface AgentHealthInfo {
  mode: "live_agent" | "local_preview";
  reachable: boolean;
  availableRamMb?: number;
  cpuCores?: number;
  dockerVersion?: string;
}

export interface AuthState {
  pinConfigured: boolean;
  authRequired: boolean;
  authenticated: boolean;
}

export interface OverviewResponse {
  catalog: CatalogEntry[];
  servers: HostedServerItem[];
  activity: ActivityEntry[];
  stackComposeSnippet: string;
  agentMode: "live_agent" | "local_preview";
  agentHealth: AgentHealthInfo;
  auth?: AuthState;
  hostBudget: HostBudget;
  defaults?: { lanIp: string; publicAddr: string };
  statsById?: Record<string, ContainerStatsInfo | null>;
}
