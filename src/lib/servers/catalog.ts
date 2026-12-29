import { APP_CONFIG } from "@/lib/config";

export type QueryProtocol = "mc-slp" | "a2s" | "rcon" | "http" | "core-keeper-logs";

export interface ExtraPortSpec {
  containerPort: number;
  protocol: "tcp" | "udp" | "both";
  label: string;
  internal?: boolean;
}

export interface AllocatedPortMapping {
  hostPort: number;
  containerPort: number;
  protocol: "tcp" | "udp" | "both";
  label: string;
}

export interface ServerCatalogEntry {
  id: string;
  appid: number | null; // null for non-Steam games like Minecraft
  name: string;
  shortDesc: string;
  image: string;
  flavors: Array<{ id: string; label: string; defaultVersion: string }>;
  versionPresets: string[];
  defaultPort: number;
  protocol: "tcp" | "udp" | "both";
  extraPorts: ExtraPortSpec[];
  queryProtocol: QueryProtocol;
  queryContainerPort?: number;
  containerDataPath: string;
  minRamMb: number;
  recommendedRamMb: number;
  defaultCpu: number;
  defaultMaxPlayers: number;
  stopGraceSeconds: number;
  bootGraceMinutes: number;
  supportsMods: boolean;
  modHint: string;
  companionLabel?: string;
  companionPort?: number;
  rconSaveCommands: string[];
  quickCommands: Array<{ label: string; command: string }>;
  isCustom?: boolean;
}

