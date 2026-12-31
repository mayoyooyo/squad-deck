"use client";

import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Globe,
  Check,
  CheckCircle2,
  ChevronDown,
  Cpu,
  HardDrive,
  Info,
  Loader2,
  Package,
  Play,
  Rocket,
  Save,
  Search,
  Sliders,
  X,
  XCircle,
} from "lucide-react";
import { CustomSelect } from "@/components/ui/CustomSelect";
import { SpringModal } from "@/components/motion/MotionPrimitives";
import {
  computeMinecraftJvmHeapMb,
  MINECRAFT_CONFIG_KEYS,
  MINECRAFT_TUNING_PRESETS,
  recommendMinecraftResources,
  type MinecraftTuningPresetId,
  type ServerConfigData,
} from "@/lib/servers/catalog";
import { cn, isPublicAddress } from "@/lib/utils";
import { MinecraftModsTab } from "./MinecraftModsTab";
import { MinecraftTuningPanel } from "./MinecraftTuningPanel";
import type { CatalogEntry, HostBudget, HostedServerItem } from "./types";

type WizardStep = "basics" | "tuning" | "mods" | "deploy";
type ModSideFilter = "all" | "server" | "both" | "hide-client" | "compatible";

interface ModioModHit {
  id: number;
  slug: string;
  name: string;
  summary: string;
  image: string | null;
  version: string;
  downloads: number;
  ratingPct: number | null;
  tags: string[];
  hasDependencies: boolean;
  needsCoreLib: boolean;
  maybeClientOnly: boolean;
  url: string;
  side: "server-ready" | "both" | "client-only" | "unknown";
  sideLabel: string;
  sideReason: string;
  versionMatch: "compatible" | "outdated" | "unknown";
  detectedGameVersion: string | null;
  versionReason: string;
  requiresCoreLib: boolean;
  updatedAt: string | null;
}

export type ServerFormValues = {
  catalogId: string;
  name: string;
  flavor: string;
  version: string;
  ramLimitMb: number;
  cpuLimit: number;
  hostPort?: number;
  idleTimeoutMinutes: number;
  maxPlayers: number;
  autoStart: boolean;
  motd: string;
  difficulty: string;
  gamemode: string;
  pvp: boolean;
  seed: string;
  password: string;
  clearPassword: boolean;
  whitelist: string;
  autoUpdate: boolean;
  autoBackup: boolean;
  backupKeep: number;
  puid: number;
  pgid: number;
  joinPackUrl: string;
  mods: string[];
  customEnv: Record<string, string>;
  publicAddr: string;
} & Partial<Pick<ServerConfigData, (typeof MINECRAFT_CONFIG_KEYS)[number]>>;

export interface SubmitResult {
  ok: boolean;
  error?: string;
  warning?: string;
  hostPort?: number;
  serverId?: string;
}

type ChecklistStatus = "pending" | "active" | "done" | "skipped" | "error";

interface ProvisionStep {
  id: "validate" | "create" | "start" | "ready";
  status: ChecklistStatus;
  detail?: string;
}

const MODIO_URL_KEY = "squad-deck-modio-url";
const MODIO_KEY_STORAGE = "squad-deck-modio-api-key";
const DEFAULT_CK_GAME_VERSION = "1.3.1.3";

const WORLD_MODE_OPTIONS = [
  { value: "0", label: "0 — Normal" },
  { value: "1", label: "1 — Hard" },
  { value: "2", label: "2 — Creative" },
  { value: "4", label: "4 — Casual" },
];

const SEASON_OPTIONS = [
  { value: "", label: "Auto (Real date)" },
  { value: "0", label: "0 — None" },
  { value: "1", label: "1 — Easter" },
  { value: "2", label: "2 — Halloween" },
  { value: "3", label: "3 — Christmas" },
  { value: "4", label: "4 — Valentine" },
  { value: "5", label: "5 — Anniversary" },
  { value: "6", label: "6 — Cherry Blossom" },
  { value: "7", label: "7 — Lunar New Year" },
];

const WORLD_INDEX_OPTIONS = [
  { value: "0", label: "0 — Primary" },
  { value: "1", label: "1 — Slot 1" },
  { value: "2", label: "2 — Slot 2" },
];

const DIFFICULTY_OPTIONS = [
  { value: "peaceful", label: "Peaceful" },
  { value: "easy", label: "Easy" },
  { value: "normal", label: "Normal" },
  { value: "hard", label: "Hard" },
];

const GAMEMODE_OPTIONS = [
  { value: "survival", label: "Survival" },
  { value: "creative", label: "Creative" },
  { value: "adventure", label: "Adventure" },
];

const MODIO_SORT_OPTIONS = [
  { value: "downloads", label: "Most Downloaded" },
  { value: "rating", label: "Highest Rated" },
  { value: "updated", label: "Recently Updated" },
  { value: "newest", label: "Newest" },
];

const MOD_FILTER_PILLS: Array<{ id: ModSideFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "server", label: "Server-Ready" },
  { id: "both", label: "Server + Client" },
  { id: "hide-client", label: "Hide Client-Only" },
  { id: "compatible", label: "Version Match" },
];

function parseCustomEnvLines(text: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const rawLine of text.split("\n")) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIdx = line.indexOf("=");
    if (eqIdx <= 0) continue;
    const key = line.slice(0, eqIdx).trim().toUpperCase();
    const val = line.slice(eqIdx + 1).trim();
    if (/^[A-Z][A-Z0-9_]{0,63}$/.test(key)) result[key] = val;
  }
  return result;
}

function formatCustomEnvLines(rawJson: string | undefined): string {
  if (!rawJson) return "";
  try {
    return Object.entries(JSON.parse(rawJson) as Record<string, string>)
      .map(([k, v]) => `${k}=${v}`)
      .join("\n");
  } catch {
    return "";
  }
}

function formatGb(mb: number, decimals = 1): string {
  return (mb / 1024).toFixed(decimals);
}

function normalizeModioHit(raw: Record<string, unknown>): ModioModHit {
  const maybeClientOnly = Boolean(raw.maybeClientOnly);
  const rawSide = String(raw.side || "");
  const side: ModioModHit["side"] =
    rawSide === "server-ready" ||
    rawSide === "both" ||
    rawSide === "client-only" ||
    rawSide === "unknown"
      ? rawSide
      : maybeClientOnly
        ? "client-only"
        : "unknown";
  const sideLabel =
    typeof raw.sideLabel === "string" && raw.sideLabel
      ? raw.sideLabel
      : side === "server-ready"
        ? "Server-Ready"
        : side === "both"
          ? "Server + Client"
          : side === "client-only"
            ? "Client-Only"
            : "Check Mod Page";
  const rawMatch = String(raw.versionMatch || "");
  const versionMatch: ModioModHit["versionMatch"] =
    rawMatch === "compatible" || rawMatch === "outdated" || rawMatch === "unknown"
      ? rawMatch
      : "unknown";

  return {
    id: Number(raw.id || 0),
    slug: String(raw.slug || ""),
    name: String(raw.name || raw.slug || ""),
    summary: String(raw.summary || ""),
    image: (raw.image ?? raw.logoUrl ?? null) as string | null,
    version: String(raw.version ?? raw.fileVersion ?? ""),
    downloads: Number(raw.downloads || 0),
    ratingPct: typeof raw.ratingPct === "number" ? raw.ratingPct : null,
    tags: Array.isArray(raw.tags) ? raw.tags.map(String) : [],
    hasDependencies: Boolean(raw.hasDependencies),
    needsCoreLib: Boolean(raw.needsCoreLib ?? raw.requiresCoreLib),
    maybeClientOnly: maybeClientOnly || side === "client-only",
    url: String(raw.url ?? raw.profileUrl ?? "#"),
    side,
    sideLabel,
    sideReason: String(raw.sideReason || ""),
    versionMatch,
    detectedGameVersion: raw.detectedGameVersion ? String(raw.detectedGameVersion) : null,
    versionReason: String(raw.versionReason || ""),
    requiresCoreLib: Boolean(raw.requiresCoreLib ?? raw.needsCoreLib),
    updatedAt: raw.updatedAt
      ? String(raw.updatedAt)
      : typeof raw.date_updated === "number"
        ? new Date(raw.date_updated * 1000).toISOString()
        : null,
  };
}

function formatShortDate(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
}

interface ServerFormModalProps {
  catalog: CatalogEntry[];
  editingServer: HostedServerItem | null;
  initialCatalogId: string;
  hostBudget: HostBudget;
  maxCpuCores?: number;
  defaultPublicAddr?: string;
  submitting: boolean;
  error: string | null;
  onClose: () => void;
  onOpenPlayit?: () => void;
  onSubmit: (values: ServerFormValues) => Promise<SubmitResult>;
}

const INPUT_CLS =
  "h-10 w-full min-w-0 rounded-lg border border-[#e2e5ea] bg-white px-3.5 text-xs leading-none text-[#0f1115] placeholder:text-[#6b7280] focus:border-[#3b82f6] focus:outline-none dark:border-[#252a34] dark:bg-[#0a0b0e] dark:text-[#f0f2f5] dark:placeholder:text-[#6b7280]";
const LABEL_CLS = "mb-1.5 block text-[11px] font-medium text-[#4b5563] dark:text-[#9aa3b2]";

