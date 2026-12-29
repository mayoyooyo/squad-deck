export interface LibraryGameItem {
  appid: number;
  name: string;
  headerImage: string | null;
  source: string;
  ownerNames: string[];
  owners?: Array<{ steamId: string; displayName: string; avatarUrl: string | null; isPrimary: boolean; userDisplayName: string | null; userRole: "host" | "member" | null }>;
  copyCount: number;
  playable: boolean;
  excludeReason: string | null;
  remotePlayTogether: boolean;
  onlineCoop: boolean;
  localCoop: boolean;
  playtimeMinutes: number;
  reviewPct: number | null;
  releaseDate: string | null;
  platforms: { windows: boolean; mac: boolean; linux: boolean };
  genres: string[];
  tags: Array<{ name: string; votes: number }>;
  status: string;
  sessionLength: string | null;
  notes: string;
  hostableServer?: {
    catalogId: string;
    recommendedRamMb: number;
    defaultPort: number;
  } | null;
  activeServer?: {
    id: string;
    name: string;
    status: string;
    hostPort: number;
    tailscaleIp: string;
  } | null;
}

export interface TagCloudItem {
  id: number;
  name: string;
  gameCount: number;
  totalVotes: number;
}

export interface LibraryStats {
  totalLibrary: number;
  remotePlayCount: number;
  onlineCoopCount: number;
  familySharedCount: number;
  hostableCount?: number;
  filteredCount: number;
}

export interface EnrichProgress {
  done: number;
  pending: number;
  failed: number;
  total: number;
}

export interface LibraryAccountSummary {
  steamId: string;
  displayName: string;
  avatarUrl: string | null;
  isPrimary: boolean;
  gameCount: number;
  userDisplayName: string | null;
  userRole: "host" | "member" | null;
}