export const SERVER_CATALOG: ServerCatalogEntry[] = [
  {
    id: "minecraft",
    appid: null,
    name: "Minecraft (Java Edition)",
    shortDesc:
      "Auto-downloads Vanilla, Paper, Fabric, Forge, or NeoForge with Modrinth/CurseForge and BlueMap support.",
    image: "itzg/minecraft-server:latest",
    flavors: [
      { id: "PAPER", label: "Paper (Recommended)", defaultVersion: "1.21.4" },
      { id: "FABRIC", label: "Fabric (Modded)", defaultVersion: "1.21.4" },
      { id: "NEOFORGE", label: "NeoForge", defaultVersion: "1.21.4" },
      { id: "FORGE", label: "Forge", defaultVersion: "1.20.1" },
      { id: "VANILLA", label: "Vanilla", defaultVersion: "LATEST" },
    ],
    versionPresets: ["1.21.4", "1.21.1", "1.20.4", "1.20.1", "1.19.4", "LATEST"],
    defaultPort: 25565,
    protocol: "tcp",
    extraPorts: [
      { containerPort: 25575, protocol: "tcp", label: "RCON", internal: true },
    ],
    queryProtocol: "mc-slp",
    queryContainerPort: 25565,
    containerDataPath: "/data",
    minRamMb: 2048,
    recommendedRamMb: 4096,
    defaultCpu: 2,
    defaultMaxPlayers: 10,
    stopGraceSeconds: 60,
    bootGraceMinutes: 5,
    supportsMods: true,
    modHint: "Modrinth project slugs or CurseForge pack URLs (comma-separated)",
    companionLabel: "BlueMap 3D",
    companionPort: 8100,
    rconSaveCommands: ["save-all", "stop"],
    quickCommands: [
      { label: "Save World", command: "save-all" },
      { label: "List Players", command: "list" },
      { label: "Daytime", command: "time set day" },
      { label: "Clear Weather", command: "weather clear" },
    ],
  },
  {
    id: "terraria",
    appid: 105600,
    name: "Terraria",
    shortDesc:
      "Lightweight Vanilla or tModLoader dedicated server—runs smoothly on 1–2 GB RAM.",
    image: "ryshe/terraria:latest",
    flavors: [
      { id: "vanilla", label: "Vanilla", defaultVersion: "latest" },
      { id: "tmodloader", label: "tModLoader", defaultVersion: "latest" },
    ],
    versionPresets: ["latest", "1.4.4.9", "1.4.3.6"],
    defaultPort: 7777,
    protocol: "tcp",
    extraPorts: [],
    queryProtocol: "rcon",
    containerDataPath: "/root/.local/share/Terraria/Worlds",
    minRamMb: 1024,
    recommendedRamMb: 2048,
    defaultCpu: 1,
    defaultMaxPlayers: 8,
    stopGraceSeconds: 45,
    bootGraceMinutes: 5,
    supportsMods: true,
    modHint: "tModLoader Workshop IDs (comma-separated)",
    rconSaveCommands: ["save", "exit"],
    quickCommands: [
      { label: "Save World", command: "save" },
      { label: "Players", command: "playing" },
      { label: "Set Noon", command: "noon" },
    ],
  },
  {
    id: "valheim",
    appid: 892970,
    name: "Valheim",
    shortDesc:
      "Auto-updating SteamCMD Viking survival server with optional BepInEx / Valheim Plus mod loader.",
    image: "lloesche/valheim-server:latest",
    flavors: [
      { id: "public", label: "Public Branch", defaultVersion: "latest" },
      { id: "bepinex", label: "Public + BepInEx", defaultVersion: "latest" },
      { id: "ptb", label: "Public Test Branch", defaultVersion: "public-test" },
    ],
    versionPresets: ["latest", "public-test"],
    defaultPort: 2456,
    protocol: "udp",
    extraPorts: [
      { containerPort: 2457, protocol: "udp", label: "Steam Query" },
    ],
    queryProtocol: "a2s",
    queryContainerPort: 2457,
    containerDataPath: "/config",
    minRamMb: 2048,
    recommendedRamMb: 4096,
    defaultCpu: 2,
    defaultMaxPlayers: 10,
    stopGraceSeconds: 60,
    bootGraceMinutes: 10,
    supportsMods: true,
    modHint: "Thunderstore mod IDs or BepInEx plugin names",
    rconSaveCommands: ["save", "quit"],
    quickCommands: [
      { label: "Save World", command: "save" },
      { label: "Server Info", command: "info" },
    ],
  },
  {
    id: "palworld",
    appid: 1623730,
    name: "Palworld",
    shortDesc:
      "Dedicated Palworld server with automatic backups, RCON save, and idle auto-sleep.",
    image: "thijsvanloef/palworld-server-docker:latest",
    flavors: [{ id: "latest", label: "Latest Stable", defaultVersion: "latest" }],
    versionPresets: ["latest"],
    defaultPort: 8211,
    protocol: "udp",
    extraPorts: [
      { containerPort: 27015, protocol: "udp", label: "Steam Query" },
      { containerPort: 25575, protocol: "tcp", label: "RCON", internal: true },
    ],
    queryProtocol: "a2s",
    queryContainerPort: 27015,
    containerDataPath: "/palworld",
    minRamMb: 6144,
    recommendedRamMb: 8192,
    defaultCpu: 4,
    defaultMaxPlayers: 8,
    stopGraceSeconds: 90,
    bootGraceMinutes: 15,
    supportsMods: false,
    modHint: "Configure gameplay multipliers in Server Settings",
    rconSaveCommands: ["Save", "Shutdown 15 Auto-sleep"],
    quickCommands: [
      { label: "Save World", command: "Save" },
      { label: "Show Players", command: "ShowPlayers" },
      { label: "Server Info", command: "Info" },
    ],
  },
  {
    id: "factorio",
    appid: 427520,
    name: "Factorio",
    shortDesc:
      "Headless multiplayer factory server with ultra-low RAM usage and seamless save sync.",
    image: "factoriotools/factorio:stable",
    flavors: [
      { id: "stable", label: "Stable", defaultVersion: "stable" },
      { id: "latest", label: "Experimental", defaultVersion: "latest" },
    ],
    versionPresets: ["stable", "latest", "1.1.110"],
    defaultPort: 34197,
    protocol: "udp",
    extraPorts: [],
    queryProtocol: "rcon",
    containerDataPath: "/factorio",
    minRamMb: 1024,
    recommendedRamMb: 2048,
    defaultCpu: 2,
    defaultMaxPlayers: 8,
    stopGraceSeconds: 45,
    bootGraceMinutes: 5,
    supportsMods: true,
    modHint: "Factorio Mod Portal names (comma-separated)",
    rconSaveCommands: ["/server-save", "/quit"],
    quickCommands: [
      { label: "Save World", command: "/server-save" },
      { label: "Online Players", command: "/players online" },
    ],
  },
  {
    id: "satisfactory",
    appid: 526870,
    name: "Satisfactory",
    shortDesc:
      "Dedicated co-op factory builder with Stable and Experimental branches.",
    image: "wolveix/satisfactory-server:latest",
    flavors: [
      { id: "stable", label: "Stable (1.0+)", defaultVersion: "latest" },
      { id: "experimental", label: "Experimental", defaultVersion: "experimental" },
    ],
    versionPresets: ["latest", "experimental"],
    defaultPort: 7777,
    protocol: "both",
    extraPorts: [
      { containerPort: 8888, protocol: "tcp", label: "Reliable Messaging" },
    ],
    queryProtocol: "http",
    containerDataPath: "/config",
    minRamMb: 4096,
    recommendedRamMb: 8192,
    defaultCpu: 4,
    defaultMaxPlayers: 8,
    stopGraceSeconds: 60,
    bootGraceMinutes: 10,
    supportsMods: false,
    modHint: "Vanilla dedicated server settings",
    rconSaveCommands: ["quit"],
    quickCommands: [{ label: "Save & Exit", command: "quit" }],
  },
  {
    id: "v-rising",
    appid: 1604030,
    name: "V Rising",
    shortDesc:
      "Dedicated vampire survival castle server with custom PvE/PvP presets.",
    image: "trueosiris/vrising:latest",
    flavors: [{ id: "latest", label: "Latest", defaultVersion: "latest" }],
    versionPresets: ["latest"],
    defaultPort: 9876,
    protocol: "udp",
    extraPorts: [{ containerPort: 9877, protocol: "udp", label: "Query" }],
    queryProtocol: "a2s",
    queryContainerPort: 9877,
    containerDataPath: "/mnt/vrising/persistentdata",
    minRamMb: 4096,
    recommendedRamMb: 6144,
    defaultCpu: 2,
    defaultMaxPlayers: 10,
    stopGraceSeconds: 60,
    bootGraceMinutes: 10,
    supportsMods: false,
    modHint: "ServerHostSettings.json presets",
    rconSaveCommands: ["save", "quit"],
    quickCommands: [
      { label: "Save", command: "save" },
      { label: "List Users", command: "listusers" },
    ],
  },
  {
    id: "core-keeper",
    appid: 1621690,
    name: "Core Keeper",
    shortDesc:
      "Co-op underground sandbox server with quick Game ID join and low footprint.",
    image: "escaping/core-keeper-dedicated:latest",
    flavors: [{ id: "latest", label: "Latest", defaultVersion: "latest" }],
    versionPresets: ["latest"],
    defaultPort: 27015,
    protocol: "udp",
    extraPorts: [],
    queryProtocol: "core-keeper-logs",
    queryContainerPort: 27015,
    containerDataPath: "/home/steam/core-keeper-data",
    minRamMb: 2048,
    recommendedRamMb: 4096,
    defaultCpu: 2,
    defaultMaxPlayers: 8,
    stopGraceSeconds: 45,
    bootGraceMinutes: 10,
    supportsMods: false,
    modHint: "World seed and difficulty mode",
    rconSaveCommands: ["quit"],
    quickCommands: [{ label: "Quit", command: "quit" }],
  },
  {
    id: "dont-starve-together",
    appid: 322330,
    name: "Don't Starve Together",
    shortDesc:
      "Dedicated Master + Caves cluster for survival nights with Workshop mod support.",
    image: "jamesits/dst-server:latest",
    flavors: [{ id: "latest", label: "Latest", defaultVersion: "latest" }],
    versionPresets: ["latest"],
    defaultPort: 10999,
    protocol: "udp",
    extraPorts: [{ containerPort: 11000, protocol: "udp", label: "Caves" }],
    queryProtocol: "rcon",
    containerDataPath: "/data",
    minRamMb: 1024,
    recommendedRamMb: 2048,
    defaultCpu: 2,
    defaultMaxPlayers: 6,
    stopGraceSeconds: 60,
    bootGraceMinutes: 8,
    supportsMods: true,
    modHint: "Steam Workshop mod IDs (comma-separated)",
    rconSaveCommands: ["c_save()", "c_shutdown()"],
    quickCommands: [
      { label: "Save World", command: "c_save()" },
      { label: "List Players", command: "c_listallplayers()" },
    ],
  },
  {
    id: "enshrouded",
    appid: 1203620,
    name: "Enshrouded",
    shortDesc:
      "Voxel co-op action RPG dedicated server for up to 16 players.",
    image: "sknnr/enshrouded-dedicated-server:latest",
    flavors: [{ id: "latest", label: "Latest", defaultVersion: "latest" }],
    versionPresets: ["latest"],
    defaultPort: 15636,
    protocol: "udp",
    extraPorts: [{ containerPort: 15637, protocol: "udp", label: "Query" }],
    queryProtocol: "a2s",
    queryContainerPort: 15637,
    containerDataPath: "/home/steam/enshrouded/savegame",
    minRamMb: 4096,
    recommendedRamMb: 6144,
    defaultCpu: 4,
    defaultMaxPlayers: 16,
    stopGraceSeconds: 60,
    bootGraceMinutes: 15,
    supportsMods: false,
    modHint: "enshrouded_server.json difficulty & password",
    rconSaveCommands: ["quit"],
    quickCommands: [{ label: "Quit", command: "quit" }],
  },
  {
    id: "7-days-to-die",
    appid: 251570,
    name: "7 Days to Die",
    shortDesc: "Zombie survival crafting dedicated server with random world generation and mod support.",
    image: "vinanrra/7dtd-server:latest",
    flavors: [
      { id: "stable", label: "Stable (1.x)", defaultVersion: "latest" },
      { id: "alpha", label: "Legacy Alpha 21", defaultVersion: "alpha21" },
    ],
    versionPresets: ["latest", "alpha21"],
    defaultPort: 26900,
    protocol: "both",
    extraPorts: [
      { containerPort: 26901, protocol: "udp", label: "LiteNetLib" },
      { containerPort: 26902, protocol: "udp", label: "Steam Query" },
    ],
    queryProtocol: "a2s",
    queryContainerPort: 26902,
    containerDataPath: "/home/sdtdserver/.local/share/7DaysToDie",
    minRamMb: 4096,
    recommendedRamMb: 8192,
    defaultCpu: 4,
    defaultMaxPlayers: 8,
    stopGraceSeconds: 60,
    bootGraceMinutes: 15,
    supportsMods: true,
    modHint: "Mod zip URLs or configure in Mods folder",
    rconSaveCommands: ["saveworld", "shutdown"],
    quickCommands: [
      { label: "Save World", command: "saveworld" },
      { label: "List Players", command: "listplayers" },
    ],
  },
  {
    id: "ark-survival-evolved",
    appid: 346110,
    name: "ARK: Survival Evolved",
    shortDesc: "Dedicated dinosaur survival sandbox server with SteamCMD auto-update and RCON.",
    image: "hermsi/ark-server:latest",
    flavors: [{ id: "latest", label: "Latest", defaultVersion: "latest" }],
    versionPresets: ["latest"],
    defaultPort: 7777,
    protocol: "udp",
    extraPorts: [
      { containerPort: 7778, protocol: "udp", label: "Raw UDP" },
      { containerPort: 27015, protocol: "udp", label: "Steam Query" },
    ],
    queryProtocol: "a2s",
    queryContainerPort: 27015,
    containerDataPath: "/app/shootergame/saved",
    minRamMb: 6144,
    recommendedRamMb: 8192,
    defaultCpu: 4,
    defaultMaxPlayers: 10,
    stopGraceSeconds: 90,
    bootGraceMinutes: 20,
    supportsMods: true,
    modHint: "Steam Workshop Mod IDs (comma-separated)",
    rconSaveCommands: ["saveworld", "doexit"],
    quickCommands: [
      { label: "Save World", command: "saveworld" },
      { label: "List Players", command: "listplayers" },
    ],
  },
  {
    id: "rust",
    appid: 252490,
    name: "Rust",
    shortDesc: "Dedicated survival PvP/PvE server with Oxide/uMod option and WebRCON.",
    image: "didstopia/rust-server:latest",
    flavors: [
      { id: "vanilla", label: "Vanilla", defaultVersion: "latest" },
      { id: "oxide", label: "Oxide / uMod", defaultVersion: "latest" },
    ],
    versionPresets: ["latest"],
    defaultPort: 28015,
    protocol: "udp",
    extraPorts: [{ containerPort: 28016, protocol: "tcp", label: "RCON", internal: true }],
    queryProtocol: "a2s",
    queryContainerPort: 28015,
    containerDataPath: "/steamcmd/rust",
    minRamMb: 6144,
    recommendedRamMb: 10240,
    defaultCpu: 4,
    defaultMaxPlayers: 16,
    stopGraceSeconds: 90,
    bootGraceMinutes: 15,
    supportsMods: true,
    modHint: "Oxide/uMod plugin names",
    rconSaveCommands: ["server.save", "quit"],
    quickCommands: [
      { label: "Save", command: "server.save" },
      { label: "Status", command: "status" },
    ],
  },
  {
    id: "barotrauma",
    appid: 602960,
    name: "Barotrauma",
    shortDesc: "Co-op submarine survival server with Workshop submarine/mod support.",
    image: "ghcr.io/barotrauma/barotrauma-dedicated-server:latest",
    flavors: [{ id: "latest", label: "Latest", defaultVersion: "latest" }],
    versionPresets: ["latest"],
    defaultPort: 27015,
    protocol: "udp",
    extraPorts: [{ containerPort: 27016, protocol: "udp", label: "Query" }],
    queryProtocol: "a2s",
    queryContainerPort: 27016,
    containerDataPath: "/home/steam/barotrauma/LocalMods",
    minRamMb: 2048,
    recommendedRamMb: 4096,
    defaultCpu: 2,
    defaultMaxPlayers: 12,
    stopGraceSeconds: 45,
    bootGraceMinutes: 10,
    supportsMods: true,
    modHint: "Steam Workshop IDs",
    rconSaveCommands: ["quit"],
    quickCommands: [{ label: "Quit", command: "quit" }],
  },
  {
    id: "left-4-dead-2",
    appid: 550,
    name: "Left 4 Dead 2",
    shortDesc: "Classic 4-player co-op zombie shooter server with low RAM footprint.",
    image: "cm2network/l4d2:latest",
    flavors: [{ id: "latest", label: "Latest", defaultVersion: "latest" }],
    versionPresets: ["latest"],
    defaultPort: 27015,
    protocol: "both",
    extraPorts: [],
    queryProtocol: "a2s",
    queryContainerPort: 27015,
    containerDataPath: "/home/steam/l4d2-dedicated",
    minRamMb: 1024,
    recommendedRamMb: 2048,
    defaultCpu: 2,
    defaultMaxPlayers: 8,
    stopGraceSeconds: 30,
    bootGraceMinutes: 10,
    supportsMods: false,
    modHint: "Custom SourceMod plugins in volume",
    rconSaveCommands: ["quit"],
    quickCommands: [{ label: "Status", command: "status" }],
  },
  {
    id: "cs2",
    appid: 730,
    name: "Counter-Strike 2",
    shortDesc: "Private 5v5/custom workshop map CS2 dedicated server (needs GSLT token in Custom Env).",
    image: "joedwards32/cs2:latest",
    flavors: [{ id: "latest", label: "Latest", defaultVersion: "latest" }],
    versionPresets: ["latest"],
    defaultPort: 27015,
    protocol: "both",
    extraPorts: [],
    queryProtocol: "a2s",
    queryContainerPort: 27015,
    containerDataPath: "/home/steam/cs2-dedicated",
    minRamMb: 4096,
    recommendedRamMb: 6144,
    defaultCpu: 4,
    defaultMaxPlayers: 12,
    stopGraceSeconds: 30,
    bootGraceMinutes: 15,
    supportsMods: false,
    modHint: "Set SRCDS_TOKEN in Custom Env",
    rconSaveCommands: ["quit"],
    quickCommands: [{ label: "Status", command: "status" }],
  },
  {
    id: "sons-of-the-forest",
    appid: 1326470,
    name: "Sons of the Forest",
    shortDesc: "Dedicated co-op island survival server (runs via Wine in Docker).",
    image: "jammsen/sons-of-the-forest-dedicated-server:latest",
    flavors: [{ id: "latest", label: "Latest", defaultVersion: "latest" }],
    versionPresets: ["latest"],
    defaultPort: 8766,
    protocol: "udp",
    extraPorts: [
      { containerPort: 27016, protocol: "udp", label: "Query" },
      { containerPort: 9700, protocol: "udp", label: "Blob Sync" },
    ],
    queryProtocol: "a2s",
    queryContainerPort: 27016,
    containerDataPath: "/sonsoftheforest/userdata",
    minRamMb: 4096,
    recommendedRamMb: 8192,
    defaultCpu: 4,
    defaultMaxPlayers: 8,
    stopGraceSeconds: 60,
    bootGraceMinutes: 15,
    supportsMods: false,
    modHint: "Configure dedicatedserver.cfg in volume",
    rconSaveCommands: ["quit"],
    quickCommands: [{ label: "Quit", command: "quit" }],
  },
];