export function ServerFormModal({
  catalog,
  editingServer,
  initialCatalogId,
  hostBudget,
  maxCpuCores = 4,
  defaultPublicAddr = "",
  submitting,
  error,
  onOpenPlayit,
  onClose,
  onSubmit,
}: ServerFormModalProps) {
  const isEdit = Boolean(editingServer);

  const currentCatalog =
    catalog.find((c) => c.id === (editingServer?.catalogId ?? initialCatalogId)) ??
    catalog.find((c) => c.id === "core-keeper") ??
    catalog[0];
  const selectedCatalogId = currentCatalog.id;
  const isCoreKeeper = currentCatalog.id === "core-keeper";
  const isMinecraft = currentCatalog.id === "minecraft";

  const [step, setStep] = useState<WizardStep>("basics");
  const [direction, setDirection] = useState<1 | -1>(1);
  const [maxVisitedIdx, setMaxVisitedIdx] = useState<number>(isEdit ? 99 : 0);

  const [showTips, setShowTips] = useState(false);
  const [showAdvancedResources, setShowAdvancedResources] = useState(false);
  const [showAdvancedEnv, setShowAdvancedEnv] = useState(false);

  const [name, setName] = useState(
    editingServer?.name ?? `${currentCatalog.name.split(" (")[0]} Squad`
  );
  const [flavor, setFlavor] = useState(
    editingServer?.flavor ?? currentCatalog.flavors[0]?.id ?? "default"
  );
  const [version, setVersion] = useState(
    editingServer?.version ?? currentCatalog.flavors[0]?.defaultVersion ?? "latest"
  );
  const [ramLimitMb, setRamLimitMb] = useState(
    editingServer?.ramLimitMb ?? currentCatalog.recommendedRamMb
  );
  const [cpuLimit, setCpuLimit] = useState(
    editingServer?.cpuLimit ?? currentCatalog.defaultCpu
  );
  const [hostPort, setHostPort] = useState(
    String(editingServer?.hostPort ?? currentCatalog.suggestedPort ?? currentCatalog.defaultPort)
  );
  const [idleTimeout, setIdleTimeout] = useState(
    String(editingServer?.idleTimeoutMinutes ?? 15)
  );
  const [maxPlayers, setMaxPlayers] = useState(
    String(editingServer?.maxPlayers ?? currentCatalog.defaultMaxPlayers)
  );

  const cfg = editingServer?.config ?? {};
  const [autoStart, setAutoStart] = useState(isEdit ? cfg.autoStart === "true" : true);
  const [motd, setMotd] = useState(cfg.motd ?? "");
  const [difficulty, setDifficulty] = useState(cfg.difficulty || "normal");
  const [gamemode, setGamemode] = useState(cfg.gamemode || "survival");
  const [pvp, setPvp] = useState(cfg.pvp !== "false");
  const [seed, setSeed] = useState(cfg.seed ?? "");
  const [password, setPassword] = useState("");
  const [clearPassword, setClearPassword] = useState(false);
  const [whitelist, setWhitelist] = useState(cfg.whitelist ?? "");
  const [autoUpdate, setAutoUpdate] = useState(cfg.autoUpdate === "true");
  const [autoBackup, setAutoBackup] = useState(cfg.autoBackup !== "false");
  const [backupKeep, setBackupKeep] = useState(String(cfg.backupKeep ?? "5"));
  const [puid, setPuid] = useState(String(cfg.puid ?? "1000"));
  const [pgid, setPgid] = useState(String(cfg.pgid ?? "1000"));
  const [joinPackUrl, setJoinPackUrl] = useState(cfg.joinPackUrl ?? "");
  const [modsText, setModsText] = useState((editingServer?.mods ?? []).join(", "));
  const [customEnvText, setCustomEnvText] = useState(() =>
    formatCustomEnvLines(cfg.customEnv || cfg.customEnvJson)
  );
  const [publicAddr, setPublicAddr] = useState(() => {
    const initial = editingServer?.publicAddr ?? defaultPublicAddr;
    return isPublicAddress(initial || "") ? (initial || "").trim() : "";
  });
  const [mcConfig, setMcConfig] = useState<Partial<ServerConfigData>>(() => {
    const initial: Partial<ServerConfigData> = isEdit
      ? {}
      : { ...MINECRAFT_TUNING_PRESETS.balanced.config };
    for (const key of MINECRAFT_CONFIG_KEYS) {
      const val = cfg[key];
      if (typeof val === "string" && val.length > 0) {
        initial[key] = val;
      }
    }
    return initial;
  });

  const handleMcConfigChange = (
    patch: Partial<ServerConfigData>,
    markCustom = true
  ) => {
    setMcConfig((prev) => ({
      ...prev,
      ...patch,
      ...(markCustom && patch.mcPreset === undefined ? { mcPreset: "custom" } : {}),
    }));
  };

  const handleApplyMcPreset = (
    presetId: Exclude<MinecraftTuningPresetId, "custom">
  ) => {
    setMcConfig((prev) => ({
      ...prev,
      ...MINECRAFT_TUNING_PRESETS[presetId].config,
      mcPreset: presetId,
    }));
  };

  const hasMinecraftModsTab =
    isMinecraft && flavor.trim().toUpperCase() !== "VANILLA";
  const isMcPaper = flavor.trim().toUpperCase() === "PAPER";

  const handleRemoveModSlug = (slug: string) => {
    const target = slug.trim().toLowerCase();
    setModsText((prev) =>
      prev
        .split(/[,\n]/)
        .map((s) => s.trim())
        .filter((s) => s && s.toLowerCase() !== target)
        .join(", ")
    );
  };

  useEffect(() => {
    if (!hasMinecraftModsTab && step === "mods") {
      setStep("tuning");
    }
  }, [hasMinecraftModsTab, step]);

  const handleAddMcPerfMods = (slugs: string[]) => {
    setModsText((prev) => {
      const list = prev
        .split(/[,\n]/)
        .map((s) => s.trim())
        .filter(Boolean);
      const seen = new Set(list.map((s) => s.toLowerCase()));
      for (const slug of slugs) {
        if (!seen.has(slug.toLowerCase())) {
          list.push(slug);
          seen.add(slug.toLowerCase());
        }
      }
      return list.join(", ");
    });
  };

  const parsedModsList = useMemo(
    () =>
      modsText
        .split(/[,\n]/)
        .map((s) => s.trim())
        .filter(Boolean),
    [modsText]
  );

  const mcHeapPreview = useMemo(() => {
    if (!isMinecraft) return null;
    const pct = Number(mcConfig.mcHeapPct) || 75;
    return computeMinecraftJvmHeapMb(ramLimitMb, pct);
  }, [isMinecraft, ramLimitMb, mcConfig.mcHeapPct]);

  const mcSizing = useMemo(() => {
    if (!isMinecraft) return null;
    return recommendMinecraftResources({
      flavor,
      mods: parsedModsList,
      maxPlayers: Math.min(64, Math.max(2, Number(maxPlayers) || 10)),
      viewDistance: Number(mcConfig.mcViewDistance) || undefined,
      simulationDistance: Number(mcConfig.mcSimulationDistance) || undefined,
      heapPct: Number(mcConfig.mcHeapPct) || undefined,
    });
  }, [
    isMinecraft,
    flavor,
    parsedModsList,
    maxPlayers,
    mcConfig.mcViewDistance,
    mcConfig.mcSimulationDistance,
    mcConfig.mcHeapPct,
  ]);

  // Live Docker Hub tags
  const [liveTags, setLiveTags] = useState<string[]>([]);
  const [liveTagSource, setLiveTagSource] = useState<string>("presets");
  const [loadingTags, setLoadingTags] = useState(false);

  // mod.io rich compatibility picker state
  const [modioQuery, setModioQuery] = useState("");
  const [modioSort, setModioSort] = useState<"downloads" | "rating" | "updated" | "newest">(
    "downloads"
  );
  const [modFilter, setModFilter] = useState<ModSideFilter>("all");
  const [modioPage, setModioPage] = useState(1);
  const [modioTotalPages, setModioTotalPages] = useState(1);
  const [modioTotal, setModioTotal] = useState(0);
  const [modioMods, setModioMods] = useState<ModioModHit[]>([]);
  const [modMetaBySlug, setModMetaBySlug] = useState<Record<string, ModioModHit>>({});
  const [modioBusy, setModioBusy] = useState(false);
  const [modioError, setModioError] = useState<string | null>(null);

  // Live Provisioning Checklist state (CREATE mode)
  const [deploying, setDeploying] = useState(false);
  const [deployResult, setDeployResult] = useState<SubmitResult | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [checklist, setChecklist] = useState<ProvisionStep[]>([
    { id: "validate", status: "pending" },
    { id: "create", status: "pending" },
    { id: "start", status: "pending" },
    { id: "ready", status: "pending" },
  ]);

  const getEnvKey = (key: string): string => parseCustomEnvLines(customEnvText)[key] || "";

  const setEnvKey = (key: string, value: string) => {
    if (key === "MODIO_API_URL" && value.trim()) {
      try {
        localStorage.setItem(MODIO_URL_KEY, value.trim());
      } catch {
        // ignore storage errors
      }
    }
    if (key === "MODIO_API_KEY") {
      try {
        if (value.trim()) localStorage.setItem(MODIO_KEY_STORAGE, value.trim());
        else localStorage.removeItem(MODIO_KEY_STORAGE);
      } catch {
        // ignore storage errors
      }
    }
    setCustomEnvText((prev) => {
      const obj = parseCustomEnvLines(prev);
      if (value.trim() === "") delete obj[key];
      else obj[key] = value.trim();
      return Object.entries(obj)
        .map(([k, v]) => `${k}=${v}`)
        .join("\n");
    });
  };

  // Restore saved mod.io API URL & Key from localStorage
  useEffect(() => {
    if (!isCoreKeeper) return;
    try {
      const savedUrl = localStorage.getItem(MODIO_URL_KEY);
      const savedKey = localStorage.getItem(MODIO_KEY_STORAGE);
      if (savedUrl || savedKey) {
        setCustomEnvText((prev) => {
          const obj = parseCustomEnvLines(prev);
          let changed = false;
          if (savedUrl && !obj.MODIO_API_URL) {
            obj.MODIO_API_URL = savedUrl;
            changed = true;
          }
          if (savedKey && !obj.MODIO_API_KEY) {
            obj.MODIO_API_KEY = savedKey;
            changed = true;
          }
          return changed
            ? Object.entries(obj)
                .map(([k, v]) => `${k}=${v}`)
                .join("\n")
            : prev;
        });
      }
    } catch {
      // ignore storage errors
    }
  }, [isCoreKeeper]);

  // Fetch live Docker Hub tags
  useEffect(() => {
    let active = true;
    setLoadingTags(true);
    fetch(`/api/servers/catalog/info?id=${encodeURIComponent(selectedCatalogId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!active || !d) return;
        if (Array.isArray(d.tags) && d.tags.length > 0) setLiveTags(d.tags);
        else setLiveTags(currentCatalog.versionPresets || ["latest"]);
        if (d.source) setLiveTagSource(d.source);
      })
      .catch(() => {
        if (active) setLiveTags(currentCatalog.versionPresets || ["latest"]);
      })
      .finally(() => {
        if (active) setLoadingTags(false);
      });
    return () => {
      active = false;
    };
  }, [selectedCatalogId, currentCatalog.versionPresets]);

  const effectiveGameVersion = DEFAULT_CK_GAME_VERSION;

  const handleFetchModio = async (targetPage = 1, targetSort = modioSort) => {
    setModioBusy(true);
    setModioError(null);
    try {
      const r = await fetch("/api/servers/mods/modio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          apiKey: getEnvKey("MODIO_API_KEY"),
          apiUrl: getEnvKey("MODIO_API_URL") || undefined,
          query: modioQuery.trim() || undefined,
          page: targetPage,
          sort: targetSort,
          gameVersion: effectiveGameVersion,
        }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "Failed to fetch mod.io");
      const normalized = Array.isArray(d.mods)
        ? d.mods.map((m: Record<string, unknown>) => normalizeModioHit(m))
        : [];
      setModioMods(normalized);
      setModMetaBySlug((prev) => {
        const next = { ...prev };
        for (const m of normalized) {
          if (m.slug) next[m.slug] = m;
        }
        return next;
      });
      setModioTotal(Number(d.total || 0));
      setModioPage(Number(d.page || targetPage));
      setModioTotalPages(Number(d.totalPages || 1));
    } catch (err) {
      setModioError(err instanceof Error ? err.message : "Failed to fetch mod.io");
    } finally {
      setModioBusy(false);
    }
  };

  const toggleModioSlug = (slug: string) => {
    const cur = getEnvKey("MODS")
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean);
    const exists = cur.some((x) => x.split(":")[0] === slug);
    const next = exists ? cur.filter((x) => x.split(":")[0] !== slug) : [...cur, slug];
    setEnvKey("MODS", next.join(","));
    if (!exists) setEnvKey("MODS_ENABLED", "true");
  };

  const filteredModioMods = useMemo(() => {
    return modioMods.filter((m) => {
      if (modFilter === "server") return m.side === "server-ready";
      if (modFilter === "both") return m.side === "both";
      if (modFilter === "hide-client") return m.side !== "client-only";
      if (modFilter === "compatible") return m.versionMatch === "compatible";
      return true;
    });
  }, [modioMods, modFilter]);

  const selectedModioSlugs = useMemo(
    () =>
      getEnvKey("MODS")
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean),
    [customEnvText]
  );

  // Detect problematic mods among selected slugs
  const selectedWarnings = useMemo(() => {
    const clientOnly: string[] = [];
    const outdated: string[] = [];
    for (const raw of selectedModioSlugs) {
      const slug = raw.split(":")[0];
      const meta = modMetaBySlug[slug];
      if (!meta) continue;
      if (meta.side === "client-only") clientOnly.push(meta.name || slug);
      if (meta.versionMatch === "outdated") outdated.push(meta.name || slug);
    }
    return { clientOnly, outdated };
  }, [selectedModioSlugs, modMetaBySlug]);

  // Live Host RAM / Swap guardrail preview
  const ramMaxSlider = Math.max(8192, Math.min(16384, hostBudget.hostRamMb || 6144));
  const cpuMaxSlider = Math.max(4, Math.min(16, maxCpuCores || 4));
  const prevServerRamMb = editingServer ? editingServer.ramLimitMb : 0;
  const projectedAllocatedMb = Math.max(
    0,
    hostBudget.allocatedRamMb - prevServerRamMb + ramLimitMb
  );
  const projectedRunningEstMb = hostBudget.hostUsedRamMb + (isEdit ? 0 : ramLimitMb * 0.65);
  const hostRamMbSafe = Math.max(1, hostBudget.hostRamMb);
  const usableRamMbSafe = Math.max(1, hostBudget.usableRamMb);
  const swapPct =
    hostBudget.swapTotalMb > 0
      ? Math.round((hostBudget.swapUsedMb / hostBudget.swapTotalMb) * 100)
      : 0;

  const ramZone: "safe" | "warn" | "danger" =
    projectedRunningEstMb > hostRamMbSafe * 0.92 || swapPct > 80
      ? "danger"
      : projectedAllocatedMb > usableRamMbSafe || projectedRunningEstMb > usableRamMbSafe * 0.85
        ? "warn"
        : "safe";

  const cpuZone: "safe" | "warn" | "danger" =
    cpuLimit > cpuMaxSlider * 0.9
      ? "danger"
      : cpuLimit > cpuMaxSlider * 0.7
        ? "warn"
        : "safe";

  const steps: Array<{
    id: WizardStep;
    title: string;
    subtitle: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: "basics",
      title: "Name & Resources",
      subtitle: "Version, RAM, CPU, sleep",
      icon: Sliders,
    },
    {
      id: "tuning",
      title: hasMinecraftModsTab ? "World & Tuning" : "World & Mods",
      subtitle: isCoreKeeper
        ? "World, mod.io & env"
        : hasMinecraftModsTab
          ? "JVM flags & gameplay"
          : "Gameplay & mods",
      icon: hasMinecraftModsTab ? Sliders : Package,
    },
    ...(hasMinecraftModsTab
      ? [
          {
            id: "mods" as WizardStep,
            title: isMcPaper ? "Plugins" : "Mods",
            subtitle: isMcPaper ? "Modrinth plugins" : "Modrinth mods & deps",
            icon: Package,
          },
        ]
      : []),
    {
      id: "deploy",
      title: isEdit ? "Review & Save" : "Review & Deploy",
      subtitle: isEdit ? "Confirm changes" : "Summary & live deploy",
      icon: Rocket,
    },
  ];

  const currentStepIdx = Math.max(0, steps.findIndex((s) => s.id === step));
  const isFirstStep = currentStepIdx === 0;
  const isLastStep = currentStepIdx === steps.length - 1;

  const canGoToStep = (target: WizardStep) => {
    if (deploying) return false;
    if (isEdit) return true;
    const idx = steps.findIndex((s) => s.id === target);
    return idx >= 0 && idx <= maxVisitedIdx;
  };

  const goToStep = (target: WizardStep) => {
    const targetIdx = steps.findIndex((s) => s.id === target);
    if (targetIdx < 0 || target === step) return;
    setLocalError(null);
    setDirection(targetIdx > currentStepIdx ? 1 : -1);
    setStep(target);
    if (targetIdx > maxVisitedIdx) setMaxVisitedIdx(targetIdx);
  };

  const goToNext = () => {
    setLocalError(null);
    if (step === "basics" && name.trim().length < 2) {
      setLocalError("Please enter a server name (at least 2 characters).");
      return;
    }
    const nextIdx = Math.min(steps.length - 1, currentStepIdx + 1);
    setDirection(1);
    setStep(steps[nextIdx].id);
    if (nextIdx > maxVisitedIdx) setMaxVisitedIdx(nextIdx);
  };

  const goToPrev = () => {
    setLocalError(null);
    const prevIdx = Math.max(0, currentStepIdx - 1);
    setDirection(-1);
    setStep(steps[prevIdx].id);
  };

  const buildPayload = (): ServerFormValues => {
    const mods = modsText
      .split(/[,\n]/)
      .map((s) => s.trim())
      .filter(Boolean);
    const parsedMaxPlayers = Math.min(
      64,
      Math.max(2, Number(maxPlayers) || currentCatalog.defaultMaxPlayers)
    );
    const parsedIdle = Math.min(1440, Math.max(5, Number(idleTimeout) || 15));
    const sanitizedPublic = isPublicAddress(publicAddr) ? publicAddr.trim() : "";

    const mcPayload: Partial<Pick<ServerConfigData, (typeof MINECRAFT_CONFIG_KEYS)[number]>> = {};
    if (isMinecraft) {
      for (const key of MINECRAFT_CONFIG_KEYS) {
        const val = mcConfig[key];
        if (typeof val === "string" && val.trim().length > 0) {
          mcPayload[key] = val.trim();
        }
      }
    }

    return {
      catalogId: selectedCatalogId,
      name: name.trim(),
      flavor,
      version: version.trim() || "latest",
      ramLimitMb: Math.max(512, ramLimitMb || currentCatalog.recommendedRamMb),
      cpuLimit: Math.max(0.5, cpuLimit || currentCatalog.defaultCpu),
      hostPort: Number(hostPort) || undefined,
      idleTimeoutMinutes: parsedIdle,
      maxPlayers: parsedMaxPlayers,
      autoStart,
      motd: motd.trim(),
      difficulty: difficulty.trim() || "normal",
      gamemode: gamemode.trim() || "survival",
      pvp,
      seed: seed.trim(),
      password,
      clearPassword,
      whitelist: whitelist.trim(),
      autoUpdate,
      autoBackup,
      backupKeep: Math.min(30, Math.max(1, Number(backupKeep) || 5)),
      puid: Number(puid) || 1000,
      pgid: Number(pgid) || 1000,
      joinPackUrl: joinPackUrl.trim(),
      mods,
      customEnv: parseCustomEnvLines(customEnvText),
      publicAddr: sanitizedPublic,
      ...mcPayload,
    };
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    if (name.trim().length < 2) {
      setLocalError("Please enter a server name (at least 2 characters).");
      setStep("basics");
      return;
    }

    const payload = buildPayload();

    if (isEdit) {
      await onSubmit(payload);
      return;
    }

    setDeploying(true);
    setDeployResult(null);
    setChecklist([
      { id: "validate", status: "active" },
      { id: "create", status: "pending" },
      { id: "start", status: "pending" },
      { id: "ready", status: "pending" },
    ]);

    await new Promise((r) => setTimeout(r, 220));
    setChecklist([
      {
        id: "validate",
        status: "done",
        detail: `${payload.catalogId} · ${(payload.ramLimitMb / 1024).toFixed(1)} GB · ${payload.cpuLimit} vCPU`,
      },
      { id: "create", status: "active" },
      { id: "start", status: "pending" },
      { id: "ready", status: "pending" },
    ]);

    const res = await onSubmit(payload);

    if (!res.ok) {
      setChecklist([
        { id: "validate", status: "done" },
        { id: "create", status: "error", detail: res.error || "Provision failed" },
        { id: "start", status: "pending" },
        { id: "ready", status: "pending" },
      ]);
      setDeployResult(res);
      setDeploying(false);
      return;
    }

    setChecklist([
      { id: "validate", status: "done" },
      {
        id: "create",
        status: "done",
        detail: res.hostPort ? `Port :${res.hostPort}` : "Container registered",
      },
      {
        id: "start",
        status: payload.autoStart ? "done" : "skipped",
        detail: payload.autoStart ? "Start command dispatched" : "Skipped (start manually later)",
      },
      {
        id: "ready",
        status: "done",
        detail: res.warning || "Available on your dashboard",
      },
    ]);
    setDeployResult(res);
    setDeploying(false);
  };

  const displayError = localError || error;
  const checklistLabels: Record<ProvisionStep["id"], string> = {
    validate: "Validate config",
    create: "Create container",
    start: "Start server",
    ready: "Ready",
  };

  const renderTipsPanel = () => (
    <div className="mb-5 overflow-hidden rounded-xl border border-[#e2e5ea] bg-[#f8f9fb] p-4 text-xs dark:border-[#252a34] dark:bg-[#171a21]">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-display text-sm font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
          <BookOpen className="h-4 w-4 shrink-0 text-[#6b7280]" />
          <span>Core Keeper Tips</span>
        </div>
        <button
          type="button"
          onClick={() => setShowTips(false)}
          aria-label="Close tips"
          className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[#6b7280] hover:bg-[#e2e5ea] dark:hover:bg-[#252a34]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="mt-2.5 grid gap-3 sm:grid-cols-2">
        <div className="min-w-0 rounded-lg border border-[#e2e5ea] bg-white p-3 dark:border-[#252a34] dark:bg-[#111318]">
          <div className="font-mono text-[11px] font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
            Docker Tags &amp; SteamCMD
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-[#4b5563] dark:text-[#9aa3b2]">
            Docker tags on escaping/core-keeper-dedicated are wrapper releases. On startup, SteamCMD pulls the latest Steam Dedicated Server build automatically. &quot;latest&quot; is recommended.
          </p>
        </div>
        <div className="min-w-0 rounded-lg border border-[#e2e5ea] bg-white p-3 dark:border-[#252a34] dark:bg-[#111318]">
          <div className="font-mono text-[11px] font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
            How Friends Join
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-[#4b5563] dark:text-[#9aa3b2]">
            Friends join directly using the live Session Game ID (no port forwarding or public IP required). Only add a Public Address if you run a tunnel or domain.
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <SpringModal
      role="dialog"
      aria-modal="true"
      aria-label={
        isEdit
          ? `Edit Server — ${editingServer?.name}`
          : `Create ${currentCatalog.name.split(" (")[0]} Server`
      }
      onBackdropClick={onClose}
      className="flex h-[min(780px,88vh)] w-full max-w-5xl min-w-0 flex-col overflow-hidden rounded-2xl border border-[#e2e5ea] bg-white shadow-2xl dark:border-[#252a34] dark:bg-[#111318]"
    >
      <form
        onSubmit={handleSubmit}
        className="flex h-full min-h-0 flex-1 flex-col"
      >
        {/* Top Modal Header */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#e2e5ea] px-5 py-4 sm:px-6 dark:border-[#252a34]">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate font-display text-lg font-semibold tracking-tight text-[#0f1115] dark:text-[#f0f2f5]">
                {isEdit
                  ? `Edit Server — ${editingServer?.name}`
                  : `Create ${currentCatalog.name.split(" (")[0]} Server`}
              </h2>
              {isCoreKeeper ? (
                <span className="inline-flex h-5 shrink-0 items-center rounded-full border border-amber-500/25 bg-amber-500/15 px-2 font-mono text-[10px] font-semibold leading-none text-amber-600 dark:text-amber-400">
                  Optimized
                </span>
              ) : null}
            </div>
            <p className="mt-0.5 truncate font-mono text-[11px] text-[#6b7280] dark:text-[#9aa3b2]">
              {`${currentCatalog.image.replace(/:[^/]+$/, "")}:${version || "latest"}`}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {isCoreKeeper ? (
              <button
                type="button"
                onClick={() => setShowTips((v) => !v)}
                className={cn(
                  "inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-medium leading-none transition",
                  showTips
                    ? "border-[#0f1115] bg-[#0f1115] text-white dark:border-[#f0f2f5] dark:bg-[#f0f2f5] dark:text-[#0a0b0e]"
                    : "border-[#e2e5ea] bg-white text-[#4b5563] hover:bg-[#f3f4f6] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2]"
                )}
              >
                <BookOpen className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden sm:inline">Tips</span>
              </button>
            ) : null}
            <button
              type="button"
              aria-label="Close modal"
              onClick={onClose}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#6b7280] transition hover:bg-[#f3f4f6] hover:text-[#0f1115] dark:hover:bg-[#171a21] dark:hover:text-[#f0f2f5]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Main 2-Column Body */}
        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          {/* Left Stepper / Sidebar */}
          <aside className="flex shrink-0 flex-col border-b border-[#e2e5ea] bg-[#f8f9fb] p-3 md:w-56 md:border-r md:border-b-0 md:p-4 dark:border-[#252a34] dark:bg-[#0d0f13]">
            <nav className="flex gap-1.5 overflow-x-auto md:flex-col md:overflow-visible">
              {steps.map((s, idx) => {
                const Icon = s.icon;
                const active = step === s.id;
                const completed = !isEdit && currentStepIdx > idx && !deployResult?.error;
                const allowed = canGoToStep(s.id);
                return (
                  <button
                    key={s.id}
                    type="button"
                    disabled={!allowed}
                    onClick={() => {
                      if (allowed && s.id !== step) {
                        goToStep(s.id);
                      }
                    }}
                    className={cn(
                      "relative flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2.5 text-left transition md:w-full",
                      active
                        ? "text-white"
                        : completed
                          ? "bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/15 dark:text-emerald-400"
                          : allowed
                            ? "text-[#4b5563] hover:bg-white dark:text-[#9aa3b2] dark:hover:bg-[#171a21]"
                            : "cursor-not-allowed text-[#6b7280] opacity-50"
                    )}
                  >
                    {active ? (
                      <motion.span
                        layoutId="wizard-step-pill"
                        transition={{ type: "spring", stiffness: 520, damping: 40 }}
                        className="absolute inset-0 rounded-xl bg-[#3b82f6] shadow-sm shadow-blue-500/25"
                      />
                    ) : null}
                    <span
                      className={cn(
                        "relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-semibold",
                        active
                          ? "bg-white/20 text-white"
                          : completed
                            ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-400"
                            : "bg-[#e2e5ea] text-[#4b5563] dark:bg-[#171a21] dark:text-[#9aa3b2]"
                      )}
                    >
                      {completed ? <Check className="h-3.5 w-3.5" /> : <Icon className="h-3.5 w-3.5" />}
                    </span>
                    <div className="relative z-10 min-w-0">
                      <div className="truncate text-xs font-semibold">{s.title}</div>
                      <div
                        className={cn(
                          "hidden truncate text-[10px] md:block",
                          active ? "text-white/80" : "text-[#6b7280]"
                        )}
                      >
                        {s.subtitle}
                      </div>
                    </div>
                  </button>
                );
              })}
            </nav>

            {/* Live Summary Mini Card */}
            <div className="mt-auto hidden overflow-hidden rounded-xl border border-[#e2e5ea] bg-white p-3.5 md:block dark:border-[#252a34] dark:bg-[#111318]">
              <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#6b7280]">
                Live Summary
              </div>
              <div className="mt-2 space-y-1.5 text-[11px]">
                <div className="flex justify-between gap-2">
                  <span className="shrink-0 text-[#6b7280]">Game</span>
                  <span className="truncate font-medium text-[#0f1115] dark:text-[#f0f2f5]">
                    {currentCatalog.name.split(" (")[0]}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="shrink-0 text-[#6b7280]">Tag</span>
                  <span className="truncate font-mono font-medium text-[#0f1115] dark:text-[#f0f2f5]">
                    {version || "latest"}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="shrink-0 text-[#6b7280]">RAM / CPU</span>
                  <span className="truncate font-mono font-medium text-[#0f1115] dark:text-[#f0f2f5]">
                    {formatGb(ramLimitMb)}G · {cpuLimit}c
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="shrink-0 text-[#6b7280]">Port</span>
                  <span className="truncate font-mono font-medium text-[#0f1115] dark:text-[#f0f2f5]">
                    :{hostPort || currentCatalog.defaultPort}
                  </span>
                </div>
              </div>
              <div className="mt-3 border-t border-[#e2e5ea] pt-2.5 dark:border-[#252a34]">
                <div className="flex justify-between font-mono text-[10px] text-[#6b7280]">
                  <span>Projected RAM</span>
                  <span
                    className={cn(
                      "font-semibold",
                      ramZone === "danger"
                        ? "text-rose-600 dark:text-rose-400"
                        : ramZone === "warn"
                          ? "text-amber-600 dark:text-amber-400"
                          : "text-emerald-700 dark:text-emerald-400"
                    )}
                  >
                    {formatGb(projectedRunningEstMb)}/{formatGb(hostBudget.hostRamMb)}G
                  </span>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#e2e5ea] dark:bg-[#252a34]">
                  <div
                    className={cn(
                      "h-full rounded-full transition-all",
                      ramZone === "danger"
                        ? "bg-rose-500"
                        : ramZone === "warn"
                          ? "bg-amber-500"
                          : "bg-emerald-500"
                    )}
                    style={{
                      width: `${Math.min(100, Math.round((projectedRunningEstMb / hostRamMbSafe) * 100))}%`,
                    }}
                  />
                </div>
              </div>
            </div>
          </aside>

          {/* Right Spacious Scrollable Form Pane */}
          <div className="min-w-0 flex-1 overflow-y-auto p-5 sm:p-6">
            {showTips && isCoreKeeper ? renderTipsPanel() : null}

            {displayError ? (
              <div className="mb-4 flex min-w-0 items-start gap-2 overflow-hidden rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs font-medium text-rose-700 dark:text-rose-400">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span className="min-w-0 break-words">{displayError}</span>
              </div>
            ) : null}

            {/* Animated Step Transition */}
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={step}
                initial={{ opacity: 0, x: direction * 24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: direction * -24 }}
                transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
              >
            {/* STEP 1: NAME & RESOURCES */}
            {step === "basics" ? (
              <div className="space-y-5">
                <div>
                  <h3 className="font-display text-base font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
                    1. Name &amp; Resources
                  </h3>
                  <p className="mt-0.5 text-xs text-[#6b7280] dark:text-[#9aa3b2]">
                    Choose a server name, Docker tag, and tune RAM/vCPU with live host guardrail feedback.
                  </p>
                </div>

                {/* Server Name + Version */}
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="min-w-0">
                    <label className={LABEL_CLS}>Server Name *</label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder={`${currentCatalog.name.split(" (")[0]} Squad`}
                      className={cn(INPUT_CLS, "text-sm font-medium")}
                    />
                  </div>
                  <div className="min-w-0">
                    <label className={LABEL_CLS}>Version / Docker Tag</label>
                    <input
                      type="text"
                      value={version}
                      onChange={(e) => setVersion(e.target.value)}
                      placeholder="latest"
                      className={cn(INPUT_CLS, "font-mono")}
                    />
                  </div>
                </div>

                {/* Flavor & Live Docker Hub Tags */}
                <div className="overflow-hidden rounded-xl border border-[#e2e5ea] bg-[#f8f9fb] p-4 dark:border-[#252a34] dark:bg-[#171a21]">
                  {currentCatalog.flavors.length > 1 ? (
                    <div className="mb-3.5 border-b border-[#e2e5ea] pb-3.5 dark:border-[#252a34]">
                      <span className={LABEL_CLS}>Server Flavor</span>
                      <div className="flex flex-wrap gap-1.5">
                        {currentCatalog.flavors.map((f) => (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => {
                              setFlavor(f.id);
                              if (!isEdit) setVersion(f.defaultVersion || "latest");
                            }}
                            className={cn(
                              "inline-flex h-8 items-center rounded-lg border px-3 text-xs font-medium leading-none transition",
                              flavor === f.id
                                ? "border-[#0f1115] bg-[#0f1115] text-white dark:border-[#f0f2f5] dark:bg-[#f0f2f5] dark:text-[#0a0b0e]"
                                : "border-[#e2e5ea] bg-white text-[#4b5563] hover:border-[#cfd5de] dark:border-[#252a34] dark:bg-[#111318] dark:text-[#9aa3b2]"
                            )}
                          >
                            {f.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
                      {liveTagSource === "dockerhub"
                        ? "Live Docker Hub Tags"
                        : "Preset Versions"}
                    </span>
                    <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[10px] text-[#6b7280]">
                      {loadingTags ? (
                        <>
                          <Loader2 className="h-3 w-3 animate-spin" />
                          <span>Fetching...</span>
                        </>
                      ) : (
                        `${liveTags.length} tags`
                      )}
                    </span>
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {liveTags.slice(0, 12).map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => setVersion(tag)}
                        className={cn(
                          "inline-flex h-7 items-center rounded-md border px-2.5 font-mono text-[11px] font-medium leading-none transition",
                          version === tag
                            ? "border-[#0f1115] bg-[#0f1115] text-white dark:border-[#f0f2f5] dark:bg-[#f0f2f5] dark:text-[#0a0b0e]"
                            : "border-[#e2e5ea] bg-white text-[#4b5563] hover:border-[#cfd5de] dark:border-[#252a34] dark:bg-[#111318] dark:text-[#9aa3b2]"
                        )}
                      >
                        {tag}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Sliders Grid */}
                <div className="grid gap-4 md:grid-cols-2">
                  {/* RAM Slider */}
                  <div
                    className={cn(
                      "min-w-0 overflow-hidden rounded-xl border p-4",
                      ramZone === "danger"
                        ? "border-rose-500/40 bg-rose-500/[0.05]"
                        : ramZone === "warn"
                          ? "border-amber-500/40 bg-amber-500/[0.05]"
                          : "border-[#e2e5ea] bg-[#f8f9fb] dark:border-[#252a34] dark:bg-[#171a21]"
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
                        <HardDrive className="h-3.5 w-3.5 shrink-0 text-[#6b7280]" />
                        RAM Limit
                      </span>
                      <span
                        className={cn(
                          "inline-flex h-5 shrink-0 items-center justify-center rounded-full px-2 font-mono text-[11px] font-semibold leading-none",
                          ramZone === "danger"
                            ? "bg-rose-500/15 text-rose-700 dark:text-rose-400"
                            : ramZone === "warn"
                              ? "bg-amber-500/15 text-amber-700 dark:text-amber-400"
                              : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                        )}
                      >
                        {formatGb(ramLimitMb)} GB
                      </span>
                    </div>
                    <input
                      type="range"
                      min={512}
                      max={ramMaxSlider}
                      step={256}
                      value={Math.min(ramMaxSlider, ramLimitMb)}
                      onChange={(e) => setRamLimitMb(Number(e.target.value))}
                      className={cn(
                        "mt-3 w-full cursor-pointer",
                        ramZone === "danger"
                          ? "accent-rose-500"
                          : ramZone === "warn"
                            ? "accent-amber-500"
                            : "accent-emerald-500"
                      )}
                    />
                    <div className="mt-1 flex justify-between font-mono text-[10px] text-[#6b7280]">
                      <span>0.5G</span>
                      <span>Rec {formatGb(currentCatalog.recommendedRamMb)}G</span>
                      <span>{formatGb(ramMaxSlider)}G</span>
                    </div>
                    <div className="mt-3 rounded-lg border border-[#e2e5ea] bg-white px-3 py-2 font-mono text-[10px] text-[#4b5563] dark:border-[#252a34] dark:bg-[#111318] dark:text-[#9aa3b2]">
                      <div className="flex justify-between gap-2">
                        <span>Host Used</span>
                        <span className="shrink-0">
                          {formatGb(hostBudget.hostUsedRamMb)} / {formatGb(hostBudget.hostRamMb)} GB
                        </span>
                      </div>
                      <div className="mt-0.5 flex justify-between gap-2">
                        <span>Total Reserved</span>
                        <span
                          className={cn(
                            "shrink-0",
                            projectedAllocatedMb > usableRamMbSafe &&
                              "font-semibold text-amber-600 dark:text-amber-400"
                          )}
                        >
                          {formatGb(projectedAllocatedMb)} / {formatGb(hostBudget.usableRamMb)} GB
                        </span>
                      </div>
                      <div className="mt-0.5 flex justify-between gap-2">
                        <span>Swap</span>
                        <span
                          className={cn(
                            "shrink-0",
                            swapPct > 80 && "font-semibold text-rose-600 dark:text-rose-400"
                          )}
                        >
                          {hostBudget.swapTotalMb > 0
                            ? `${formatGb(hostBudget.swapUsedMb, 2)} / ${formatGb(hostBudget.swapTotalMb)} GB (${swapPct}%)`
                            : "—"}
                        </span>
                      </div>
                      {mcHeapPreview ? (
                        <div className="mt-1 flex justify-between gap-2 border-t border-[#e2e5ea] pt-1 text-emerald-700 dark:border-[#252a34] dark:text-emerald-400">
                          <span>JVM Heap / Headroom</span>
                          <span className="shrink-0 font-semibold">
                            {mcHeapPreview.heapLabel} / {mcHeapPreview.headroomMb}M
                          </span>
                        </div>
                      ) : null}
                    </div>
                  </div>

                  {/* CPU Slider */}
                  <div
                    className={cn(
                      "min-w-0 overflow-hidden rounded-xl border p-4",
                      cpuZone === "danger"
                        ? "border-rose-500/40 bg-rose-500/[0.05]"
                        : cpuZone === "warn"
                          ? "border-amber-500/40 bg-amber-500/[0.05]"
                          : "border-[#e2e5ea] bg-[#f8f9fb] dark:border-[#252a34] dark:bg-[#171a21]"
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
                        <Cpu className="h-3.5 w-3.5 shrink-0 text-[#6b7280]" />
                        vCPU Limit
                      </span>
                      <span
                        className={cn(
                          "inline-flex h-5 shrink-0 items-center justify-center rounded-full px-2 font-mono text-[11px] font-semibold leading-none",
                          cpuZone === "danger"
                            ? "bg-rose-500/15 text-rose-700 dark:text-rose-400"
                            : cpuZone === "warn"
                              ? "bg-amber-500/15 text-amber-700 dark:text-amber-400"
                              : "bg-[#e2e5ea] text-[#0f1115] dark:bg-[#252a34] dark:text-[#f0f2f5]"
                        )}
                      >
                        {cpuLimit} vCPU
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.5}
                      max={cpuMaxSlider}
                      step={0.5}
                      value={Math.min(cpuMaxSlider, cpuLimit)}
                      onChange={(e) => setCpuLimit(Number(e.target.value))}
                      className={cn(
                        "mt-3 w-full cursor-pointer",
                        cpuZone === "danger"
                          ? "accent-rose-500"
                          : cpuZone === "warn"
                            ? "accent-amber-500"
                            : "accent-zinc-500"
                      )}
                    />
                    <div className="mt-1 flex justify-between font-mono text-[10px] text-[#6b7280]">
                      <span>0.5</span>
                      <span>Rec {currentCatalog.defaultCpu} vCPU</span>
                      <span>{cpuMaxSlider} vCPU</span>
                    </div>
                    <div className="mt-3 rounded-lg border border-[#e2e5ea] bg-white px-3 py-2 text-[11px] leading-relaxed text-[#4b5563] dark:border-[#252a34] dark:bg-[#111318] dark:text-[#9aa3b2]">
                      {cpuZone === "danger"
                        ? "Uses nearly all host CPU cores — other services may slow down."
                        : cpuZone === "warn"
                          ? "High CPU allocation — suitable for busy sessions."
                          : "Safe zone — well balanced with host services."}
                    </div>
                  </div>
                </div>

                {/* Minecraft Dynamic RAM/CPU Mod Sizing Advisor */}
                {isMinecraft && mcSizing ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-500/30 bg-blue-500/[0.06] p-4">
                    <div className="min-w-0 flex-1 text-xs">
                      <div className="font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
                        Mod Sizing Advisor: {formatGb(mcSizing.recommendedRamMb)} GB RAM (JVM{" "}
                        <span className="font-mono">{mcSizing.heapLabel}</span>,{" "}
                        <span className="font-mono">{mcSizing.headroomMb}M</span> headroom) ·{" "}
                        {mcSizing.recommendedCpu} vCPU
                      </div>
                      {mcSizing.heavyMods.length > 0 ? (
                        <div className="mt-1 truncate font-mono text-[10px] text-amber-700 dark:text-amber-400">
                          Heavy mods detected: {mcSizing.heavyMods.join(", ")}
                        </div>
                      ) : null}
                      <div className="mt-0.5 truncate text-[10px] text-[#6b7280] dark:text-[#9aa3b2]">
                        {mcSizing.reasons.slice(0, 3).join(" · ")}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setRamLimitMb(mcSizing.recommendedRamMb);
                        setCpuLimit(mcSizing.recommendedCpu);
                      }}
                      className="inline-flex h-9 shrink-0 items-center justify-center rounded-lg bg-[#3b82f6] px-3.5 text-xs font-semibold leading-none text-white transition hover:bg-[#2563eb]"
                    >
                      Apply Recommended
                    </button>
                  </div>
                ) : null}

                {/* Max Players, Auto-Sleep, Assigned Port */}
                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="min-w-0">
                    <label className={LABEL_CLS}>Max Players (2–64)</label>
                    <input
                      type="number"
                      min={2}
                      max={64}
                      value={maxPlayers}
                      onChange={(e) => setMaxPlayers(e.target.value)}
                      className={cn(INPUT_CLS, "font-mono")}
                    />
                  </div>
                  <div className="min-w-0">
                    <label className={LABEL_CLS}>Auto-Sleep Timeout (min)</label>
                    <input
                      type="number"
                      min={5}
                      max={1440}
                      value={idleTimeout}
                      onChange={(e) => setIdleTimeout(e.target.value)}
                      className={cn(INPUT_CLS, "font-mono")}
                    />
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {[10, 15, 30, 60].map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setIdleTimeout(String(m))}
                          className={cn(
                            "inline-flex h-6 items-center rounded-md px-2 font-mono text-[10px] font-medium leading-none transition",
                            Number(idleTimeout) === m
                              ? "bg-[#0f1115] text-white dark:bg-[#f0f2f5] dark:text-[#0a0b0e]"
                              : "bg-[#f3f4f6] text-[#4b5563] hover:bg-[#e2e5ea] dark:bg-[#171a21] dark:text-[#9aa3b2] dark:hover:bg-[#252a34]"
                          )}
                        >
                          {m}m
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="min-w-0">
                    <label className={LABEL_CLS}>Assigned Port</label>
                    <div className="flex h-10 items-center justify-between gap-2 overflow-hidden rounded-lg border border-[#e2e5ea] bg-[#f8f9fb] px-3.5 font-mono text-xs font-semibold leading-none text-[#0f1115] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#f0f2f5]">
                      <span className="truncate">:{hostPort || currentCatalog.defaultPort}</span>
                      <span className="inline-flex h-5 shrink-0 items-center justify-center rounded bg-[#e2e5ea] px-1.5 text-[10px] leading-none uppercase text-[#4b5563] dark:bg-[#252a34] dark:text-[#9aa3b2]">
                        {currentCatalog.protocol}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Advanced Toggle */}
                <div className="overflow-hidden rounded-xl border border-[#e2e5ea] dark:border-[#252a34]">
                  <button
                    type="button"
                    onClick={() => setShowAdvancedResources((v) => !v)}
                    className="flex h-10 w-full items-center justify-between bg-[#f8f9fb] px-4 text-xs font-medium text-[#0f1115] transition hover:bg-[#f3f4f6] dark:bg-[#171a21] dark:text-[#f0f2f5] dark:hover:bg-[#1f242d]"
                  >
                    <span className="truncate">
                      Advanced Settings (Port override, PUID/PGID, Backups)
                    </span>
                    <ChevronDown
                      className={cn(
                        "h-4 w-4 shrink-0 text-[#6b7280] transition",
                        showAdvancedResources && "rotate-180"
                      )}
                    />
                  </button>
                  {showAdvancedResources ? (
                    <div className="grid gap-4 border-t border-[#e2e5ea] p-4 sm:grid-cols-2 lg:grid-cols-4 dark:border-[#252a34]">
                      <div className="min-w-0">
                        <label className={LABEL_CLS}>Host Port Override</label>
                        <input
                          type="number"
                          min={1024}
                          max={65535}
                          value={hostPort}
                          onChange={(e) => setHostPort(e.target.value)}
                          className={cn(INPUT_CLS, "font-mono")}
                        />
                      </div>
                      <div className="min-w-0">
                        <label className={LABEL_CLS}>PUID</label>
                        <input
                          type="number"
                          value={puid}
                          onChange={(e) => setPuid(e.target.value)}
                          className={cn(INPUT_CLS, "font-mono")}
                        />
                      </div>
                      <div className="min-w-0">
                        <label className={LABEL_CLS}>PGID</label>
                        <input
                          type="number"
                          value={pgid}
                          onChange={(e) => setPgid(e.target.value)}
                          className={cn(INPUT_CLS, "font-mono")}
                        />
                      </div>
                      <div className="min-w-0">
                        <label className={LABEL_CLS}>Backups to Keep</label>
                        <input
                          type="number"
                          min={1}
                          max={30}
                          value={backupKeep}
                          onChange={(e) => setBackupKeep(e.target.value)}
                          className={cn(INPUT_CLS, "font-mono")}
                        />
                      </div>
                      <div className="flex flex-wrap gap-5 sm:col-span-2 lg:col-span-4">
                        <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[#4b5563] dark:text-[#9aa3b2]">
                          <input
                            type="checkbox"
                            checked={autoBackup}
                            onChange={(e) => setAutoBackup(e.target.checked)}
                            className="rounded border-[#cfd5de]"
                          />
                          <span>Daily Auto-Backup</span>
                        </label>
                        <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[#4b5563] dark:text-[#9aa3b2]">
                          <input
                            type="checkbox"
                            checked={autoUpdate}
                            onChange={(e) => setAutoUpdate(e.target.checked)}
                            className="rounded border-[#cfd5de]"
                          />
                          <span>Auto-Update Image</span>
                        </label>
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>
            ) : null}

            {/* STEP 2: WORLD & MODS */}
            {step === "tuning" ? (
              <div className="space-y-5">
                <div>
                  <h3 className="font-display text-base font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
                    2. World Settings &amp; Mods
                  </h3>
                  <p className="mt-0.5 text-xs text-[#6b7280] dark:text-[#9aa3b2]">
                    {isCoreKeeper
                      ? "Configure your Core Keeper world and verify mod.io server compatibility before installing."
                      : "Configure gameplay defaults and optional mods."}
                  </p>
                </div>

                {isCoreKeeper ? (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="min-w-0">
                      <label className={LABEL_CLS}>World Name (WORLD_NAME)</label>
                      <input
                        type="text"
                        value={getEnvKey("WORLD_NAME")}
                        onChange={(e) => setEnvKey("WORLD_NAME", e.target.value)}
                        placeholder="Core Keeper Server"
                        className={INPUT_CLS}
                      />
                    </div>
                    <div className="min-w-0">
                      <label className={LABEL_CLS}>World Seed (new world only)</label>
                      <input
                        type="text"
                        value={getEnvKey("WORLD_SEED")}
                        onChange={(e) => setEnvKey("WORLD_SEED", e.target.value)}
                        placeholder="Random"
                        className={cn(INPUT_CLS, "font-mono")}
                      />
                    </div>
                    <div className="min-w-0">
                      <label className={LABEL_CLS}>Difficulty (WORLD_MODE)</label>
                      <CustomSelect
                        value={getEnvKey("WORLD_MODE") || "0"}
                        onChange={(v) => setEnvKey("WORLD_MODE", v)}
                        options={WORLD_MODE_OPTIONS}
                        ariaLabel="Difficulty"
                        className="w-full"
                      />
                    </div>
                    <div className="min-w-0">
                      <label className={LABEL_CLS}>Season Event (SEASON)</label>
                      <CustomSelect
                        value={getEnvKey("SEASON")}
                        onChange={(v) => setEnvKey("SEASON", v)}
                        options={SEASON_OPTIONS}
                        ariaLabel="Season Event"
                        className="w-full"
                      />
                    </div>
                    <div className="min-w-0">
                      <label className={LABEL_CLS}>World Slot (WORLD_INDEX)</label>
                      <CustomSelect
                        value={getEnvKey("WORLD_INDEX") || "0"}
                        onChange={(v) => setEnvKey("WORLD_INDEX", v)}
                        options={WORLD_INDEX_OPTIONS}
                        ariaLabel="World Slot"
                        className="w-full"
                      />
                    </div>
                    <div className="min-w-0">
                      <label className={LABEL_CLS}>Custom Game ID (optional)</label>
                      <input
                        type="text"
                        value={getEnvKey("GAME_ID")}
                        onChange={(e) => setEnvKey("GAME_ID", e.target.value)}
                        placeholder="Auto-generated (28 chars)"
                        className={cn(INPUT_CLS, "font-mono")}
                      />
                    </div>
                    <div className="min-w-0 sm:col-span-2">
                      <label className={LABEL_CLS}>Discord Webhook URL (optional)</label>
                      <input
                        type="url"
                        value={getEnvKey("DISCORD_WEBHOOK_URL")}
                        onChange={(e) => setEnvKey("DISCORD_WEBHOOK_URL", e.target.value)}
                        placeholder="https://discord.com/api/webhooks/..."
                        className={cn(INPUT_CLS, "font-mono")}
                      />
                    </div>
                  </div>
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="min-w-0">
                      <label className={LABEL_CLS}>MOTD</label>
                      <input
                        type="text"
                        value={motd}
                        onChange={(e) => setMotd(e.target.value)}
                        placeholder="Welcome to Squad Deck"
                        className={INPUT_CLS}
                      />
                    </div>
                    <div className="min-w-0">
                      <label className={LABEL_CLS}>World Seed</label>
                      <input
                        type="text"
                        value={seed}
                        onChange={(e) => setSeed(e.target.value)}
                        placeholder="Random"
                        className={cn(INPUT_CLS, "font-mono")}
                      />
                    </div>
                    <div className="min-w-0">
                      <label className={LABEL_CLS}>Difficulty</label>
                      <CustomSelect
                        value={difficulty || "normal"}
                        onChange={(v) => setDifficulty(v)}
                        options={DIFFICULTY_OPTIONS}
                        ariaLabel="Difficulty"
                        className="w-full"
                      />
                    </div>
                    <div className="min-w-0">
                      <label className={LABEL_CLS}>Gamemode</label>
                      <CustomSelect
                        value={gamemode || "survival"}
                        onChange={(v) => setGamemode(v)}
                        options={GAMEMODE_OPTIONS}
                        ariaLabel="Gamemode"
                        className="w-full"
                      />
                    </div>
                    <div className="min-w-0">
                      <label className={LABEL_CLS}>Server Password (optional)</label>
                      <input
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={isEdit && editingServer?.hasPassword ? "••••••" : ""}
                        className={INPUT_CLS}
                      />
                      {isEdit && editingServer?.hasPassword ? (
                        <label className="mt-1 inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-[#6b7280]">
                          <input
                            type="checkbox"
                            checked={clearPassword}
                            onChange={(e) => setClearPassword(e.target.checked)}
                          />
                          <span>Clear existing password</span>
                        </label>
                      ) : null}
                    </div>
                    <div className="min-w-0">
                      <label className={LABEL_CLS}>Whitelist</label>
                      <input
                        type="text"
                        value={whitelist}
                        onChange={(e) => setWhitelist(e.target.value)}
                        placeholder="user1, user2"
                        className={cn(INPUT_CLS, "font-mono")}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[#4b5563] dark:text-[#9aa3b2]">
                        <input
                          type="checkbox"
                          checked={pvp}
                          onChange={(e) => setPvp(e.target.checked)}
                          className="rounded border-[#cfd5de]"
                        />
                        <span>Enable PvP</span>
                      </label>
                    </div>
                  </div>
                )}

                {/* Upgraded Core Keeper mod.io Compatibility Picker */}
                {isCoreKeeper ? (
                  <div className="overflow-hidden rounded-xl border border-[#e2e5ea] bg-[#f8f9fb] p-4 dark:border-[#252a34] dark:bg-[#171a21]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
                          mod.io Compatibility Picker
                        </div>
                        <p className="mt-0.5 text-[11px] text-[#6b7280] dark:text-[#9aa3b2]">
                          Target game version <code className="font-mono">{effectiveGameVersion}</code> · Get API credentials at{" "}
                          <a
                            href="https://mod.io/me/access"
                            target="_blank"
                            rel="noreferrer"
                            className="font-medium text-[#0f1115] underline dark:text-[#f0f2f5]"
                          >
                            mod.io/me/access
                          </a>
                          .
                        </p>
                      </div>
                      <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-[#0f1115] dark:text-[#f0f2f5]">
                        <input
                          type="checkbox"
                          checked={getEnvKey("MODS_ENABLED") === "true"}
                          onChange={(e) =>
                            setEnvKey("MODS_ENABLED", e.target.checked ? "true" : "")
                          }
                          className="rounded border-[#cfd5de]"
                        />
                        <span>MODS_ENABLED</span>
                      </label>
                    </div>

                    <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                      <div className="min-w-0">
                        <label className={LABEL_CLS}>MODIO_API_KEY</label>
                        <input
                          type="password"
                          value={getEnvKey("MODIO_API_KEY")}
                          onChange={(e) => setEnvKey("MODIO_API_KEY", e.target.value)}
                          placeholder="mod.io API key"
                          className={cn(INPUT_CLS, "font-mono")}
                        />
                      </div>
                      <div className="min-w-0">
                        <label className={LABEL_CLS}>MODIO_API_URL</label>
                        <input
                          type="text"
                          value={getEnvKey("MODIO_API_URL")}
                          onChange={(e) => setEnvKey("MODIO_API_URL", e.target.value)}
                          placeholder="https://u-xxxxx.modapi.io/v1"
                          className={cn(INPUT_CLS, "font-mono")}
                        />
                      </div>
                    </div>

                    {/* Warnings for selected Client-Only or Outdated mods */}
                    {(selectedWarnings.clientOnly.length > 0 ||
                      selectedWarnings.outdated.length > 0) ? (
                      <div className="mt-3 space-y-2">
                        {selectedWarnings.clientOnly.length > 0 ? (
                          <div className="flex items-start gap-2 rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-700 dark:text-rose-400">
                            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                            <div className="min-w-0">
                              <span className="font-semibold">
                                Client-only mod(s) selected: {selectedWarnings.clientOnly.join(", ")}
                              </span>
                              <span className="block opacity-90">
                                Do not install client-only mods on the dedicated server — keep them on players&apos; PCs only.
                              </span>
                            </div>
                          </div>
                        ) : null}
                        {selectedWarnings.outdated.length > 0 ? (
                          <div className="flex items-start gap-2 rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-700 dark:text-amber-400">
                            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                            <div className="min-w-0">
                              <span className="font-semibold">
                                Possibly outdated mod(s): {selectedWarnings.outdated.join(", ")}
                              </span>
                              <span className="block opacity-90">
                                These may target an older Core Keeper version than {effectiveGameVersion}. Check their mod page before deploying.
                              </span>
                            </div>
                          </div>
                        ) : null}
                      </div>
                    ) : null}

                    {/* Selected Mods Chips + Raw Input */}
                    <div className="mt-3 min-w-0">
                      <label className={LABEL_CLS}>
                        Selected Mod IDs ({selectedModioSlugs.length}) — comma-separated
                      </label>
                      {selectedModioSlugs.length > 0 ? (
                        <div className="mb-2 flex flex-wrap gap-1.5">
                          {selectedModioSlugs.map((raw) => {
                            const slug = raw.split(":")[0];
                            const meta = modMetaBySlug[slug];
                            const isClient = meta?.side === "client-only";
                            const isOutdated = meta?.versionMatch === "outdated";
                            return (
                              <span
                                key={raw}
                                className={cn(
                                  "inline-flex h-6 items-center gap-1 rounded-md border px-2 font-mono text-[10px] font-medium leading-none",
                                  isClient
                                    ? "border-rose-500/40 bg-rose-500/12 text-rose-700 dark:text-rose-400"
                                    : isOutdated
                                      ? "border-amber-500/40 bg-amber-500/12 text-amber-700 dark:text-amber-400"
                                      : "border-[#e2e5ea] bg-white text-[#0f1115] dark:border-[#323946] dark:bg-[#111318] dark:text-[#f0f2f5]"
                                )}
                              >
                                <span className="truncate">{raw}</span>
                                <button
                                  type="button"
                                  onClick={() => toggleModioSlug(slug)}
                                  aria-label={`Remove ${slug}`}
                                  className="opacity-70 hover:opacity-100"
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              </span>
                            );
                          })}
                        </div>
                      ) : null}
                      <input
                        type="text"
                        value={getEnvKey("MODS")}
                        onChange={(e) => setEnvKey("MODS", e.target.value)}
                        placeholder="core-lib,ck-qol:1.9.4"
                        className={cn(INPUT_CLS, "font-mono")}
                      />
                    </div>

                    {/* Search / Sort / Fetch Bar */}
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <div className="relative min-w-[160px] flex-1">
                        <Search className="pointer-events-none absolute top-1/2 left-3.5 h-3.5 w-3.5 -translate-y-1/2 text-[#6b7280]" />
                        <input
                          type="text"
                          value={modioQuery}
                          onChange={(e) => setModioQuery(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              if (getEnvKey("MODIO_API_KEY")) void handleFetchModio(1, modioSort);
                            }
                          }}
                          placeholder="Search mods on mod.io..."
                          className={cn(INPUT_CLS, "pl-9")}
                        />
                      </div>
                      <CustomSelect
                        value={modioSort}
                        onChange={(v) => {
                          const next = v as "downloads" | "rating" | "updated" | "newest";
                          setModioSort(next);
                          if (getEnvKey("MODIO_API_KEY")) void handleFetchModio(1, next);
                        }}
                        options={MODIO_SORT_OPTIONS}
                        ariaLabel="Sort mods"
                        className="w-44 shrink-0"
                      />
                      <button
                        type="button"
                        disabled={modioBusy || !getEnvKey("MODIO_API_KEY")}
                        onClick={() => void handleFetchModio(1, modioSort)}
                        className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#0f1115] px-4 text-xs font-semibold leading-none text-white transition hover:bg-zinc-800 disabled:opacity-50 dark:bg-[#f0f2f5] dark:text-[#0a0b0e] dark:hover:bg-white"
                      >
                        {modioBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Search className="h-3.5 w-3.5" />
                        )}
                        <span>Fetch</span>
                      </button>
                    </div>

                    {modioError ? (
                      <p className="mt-2 text-[11px] text-rose-600 dark:text-rose-400">
                        {modioError}
                      </p>
                    ) : null}

                    {modioMods.length > 0 ? (
                      <>
                        {/* Compatibility Filter Pills */}
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap gap-1.5">
                            {MOD_FILTER_PILLS.map((pill) => (
                              <button
                                key={pill.id}
                                type="button"
                                onClick={() => setModFilter(pill.id)}
                                className={cn(
                                  "inline-flex h-7 items-center rounded-md border px-2.5 text-[11px] font-medium leading-none transition",
                                  modFilter === pill.id
                                    ? "border-[#0f1115] bg-[#0f1115] text-white dark:border-[#f0f2f5] dark:bg-[#f0f2f5] dark:text-[#0a0b0e]"
                                    : "border-[#e2e5ea] bg-white text-[#4b5563] hover:border-[#cfd5de] dark:border-[#252a34] dark:bg-[#111318] dark:text-[#9aa3b2]"
                                )}
                              >
                                {pill.label}
                              </button>
                            ))}
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5 font-mono text-[10px] text-[#6b7280]">
                            <span>
                              {filteredModioMods.length}/{modioMods.length} shown · p{modioPage}/
                              {modioTotalPages} ({modioTotal})
                            </span>
                            <button
                              type="button"
                              disabled={modioBusy || modioPage <= 1}
                              onClick={() => void handleFetchModio(modioPage - 1, modioSort)}
                              className="inline-flex h-6 items-center rounded border border-[#e2e5ea] bg-white px-2 text-[10px] font-medium text-[#0f1115] disabled:opacity-40 dark:border-[#252a34] dark:bg-[#111318] dark:text-[#f0f2f5]"
                            >
                              Prev
                            </button>
                            <button
                              type="button"
                              disabled={modioBusy || modioPage >= modioTotalPages}
                              onClick={() => void handleFetchModio(modioPage + 1, modioSort)}
                              className="inline-flex h-6 items-center rounded border border-[#e2e5ea] bg-white px-2 text-[10px] font-medium text-[#0f1115] disabled:opacity-40 dark:border-[#252a34] dark:bg-[#111318] dark:text-[#f0f2f5]"
                            >
                              Next
                            </button>
                          </div>
                        </div>

                        {filteredModioMods.length === 0 ? (
                          <div className="mt-2.5 rounded-lg border border-dashed border-[#cfd5de] bg-white/50 p-4 text-center text-xs text-[#6b7280] dark:border-[#252a34] dark:bg-[#111318]/50">
                            No mods on this page match the selected filter.
                          </div>
                        ) : (
                          <div className="mt-2.5 grid max-h-80 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2">
                            {filteredModioMods.map((m) => {
                              const activeSlugs = getEnvKey("MODS")
                                .split(",")
                                .map((x) => x.trim().split(":")[0]);
                              const selected = activeSlugs.includes(m.slug);
                              const coreLibMissing =
                                (m.requiresCoreLib || m.needsCoreLib) &&
                                !activeSlugs.includes("core-lib");
                              const updatedStr = formatShortDate(m.updatedAt);

                              return (
                                <div
                                  key={m.id}
                                  className={cn(
                                    "flex min-w-0 flex-col overflow-hidden rounded-xl border transition",
                                    selected
                                      ? "border-[#0f1115] bg-white dark:border-[#f0f2f5] dark:bg-[#111318]"
                                      : "border-[#e2e5ea] bg-white dark:border-[#252a34] dark:bg-[#111318]"
                                  )}
                                >
                                  <div className="flex min-w-0 gap-2.5 p-2.5">
                                    {m.image ? (
                                      <img
                                        src={m.image}
                                        alt={m.name}
                                        className="h-14 w-20 shrink-0 rounded-lg bg-[#0a0b0e] object-cover"
                                        loading="lazy"
                                      />
                                    ) : (
                                      <div className="h-14 w-20 shrink-0 rounded-lg bg-[#f3f4f6] dark:bg-[#171a21]" />
                                    )}
                                    <div className="min-w-0 flex-1">
                                      <div className="flex items-start justify-between gap-1.5">
                                        <a
                                          href={m.url}
                                          target="_blank"
                                          rel="noreferrer"
                                          className="min-w-0 truncate text-xs font-semibold text-[#0f1115] hover:underline dark:text-[#f0f2f5]"
                                        >
                                          {m.name}
                                        </a>
                                        <button
                                          type="button"
                                          onClick={() => toggleModioSlug(m.slug)}
                                          className={cn(
                                            "inline-flex h-6 shrink-0 items-center rounded-md px-2 font-mono text-[10px] font-semibold leading-none transition",
                                            selected
                                              ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                                              : "bg-[#0f1115] text-white hover:bg-zinc-800 dark:bg-[#f0f2f5] dark:text-[#0a0b0e] dark:hover:bg-white"
                                          )}
                                        >
                                          {selected ? "Added" : "+ Add"}
                                        </button>
                                      </div>
                                      <div className="mt-0.5 line-clamp-2 text-[10px] text-[#6b7280] dark:text-[#9aa3b2]">
                                        {m.summary || m.slug}
                                      </div>
                                      <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 font-mono text-[10px] text-[#6b7280]">
                                        {m.version ? <span>v{m.version}</span> : null}
                                        <span>· {m.downloads.toLocaleString()} dl</span>
                                        {m.ratingPct !== null ? <span>· {m.ratingPct}%</span> : null}
                                        {updatedStr ? <span>· {updatedStr}</span> : null}
                                      </div>
                                    </div>
                                  </div>

                                  {/* Compatibility Badges & Concise Reasons */}
                                  <div className="space-y-1 border-t border-[#e2e5ea] bg-[#f8f9fb] px-2.5 py-2 text-[10px] dark:border-[#252a34] dark:bg-[#0d0f13]">
                                    <div className="flex flex-wrap gap-1">
                                      <span
                                        className={cn(
                                          "inline-flex h-4.5 items-center rounded px-1.5 font-mono font-semibold leading-none",
                                          m.side === "server-ready"
                                            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                                            : m.side === "both"
                                              ? "bg-amber-500/15 text-amber-700 dark:text-amber-400"
                                              : m.side === "client-only"
                                                ? "bg-rose-500/15 text-rose-700 dark:text-rose-400"
                                                : "bg-[#e2e5ea] text-[#4b5563] dark:bg-[#252a34] dark:text-[#9aa3b2]"
                                        )}
                                      >
                                        {m.sideLabel}
                                      </span>

                                      {m.versionMatch === "compatible" ? (
                                        <span className="inline-flex h-4.5 items-center rounded bg-emerald-500/15 px-1.5 font-mono font-semibold leading-none text-emerald-700 dark:text-emerald-400">
                                          {m.detectedGameVersion
                                            ? `v${m.detectedGameVersion} Match`
                                            : "Compatible"}
                                        </span>
                                      ) : m.versionMatch === "outdated" ? (
                                        <span className="inline-flex h-4.5 items-center rounded bg-amber-500/15 px-1.5 font-mono font-semibold leading-none text-amber-700 dark:text-amber-400">
                                          {m.detectedGameVersion
                                            ? `v${m.detectedGameVersion} · Outdated?`
                                            : "Outdated?"}
                                        </span>
                                      ) : null}

                                      {coreLibMissing ? (
                                        <button
                                          type="button"
                                          onClick={() => toggleModioSlug("core-lib")}
                                          className="inline-flex h-4.5 items-center rounded border border-[#cfd5de] bg-white px-1.5 font-mono font-semibold leading-none text-[#0f1115] hover:bg-[#f3f4f6] dark:border-[#323946] dark:bg-[#171a21] dark:text-[#f0f2f5]"
                                        >
                                          + CoreLib
                                        </button>
                                      ) : m.requiresCoreLib ? (
                                        <span className="inline-flex h-4.5 items-center rounded bg-[#e2e5ea] px-1.5 font-mono font-medium leading-none text-[#4b5563] dark:bg-[#252a34] dark:text-[#9aa3b2]">
                                          CoreLib
                                        </span>
                                      ) : null}
                                    </div>

                                    {m.sideReason ? (
                                      <p className="line-clamp-2 text-[10px] leading-snug text-[#4b5563] dark:text-[#9aa3b2]">
                                        {m.sideReason}
                                      </p>
                                    ) : null}
                                    {m.versionReason ? (
                                      <p className="line-clamp-1 font-mono text-[9px] text-[#6b7280]">
                                        {m.versionReason}
                                      </p>
                                    ) : null}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </>
                    ) : null}
                  </div>
                ) : currentCatalog.supportsMods ? (
                  <div className="space-y-4">
                    {!hasMinecraftModsTab ? (
                      <div className="min-w-0">
                        <label className={LABEL_CLS}>Mods (comma-separated)</label>
                        <input
                          type="text"
                          value={modsText}
                          onChange={(e) => setModsText(e.target.value)}
                          placeholder={currentCatalog.modHint || ""}
                          className={cn(INPUT_CLS, "font-mono")}
                        />
                      </div>
                    ) : null}
                    {isMinecraft ? (
                      <MinecraftTuningPanel
                        flavor={flavor}
                        config={mcConfig}
                        modsText={modsText}
                        hideModsGroup={hasMinecraftModsTab}
                        onOpenModsTab={
                          hasMinecraftModsTab
                            ? () => goToStep("mods")
                            : undefined
                        }
                        onChange={handleMcConfigChange}
                        onApplyPreset={handleApplyMcPreset}
                        onAddPerfMods={handleAddMcPerfMods}
                      />
                    ) : null}
                  </div>
                ) : null}

                {/* Advanced Toggle: Custom Env + Public Address */}
                <div className="overflow-hidden rounded-xl border border-[#e2e5ea] dark:border-[#252a34]">
                  <button
                    type="button"
                    onClick={() => setShowAdvancedEnv((v) => !v)}
                    className="flex h-10 w-full items-center justify-between bg-[#f8f9fb] px-4 text-xs font-medium text-[#0f1115] transition hover:bg-[#f3f4f6] dark:bg-[#171a21] dark:text-[#f0f2f5] dark:hover:bg-[#1f242d]"
                  >
                    <span className="truncate">
                      Advanced (Public Address, Mod Pack URL, Custom Env)
                    </span>
                    <ChevronDown
                      className={cn(
                        "h-4 w-4 shrink-0 text-[#6b7280] transition",
                        showAdvancedEnv && "rotate-180"
                      )}
                    />
                  </button>
                  {showAdvancedEnv ? (
                    <div className="space-y-4 border-t border-[#e2e5ea] p-4 dark:border-[#252a34]">
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="min-w-0 sm:col-span-2">
                          <label className={LABEL_CLS}>Public Address (optional)</label>
                          <input
                            type="text"
                            value={publicAddr}
                            onChange={(e) => setPublicAddr(e.target.value)}
                            placeholder="xxx.gl.at.ply.gg:12345 or your domain"
                            className={cn(INPUT_CLS, "font-mono")}
                          />
                          <p className="mt-1 text-[11px] text-[#6b7280]">
                            Leave empty for Core Keeper — players join via Session Game ID.
                          </p>
                        </div>
                        <div className="min-w-0 sm:col-span-2">
                          <label className={LABEL_CLS}>Join Mod Pack URL (optional)</label>
                          <input
                            type="url"
                            value={joinPackUrl}
                            onChange={(e) => setJoinPackUrl(e.target.value)}
                            placeholder="https://..."
                            className={cn(INPUT_CLS, "font-mono")}
                          />
                        </div>
                      </div>
                      <div className="min-w-0">
                        <label className={LABEL_CLS}>
                          Custom Environment Variables (KEY=VALUE)
                        </label>
                        <textarea
                          rows={5}
                          value={customEnvText}
                          onChange={(e) => setCustomEnvText(e.target.value)}
                          placeholder={"WORLD_NAME=My Core Keeper\nWORLD_MODE=0"}
                          className="w-full rounded-lg border border-[#e2e5ea] bg-white p-3 font-mono text-xs text-[#0f1115] placeholder:text-[#6b7280] focus:border-[#3b82f6] focus:outline-none dark:border-[#252a34] dark:bg-[#0a0b0e] dark:text-[#f0f2f5]"
                        />
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>
            ) : null}

            {/* DEDICATED MINECRAFT MODS / PLUGINS TAB */}
            {step === "mods" && hasMinecraftModsTab ? (
              <div className="space-y-5">
                <div>
                  <h3 className="font-display text-base font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
                    {currentStepIdx + 1}. {isMcPaper ? "Plugins" : "Mods"} (Modrinth)
                  </h3>
                  <p className="mt-0.5 text-xs text-[#6b7280] dark:text-[#9aa3b2]">
                    Browse server-compatible {isMcPaper ? "plugins" : "mods"} for{" "}
                    <span className="font-mono font-medium text-[#0f1115] dark:text-[#f0f2f5]">
                      {flavor} {version}
                    </span>
                    , check required dependencies, and add them in one click.
                  </p>
                </div>
                <MinecraftModsTab
                  flavor={flavor}
                  version={version}
                  modsText={modsText}
                  config={mcConfig}
                  recommendedRamMb={mcSizing?.recommendedRamMb ?? null}
                  onModsTextChange={setModsText}
                  onAddSlugs={handleAddMcPerfMods}
                  onRemoveSlug={handleRemoveModSlug}
                  onConfigChange={handleMcConfigChange}
                />
              </div>
            ) : null}

            {/* FINAL STEP: REVIEW & DEPLOY */}
            {step === "deploy" ? (
              <div className="space-y-5">
                <div>
                  <h3 className="font-display text-base font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
                    {isEdit ? `${currentStepIdx + 1}. Review Changes` : `${currentStepIdx + 1}. Review & Deploy`}
                  </h3>
                  <p className="mt-0.5 text-xs text-[#6b7280] dark:text-[#9aa3b2]">
                    {isEdit
                      ? "Confirm your configuration and save changes."
                      : "Verify your configuration and host RAM impact before deploying."}
                  </p>
                </div>

                {/* Spec Summary Card */}
                <div className="overflow-hidden rounded-xl border border-[#e2e5ea] bg-[#f8f9fb] p-4 dark:border-[#252a34] dark:bg-[#171a21]">
                  <div className="grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-3">
                    <div className="min-w-0">
                      <div className="text-[10px] font-medium uppercase tracking-wider text-[#6b7280]">
                        Server Name
                      </div>
                      <div className="mt-0.5 truncate font-display text-sm font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
                        {name || "—"}
                      </div>
                    </div>
                    <div className="min-w-0">
                      <div className="text-[10px] font-medium uppercase tracking-wider text-[#6b7280]">
                        Game / Tag
                      </div>
                      <div className="mt-0.5 truncate font-medium text-[#0f1115] dark:text-[#f0f2f5]">
                        {currentCatalog.name} ·{" "}
                        <span className="font-mono">{version || "latest"}</span>
                      </div>
                    </div>
                    <div className="min-w-0">
                      <div className="text-[10px] font-medium uppercase tracking-wider text-[#6b7280]">
                        RAM / vCPU
                      </div>
                      <div className="mt-0.5 truncate font-mono font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
                        {formatGb(ramLimitMb)} GB · {cpuLimit} vCPU
                      </div>
                    </div>
                    <div className="min-w-0">
                      <div className="text-[10px] font-medium uppercase tracking-wider text-[#6b7280]">
                        Port / Max Players
                      </div>
                      <div className="mt-0.5 truncate font-mono font-medium text-[#0f1115] dark:text-[#f0f2f5]">
                        :{hostPort || currentCatalog.defaultPort} ({currentCatalog.protocol}) ·{" "}
                        {maxPlayers}p
                      </div>
                    </div>
                    <div className="min-w-0">
                      <div className="text-[10px] font-medium uppercase tracking-wider text-[#6b7280]">
                        Auto-Sleep &amp; Backup
                      </div>
                      <div className="mt-0.5 truncate font-mono font-medium text-[#0f1115] dark:text-[#f0f2f5]">
                        {idleTimeout}m · {autoBackup ? `Keep ${backupKeep}` : "Off"}
                      </div>
                    </div>
                    <div className="min-w-0">
                      <div className="text-[10px] font-medium uppercase tracking-wider text-[#6b7280]">
                        Mods
                      </div>
                      <div className="mt-0.5 truncate font-mono font-medium text-[#0f1115] dark:text-[#f0f2f5]">
                        {isCoreKeeper
                          ? `${selectedModioSlugs.length} mod.io`
                          : `${modsText.split(/[,\n]/).filter((x) => x.trim()).length} mods`}
                      </div>
                    </div>
                  </div>
                </div>

                {/* RAM Impact Bar */}
                <div
                  className={cn(
                    "overflow-hidden rounded-xl border p-4",
                    ramZone === "danger"
                      ? "border-rose-500/40 bg-rose-500/[0.05]"
                      : ramZone === "warn"
                        ? "border-amber-500/40 bg-amber-500/[0.05]"
                        : "border-[#e2e5ea] bg-[#f8f9fb] dark:border-[#252a34] dark:bg-[#171a21]"
                  )}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
                    <span className="inline-flex items-center gap-1.5 text-[#0f1115] dark:text-[#f0f2f5]">
                      <Info className="h-4 w-4 shrink-0 text-[#6b7280]" />
                      Host RAM Impact Preview
                    </span>
                    <span
                      className={cn(
                        "font-mono",
                        ramZone === "danger"
                          ? "text-rose-600 dark:text-rose-400"
                          : ramZone === "warn"
                            ? "text-amber-600 dark:text-amber-400"
                            : "text-emerald-700 dark:text-emerald-400"
                      )}
                    >
                      {formatGb(hostBudget.hostUsedRamMb)}G → ~{formatGb(projectedRunningEstMb)}G /{" "}
                      {formatGb(hostBudget.hostRamMb)}G
                    </span>
                  </div>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#e2e5ea] dark:bg-[#252a34]">
                    <div
                      className={cn(
                        "h-full rounded-full transition-all",
                        ramZone === "danger"
                          ? "bg-rose-500"
                          : ramZone === "warn"
                            ? "bg-amber-500"
                            : "bg-emerald-500"
                      )}
                      style={{
                        width: `${Math.min(100, Math.round((projectedRunningEstMb / hostRamMbSafe) * 100))}%`,
                      }}
                    />
                  </div>
                  <p className="mt-1.5 text-[11px] text-[#4b5563] dark:text-[#9aa3b2]">
                    {ramZone === "danger"
                      ? "Near host RAM capacity — consider lowering RAM limit or stopping an idle server."
                      : ramZone === "warn"
                        ? "Reserved limits exceed usable RAM, though fine if not all servers run simultaneously."
                        : "Healthy headroom remaining for OS and other services."}
                  </p>
                </div>

                {/* Start Immediately Toggle */}
                {!isEdit && !deployResult?.ok ? (
                  <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-[#e2e5ea] bg-[#f8f9fb] px-4 py-3.5 transition hover:border-[#cfd5de] dark:border-[#252a34] dark:bg-[#171a21] dark:hover:border-[#323946]">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#e2e5ea] bg-white text-[#0f1115] dark:border-[#252a34] dark:bg-[#111318] dark:text-[#f0f2f5]">
                        <Play className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
                          Start server immediately
                        </div>
                        <div className="text-[11px] text-[#6b7280] dark:text-[#9aa3b2]">
                          Create the container and start booting it right away.
                        </div>
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={autoStart}
                      onChange={(e) => setAutoStart(e.target.checked)}
                      className="h-4 w-4 shrink-0 rounded border-[#cfd5de] accent-zinc-900 dark:accent-zinc-100"
                    />
                  </label>
                ) : null}

                {/* Live Provisioning Checklist */}
                {!isEdit && (deploying || deployResult) ? (
                  <div className="overflow-hidden rounded-xl border border-[#e2e5ea] bg-[#f8f9fb] p-4 dark:border-[#252a34] dark:bg-[#171a21]">
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#6b7280]">
                        Live Provisioning Checklist
                      </span>
                      {deployResult?.ok ? (
                        <span className="inline-flex h-5 items-center justify-center rounded-full bg-emerald-500/15 px-2.5 font-mono text-[10px] font-semibold leading-none text-emerald-700 dark:text-emerald-400">
                          Complete
                        </span>
                      ) : deploying ? (
                        <span className="font-mono text-[10px] text-[#6b7280]">Running...</span>
                      ) : null}
                    </div>
                    <div className="space-y-2">
                      {checklist.map((item) => (
                        <div
                          key={item.id}
                          className="flex min-w-0 items-center gap-3 overflow-hidden rounded-lg border border-[#e2e5ea] bg-white px-3 py-2 text-xs dark:border-[#252a34] dark:bg-[#111318]"
                        >
                          {item.status === "done" ? (
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                          ) : item.status === "active" ? (
                            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#0f1115] dark:text-[#f0f2f5]" />
                          ) : item.status === "error" ? (
                            <XCircle className="h-4 w-4 shrink-0 text-rose-500" />
                          ) : (
                            <span className="h-4 w-4 shrink-0 rounded-full border-2 border-[#cfd5de] dark:border-[#323946]" />
                          )}
                          <span
                            className={cn(
                              "shrink-0 font-medium",
                              item.status === "done"
                                ? "text-emerald-700 dark:text-emerald-400"
                                : item.status === "error"
                                  ? "text-rose-600 dark:text-rose-400"
                                  : item.status === "skipped"
                                    ? "text-[#6b7280]"
                                    : "text-[#0f1115] dark:text-[#f0f2f5]"
                            )}
                          >
                            {checklistLabels[item.id]}
                          </span>
                          {item.detail ? (
                            <span className="ml-auto min-w-0 truncate font-mono text-[10px] text-[#6b7280]">
                              {item.detail}
                            </span>
                          ) : null}
                        </div>
                      ))}
                    </div>
                    {deployResult?.ok && onOpenPlayit ? (
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-blue-500/25 bg-blue-500/[0.06] px-3 py-2.5">
                        <span className="text-[11px] text-[#4b5563] dark:text-[#9aa3b2]">
                          Behind a private home IP (CGNAT)? Map a public address via <span className="font-mono font-semibold text-[#0f1115] dark:text-[#f0f2f5]">playit.gg</span>.
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenPlayit();
                          }}
                          className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-lg bg-[#3b82f6] px-3 text-[11px] font-semibold leading-none text-white transition hover:bg-[#2563eb]"
                        >
                          <Globe className="h-3.5 w-3.5" />
                          <span>Setup Tunnel</span>
                        </button>
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ) : null}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>

        {/* Fixed Modal Footer */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-t border-[#e2e5ea] bg-[#f8f9fb] px-5 py-3.5 sm:px-6 dark:border-[#252a34] dark:bg-[#0d0f13]">
          <button
            type="button"
            disabled={deploying}
            onClick={isFirstStep || isEdit || deployResult?.ok ? onClose : goToPrev}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-[#e2e5ea] bg-white px-4 text-xs font-medium leading-none text-[#4b5563] transition hover:bg-[#f3f4f6] disabled:opacity-50 dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#f0f2f5]"
          >
            {isFirstStep || isEdit || deployResult?.ok ? (
              <span>{deployResult?.ok ? "Close" : "Cancel"}</span>
            ) : (
              <>
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back</span>
              </>
            )}
          </button>

          <div className="flex items-center gap-2">
            {deployResult?.ok ? (
              <button
                key="done-dashboard"
                type="button"
                onClick={onClose}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-[#3b82f6] px-5 text-xs font-semibold leading-none text-white shadow-sm shadow-blue-500/20 transition hover:bg-[#2563eb]"
              >
                <Check className="h-4 w-4" />
                <span>Done &amp; View Dashboard</span>
              </button>
            ) : isEdit ? (
              <button
                key="edit-save"
                type="submit"
                disabled={submitting || !name.trim()}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-[#3b82f6] px-5 text-xs font-semibold leading-none text-white shadow-sm shadow-blue-500/20 transition hover:bg-[#2563eb] disabled:opacity-50"
              >
                {submitting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Save className="h-3.5 w-3.5" />
                )}
                <span>{submitting ? "Saving..." : "Save Changes"}</span>
              </button>
            ) : !isLastStep ? (
              <button
                key="next-step"
                type="button"
                onClick={goToNext}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-[#3b82f6] px-5 text-xs font-semibold leading-none text-white shadow-sm shadow-blue-500/20 transition hover:bg-[#2563eb]"
              >
                <span>Next Step</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button
                key="deploy-server"
                type="submit"
                disabled={deploying || submitting || !name.trim()}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-[#3b82f6] px-5 text-xs font-semibold leading-none text-white shadow-sm shadow-blue-500/20 transition hover:bg-[#2563eb] disabled:opacity-50"
              >
                {deploying || submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Rocket className="h-4 w-4" />
                )}
                <span>
                  {deploying || submitting
                    ? "Deploying..."
                    : deployResult?.error
                      ? "Retry Deploy"
                      : "Deploy Server"}
                </span>
              </button>
            )}
          </div>
        </div>
      </form>
    </SpringModal>
  );
}