const CATALOG_BY_ID = new Map(SERVER_CATALOG.map((c) => [c.id, c]));
const CATALOG_BY_APPID = new Map(
  SERVER_CATALOG.filter((c) => c.appid !== null).map((c) => [c.appid as number, c])
);

export const SAFE_ENV_KEY_RE = /^[A-Z][A-Z0-9_]{0,63}$/;

export function getCatalogById(id: string): ServerCatalogEntry | undefined {
  return CATALOG_BY_ID.get(id);
}

export function getCatalogByAppId(appid: number): ServerCatalogEntry | undefined {
  return CATALOG_BY_APPID.get(appid);
}

export function allocateFreePort(
  defaultPort: number,
  usedPorts: Iterable<number>
): number {
  const taken = new Set(usedPorts);
  let candidate = defaultPort;
  while (taken.has(candidate) && candidate < 65000) {
    candidate += 1;
  }
  return candidate;
}

export interface ExistingServerPorts {
  hostPort: number;
  companionPort?: number | null;
  extraPorts?: AllocatedPortMapping[];
}

export function collectReservedPorts(servers: ExistingServerPorts[]): Set<number> {
  const used = new Set<number>();
  for (const s of servers) {
    used.add(s.hostPort);
    if (s.companionPort) used.add(s.companionPort);
    for (const ep of s.extraPorts ?? []) {
      used.add(ep.hostPort);
    }
  }
  return used;
}

function buildExtraPortsForBase(
  catalog: ServerCatalogEntry,
  baseHostPort: number
): AllocatedPortMapping[] {
  const publicExtras = catalog.extraPorts.filter((p) => !p.internal);
  const offset = baseHostPort - catalog.defaultPort;
  return publicExtras.map((ep) => ({
    hostPort: ep.containerPort + offset,
    containerPort: ep.containerPort,
    protocol: ep.protocol,
    label: ep.label,
  }));
}

export interface AllocatedServerPortsResult {
  hostPort: number;
  extraPorts: AllocatedPortMapping[];
  companionPort: number | null;
  conflict?: string;
}

export function allocateServerPorts(
  catalog: ServerCatalogEntry,
  existingServers: ExistingServerPorts[],
  requestedHostPort?: number
): AllocatedServerPortsResult {
  const used = collectReservedPorts(existingServers);

  const checkBlock = (candidateBase: number): number[] => {
    const extras = buildExtraPortsForBase(catalog, candidateBase);
    return [candidateBase, ...extras.map((e) => e.hostPort)];
  };

  let hostPort = requestedHostPort ?? catalog.defaultPort;

  if (requestedHostPort !== undefined) {
    const block = checkBlock(requestedHostPort);
    const colliding = block.find((p) => used.has(p));
    if (colliding !== undefined) {
      return {
        hostPort: requestedHostPort,
        extraPorts: buildExtraPortsForBase(catalog, requestedHostPort),
        companionPort: catalog.companionPort ?? null,
        conflict: `Port ${colliding} is already reserved by another server.`,
      };
    }
  } else {
    while (hostPort < 65000) {
      const block = checkBlock(hostPort);
      if (block.every((p) => p >= 1024 && p <= 65535 && !used.has(p))) {
        break;
      }
      hostPort += 1;
    }
  }

  const extraPorts = buildExtraPortsForBase(catalog, hostPort);
  for (const p of [hostPort, ...extraPorts.map((e) => e.hostPort)]) {
    used.add(p);
  }

  const companionPort = catalog.companionPort
    ? allocateFreePort(catalog.companionPort, used)
    : null;

  return { hostPort, extraPorts, companionPort };
}

export function yamlQuote(value: string): string {
  const cleaned = value.replace(/[\r\n\0]/g, " ").trim();
  return JSON.stringify(cleaned);
}

export interface ServerConfigData {
  seed?: string;
  password?: string;
  motd?: string;
  difficulty?: string; // peaceful | easy | normal | hard
  gamemode?: string; // survival | creative | adventure
  pvp?: string; // "true" | "false"
  whitelist?: string; // comma-separated player names/IDs
  autoUpdate?: string; // "true" | "false"
  autoBackup?: string; // "true" | "false"
  backupKeep?: string; // numeric string e.g. "7"
  puid?: string;
  pgid?: string;
  joinPackUrl?: string; // Steam Workshop Collection / Modrinth .mrpack / Google Drive link
  customEnv?: string; // JSON-encoded Record<string, string>
  [key: string]: string | undefined;
}

export interface CustomTemplateRow {
  id: string;
  appid: number | null;
  name: string;
  shortDesc: string;
  image: string;
  defaultPort: number;
  protocol: string;
  recommendedRamMb: number;
  defaultCpu: number;
  defaultMaxPlayers: number;
  versionPresetsJson: string;
  supportsMods: number;
  modHint: string;
}

export function customTemplateToCatalogEntry(
  row: CustomTemplateRow
): ServerCatalogEntry {
  let versionPresets = ["latest"];
  try {
    const parsed = JSON.parse(row.versionPresetsJson) as unknown;
    if (Array.isArray(parsed) && parsed.length > 0) {
      versionPresets = parsed.filter((v): v is string => typeof v === "string" && v.trim().length > 0);
    }
  } catch {
    // Keep default ["latest"]
  }
  const protocol =
    row.protocol === "tcp" || row.protocol === "both" ? row.protocol : "udp";

  return {
    id: row.id,
    appid: row.appid,
    name: row.name,
    shortDesc: row.shortDesc || `Custom Docker template (${row.image})`,
    image: row.image,
    flavors: [{ id: "default", label: "Default", defaultVersion: versionPresets[0] || "latest" }],
    versionPresets,
    defaultPort: row.defaultPort,
    protocol,
    extraPorts: [],
    queryProtocol: "a2s",
    queryContainerPort: row.defaultPort,
    containerDataPath: "/data",
    minRamMb: Math.max(512, Math.floor(row.recommendedRamMb / 2)),
    recommendedRamMb: row.recommendedRamMb,
    defaultCpu: row.defaultCpu,
    defaultMaxPlayers: row.defaultMaxPlayers,
    stopGraceSeconds: 60,
    bootGraceMinutes: 10,
    supportsMods: Boolean(row.supportsMods),
    modHint: row.modHint || "Configure mods in Custom Env",
    rconSaveCommands: ["save", "quit"],
    quickCommands: [{ label: "Save", command: "save" }],
    isCustom: true,
  };
}

export function parseCustomEnv(raw: string | undefined): Record<string, string> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const safe: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (SAFE_ENV_KEY_RE.test(k) && typeof v === "string") {
        safe[k] = v;
      }
    }
    return safe;
  } catch {
    return {};
  }
}

export function resolveQueryPort(
  catalog: ServerCatalogEntry,
  hostPort: number
): number {
  const baseQuery = catalog.queryContainerPort ?? catalog.defaultPort;
  return baseQuery + (hostPort - catalog.defaultPort);
}

export interface ProvisionedServerSummary {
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
  protocol: string;
  idleTimeoutMinutes: number;
  maxPlayers: number;
  mods: string[];
  config: ServerConfigData;
  companionPort?: number | null;
  extraPorts?: AllocatedPortMapping[];
  companionUrl?: string;
  hostDataPath?: string;
}

function buildServiceYamlLines(
  server: ProvisionedServerSummary,
  catalog: ServerCatalogEntry
): string[] {
  const portMappings: string[] = [];
  if (server.protocol === "both") {
    portMappings.push(`      - "${server.hostPort}:${catalog.defaultPort}/tcp"`);
    portMappings.push(`      - "${server.hostPort}:${catalog.defaultPort}/udp"`);
  } else {
    portMappings.push(
      `      - "${server.hostPort}:${catalog.defaultPort}/${server.protocol}"`
    );
  }

  const extras =
    server.extraPorts && server.extraPorts.length > 0
      ? server.extraPorts
      : buildExtraPortsForBase(catalog, server.hostPort);

  for (const ep of extras) {
    if (ep.protocol === "both") {
      portMappings.push(`      - "${ep.hostPort}:${ep.containerPort}/tcp"`);
      portMappings.push(`      - "${ep.hostPort}:${ep.containerPort}/udp"`);
    } else {
      portMappings.push(
        `      - "${ep.hostPort}:${ep.containerPort}/${ep.protocol}"`
      );
    }
  }

  const companionPort =
    server.companionPort !== undefined ? server.companionPort : catalog.companionPort;
  if (companionPort && catalog.companionPort) {
    portMappings.push(`      - "${companionPort}:${catalog.companionPort}/tcp"`);
  }

  const envMap: Record<string, string> = {};
  const cfg = server.config ?? {};

  if (cfg.puid) envMap.PUID = cfg.puid;
  if (cfg.pgid) envMap.PGID = cfg.pgid;

  if (catalog.id === "minecraft") {
    envMap.EULA = "TRUE";
    envMap.TYPE = server.flavor;
    envMap.VERSION = server.version;
    envMap.MEMORY = `${Math.max(1, Math.floor(server.ramLimitMb / 1024))}G`;
    envMap.MAX_PLAYERS = String(server.maxPlayers);
    envMap.ENABLE_RCON = "true";
    if (cfg.motd) envMap.MOTD = cfg.motd;
    if (cfg.difficulty) envMap.DIFFICULTY = cfg.difficulty;
    if (cfg.gamemode) envMap.MODE = cfg.gamemode;
    if (cfg.pvp) envMap.PVP = cfg.pvp;
    if (cfg.whitelist) {
      envMap.ENABLE_WHITELIST = "true";
      envMap.WHITELIST = cfg.whitelist;
    }
    if (server.mods.length > 0) {
      envMap.MODRINTH_PROJECTS = server.mods.join(",");
    }
    if (cfg.seed) envMap.SEED = cfg.seed;
    if (cfg.password) envMap.RCON_PASSWORD = cfg.password;
  } else if (catalog.id === "valheim") {
    envMap.SERVER_NAME = server.name;
    envMap.WORLD_NAME = cfg.seed || server.id;
    envMap.SERVER_PUBLIC = cfg.whitelist ? "false" : "true";
    if (cfg.password) envMap.SERVER_PASS = cfg.password;
    if (cfg.autoUpdate === "false") envMap.UPDATE_IF_IDLE = "false";
    if (server.flavor === "bepinex") envMap.BEPINEX = "true";
    if (server.mods.length > 0) envMap.MODS = server.mods.join(",");
  } else if (catalog.id === "palworld") {
    envMap.SERVER_NAME = server.name;
    envMap.MAX_PLAYERS = String(server.maxPlayers);
    envMap.RCON_ENABLED = "true";
    if (cfg.motd) envMap.SERVER_DESCRIPTION = cfg.motd;
    if (cfg.password) envMap.SERVER_PASSWORD = cfg.password;
    if (cfg.pvp) envMap.ENABLE_PLAYER_TO_PLAYER_DAMAGE = cfg.pvp;
    if (cfg.autoBackup === "true") envMap.BACKUP_ENABLED = "true";
  } else {
    envMap.SERVER_NAME = server.name;
    envMap.MAX_PLAYERS = String(server.maxPlayers);
    envMap.VERSION = server.version;
    if (cfg.motd) envMap.MOTD = cfg.motd;
    if (cfg.seed) envMap.WORLD_SEED = cfg.seed;
    if (cfg.password) envMap.SERVER_PASSWORD = cfg.password;
    if (cfg.pvp) envMap.PVP = cfg.pvp;
    if (cfg.difficulty) envMap.DIFFICULTY = cfg.difficulty;
    if (cfg.autoUpdate === "false") envMap.AUTO_UPDATE = "false";
    if (server.mods.length > 0) envMap.MODS = server.mods.join(",");
  }

  // Merge user-defined custom env overrides safely (validated uppercase keys only)
  const customEnv = parseCustomEnv(cfg.customEnv);
  for (const [k, v] of Object.entries(customEnv)) {
    envMap[k] = v;
  }

  const envLines = Object.entries(envMap).map(
    ([k, v]) => `      ${k}: ${yamlQuote(v)}`
  );

  return [
    `  ${server.containerName}:`,
    `    image: ${server.image}`,
    `    container_name: ${server.containerName}`,
    `    restart: unless-stopped`,
    `    stop_grace_period: ${catalog.stopGraceSeconds}s`,
    `    mem_limit: ${server.ramLimitMb}m`,
    `    cpus: "${server.cpuLimit}"`,
    `    ports:`,
    ...portMappings,
    `    environment:`,
    ...envLines,
    `    volumes:`,
    `      - ${server.hostDataPath || `./srv-data/${server.id}`}:${catalog.containerDataPath || "/data"}`,
  ];
}

export function generateDockerComposeSnippet(
  server: ProvisionedServerSummary,
  catalog: ServerCatalogEntry
): string {
  return [
    `# Generated by ${APP_CONFIG.APP_NAME} v${APP_CONFIG.APP_VERSION} (${catalog.name})`,
    `services:`,
    ...buildServiceYamlLines(server, catalog),
  ].join("\n");
}

export function generateFullStackCompose(
  servers: Array<{ server: ProvisionedServerSummary; catalog: ServerCatalogEntry }>
): string {
  if (servers.length === 0) {
    return `# Generated by ${APP_CONFIG.APP_NAME} v${APP_CONFIG.APP_VERSION}\nservices: {}\n`;
  }
  const lines = [
    `# Generated by ${APP_CONFIG.APP_NAME} v${APP_CONFIG.APP_VERSION} (Full Dedicated Server Stack)`,
    `services:`,
  ];
  for (const { server, catalog } of servers) {
    lines.push(...buildServiceYamlLines(server, catalog));
  }
  return lines.join("\n");
}

export const SAFE_BACKUP_FILENAME_RE =
  /^[a-z0-9][a-z0-9-]*-\d{4}-\d{2}-\d{2}T[\d-]+Z\.tar\.gz$/;

const STEAM_CONNECT_SUPPORTED_IDS = new Set([
  "left-4-dead-2",
  "cs2",
  "valheim",
  "ark-survival-evolved",
  "rust",
  "barotrauma",
  "7-days-to-die",
]);

/**
 * Returns a steam://connect/<host>:<port> quick-join link for games that support
 * Valve/Steam server direct connect URIs, or null otherwise.
 */
export function buildSteamConnectUrl(
  catalog: ServerCatalogEntry | undefined,
  host: string,
  hostPort: number
): string | null {
  if (!catalog || !STEAM_CONNECT_SUPPORTED_IDS.has(catalog.id)) return null;
  const cleanHost = (host || "").trim();
  if (!cleanHost) return null;
  const addr = cleanHost.includes(":")
    ? cleanHost
    : `${cleanHost}:${resolveQueryPort(catalog, hostPort)}`;
  return `steam://connect/${addr}`;
}
