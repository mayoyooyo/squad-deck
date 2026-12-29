"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  Cpu,
  Gamepad2,
  HardDrive,
  Info,
  Loader2,
  Package,
  Pickaxe,
  Play,
  Rocket,
  Save,
  Search,
  Server,
  Sliders,
  Sparkles,
  Wrench,
  X,
  XCircle,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { CatalogEntry, HostBudget, HostedServerItem } from "./types";

type WizardStep = 1 | 2 | 3 | 4;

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
}

export interface ServerFormValues {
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
  lanIp?: string;
  publicAddr: string;
}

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

function pickGameIcon(id: string) {
  if (id === "core-keeper") return Pickaxe;
  if (id.includes("minecraft")) return Server;
  if (id.includes("valheim") || id.includes("terraria") || id.includes("palworld")) return Gamepad2;
  return Wrench;
}

function formatGb(mb: number, decimals = 1): string {
  return (mb / 1024).toFixed(decimals);
}

interface ServerFormModalProps {
  catalog: CatalogEntry[];
  editingServer: HostedServerItem | null;
  initialCatalogId: string;
  hostBudget: HostBudget;
  maxCpuCores?: number;
  defaultLanIp?: string;
  defaultPublicAddr?: string;
  submitting: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (values: ServerFormValues) => Promise<SubmitResult>;
}

const INPUT_CLS =
  "h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:placeholder:text-slate-500";
const LABEL_CLS = "mb-1.5 block text-[11px] font-semibold text-slate-600 dark:text-slate-300";

export function ServerFormModal({
  catalog,
  editingServer,
  initialCatalogId,
  hostBudget,
  maxCpuCores = 4,
  defaultLanIp = "",
  defaultPublicAddr = "",
  submitting,
  error,
  onClose,
  onSubmit,
}: ServerFormModalProps) {
  const { lang } = useI18n();
  const isTh = lang === "th";
  const isEdit = Boolean(editingServer);

  const initialEntry =
    catalog.find((c) => c.id === (editingServer?.catalogId ?? initialCatalogId)) ??
    catalog.find((c) => c.id === "core-keeper") ??
    catalog[0];

  const [step, setStep] = useState<WizardStep>(isEdit ? 2 : 1);
  const [maxVisitedStep, setMaxVisitedStep] = useState<WizardStep>(isEdit ? 4 : 1);
  const [selectedCatalogId, setSelectedCatalogId] = useState(initialEntry.id);
  const currentCatalog = catalog.find((c) => c.id === selectedCatalogId) ?? initialEntry;
  const isCoreKeeper = currentCatalog.id === "core-keeper";

  const [showTips, setShowTips] = useState(false);
  const [showAdvancedResources, setShowAdvancedResources] = useState(false);
  const [showAdvancedEnv, setShowAdvancedEnv] = useState(false);

  const [name, setName] = useState(
    editingServer?.name ?? `${initialEntry.name.split(" (")[0]} Squad`
  );
  const [flavor, setFlavor] = useState(
    editingServer?.flavor ?? initialEntry.flavors[0]?.id ?? "default"
  );
  const [version, setVersion] = useState(
    editingServer?.version ?? initialEntry.flavors[0]?.defaultVersion ?? "latest"
  );
  const [ramLimitMb, setRamLimitMb] = useState(
    editingServer?.ramLimitMb ?? initialEntry.recommendedRamMb
  );
  const [cpuLimit, setCpuLimit] = useState(
    editingServer?.cpuLimit ?? initialEntry.defaultCpu
  );
  const [hostPort, setHostPort] = useState(
    String(editingServer?.hostPort ?? initialEntry.suggestedPort ?? initialEntry.defaultPort)
  );
  const [idleTimeout, setIdleTimeout] = useState(
    String(editingServer?.idleTimeoutMinutes ?? 15)
  );
  const [maxPlayers, setMaxPlayers] = useState(
    String(editingServer?.maxPlayers ?? initialEntry.defaultMaxPlayers)
  );

  const cfg = editingServer?.config ?? {};
  const [autoStart, setAutoStart] = useState(isEdit ? cfg.autoStart === "true" : true);
  const [motd, setMotd] = useState(cfg.motd ?? "");
  const [difficulty, setDifficulty] = useState(cfg.difficulty ?? "");
  const [gamemode, setGamemode] = useState(cfg.gamemode ?? "");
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
  const [lanIp, setLanIp] = useState(editingServer?.lanIp ?? defaultLanIp);
  const [publicAddr, setPublicAddr] = useState(editingServer?.publicAddr ?? defaultPublicAddr);

  // Live Docker Hub tags
  const [liveTags, setLiveTags] = useState<string[]>([]);
  const [liveTagSource, setLiveTagSource] = useState<string>("presets");
  const [loadingTags, setLoadingTags] = useState(false);

  // mod.io rich picker state
  const [modioQuery, setModioQuery] = useState("");
  const [modioSort, setModioSort] = useState<"downloads" | "rating" | "updated" | "newest">(
    "downloads"
  );
  const [modioPage, setModioPage] = useState(1);
  const [modioTotalPages, setModioTotalPages] = useState(1);
  const [modioTotal, setModioTotal] = useState(0);
  const [modioMods, setModioMods] = useState<ModioModHit[]>([]);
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

  // Fetch live Docker Hub tags for selected game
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
        }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "Failed to fetch mod.io");
      setModioMods(Array.isArray(d.mods) ? d.mods : []);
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

  const applyCatalog = (entry: CatalogEntry) => {
    setSelectedCatalogId(entry.id);
    setName(`${entry.name.split(" (")[0]} Squad`);
    setFlavor(entry.flavors[0]?.id || "default");
    setVersion(entry.flavors[0]?.defaultVersion || "latest");
    setRamLimitMb(entry.recommendedRamMb);
    setCpuLimit(entry.defaultCpu);
    setHostPort(String(entry.suggestedPort ?? entry.defaultPort));
    setMaxPlayers(String(entry.defaultMaxPlayers));
    setModioMods([]);
    setModioError(null);
  };

  // Ordered catalog: Core Keeper featured first
  const orderedCatalog = useMemo(() => {
    const list = [...catalog];
    list.sort((a, b) => {
      if (a.id === "core-keeper") return -1;
      if (b.id === "core-keeper") return 1;
      return a.name.localeCompare(b.name);
    });
    return list;
  }, [catalog]);

  // Live Host RAM / Swap guardrail preview
  const ramMaxSlider = Math.max(8192, Math.min(16384, hostBudget.hostRamMb || 6144));
  const cpuMaxSlider = Math.max(4, Math.min(16, maxCpuCores || 4));
  const prevServerRamMb = editingServer ? editingServer.ramLimitMb : 0;
  const projectedAllocatedMb = Math.max(0, hostBudget.allocatedRamMb - prevServerRamMb + ramLimitMb);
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

  const selectedModioSlugs = useMemo(
    () =>
      getEnvKey("MODS")
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean),
    [customEnvText]
  );

  const steps: Array<{ id: WizardStep; title: string; subtitle: string; icon: React.ComponentType<{ className?: string }> }> = [
    {
      id: 1,
      title: isTh ? "เลือกเกม & เวอร์ชัน" : "Game & Version",
      subtitle: isTh ? "เทมเพลตและแท็ก Docker" : "Template & Docker tag",
      icon: Gamepad2,
    },
    {
      id: 2,
      title: isTh ? "ชื่อ & ทรัพยากร" : "Name & Resources",
      subtitle: isTh ? "RAM, CPU, พอร์ต, Sleep" : "RAM, CPU, port & sleep",
      icon: Sliders,
    },
    {
      id: 3,
      title: isTh ? "โลก & ม็อด" : "World & Mods",
      subtitle: isCoreKeeper ? "World, mod.io, Env" : isTh ? "ตั้งค่าเกมเพลย์ & ม็อด" : "Gameplay & mods",
      icon: Package,
    },
    {
      id: 4,
      title: isEdit
        ? isTh
          ? "ตรวจสอบ & บันทึก"
          : "Review & Save"
        : isTh
          ? "ตรวจสอบ & เปิดใช้"
          : "Review & Deploy",
      subtitle: isEdit
        ? isTh
          ? "สรุปการแก้ไข"
          : "Confirm changes"
        : isTh
          ? "สรุป & สถานะติดตั้ง"
          : "Summary & live deploy",
      icon: Rocket,
    },
  ];

  const canGoToStep = (target: WizardStep) => {
    if (deploying) return false;
    if (isEdit) return true;
    return target <= maxVisitedStep;
  };

  const goToNext = () => {
    setLocalError(null);
    if (step === 2 && name.trim().length < 2) {
      setLocalError(
        isTh
          ? "กรุณาตั้งชื่อเซิร์ฟเวอร์อย่างน้อย 2 ตัวอักษร"
          : "Please enter a server name (at least 2 characters)."
      );
      return;
    }
    const next = Math.min(4, step + 1) as WizardStep;
    setStep(next);
    if (next > maxVisitedStep) setMaxVisitedStep(next);
  };

  const goToPrev = () => {
    setLocalError(null);
    setStep(Math.max(1, step - 1) as WizardStep);
  };

  const buildPayload = (): ServerFormValues => {
    const mods = modsText
      .split(/[,\n]/)
      .map((s) => s.trim())
      .filter(Boolean);
    const parsedMaxPlayers = Math.min(64, Math.max(2, Number(maxPlayers) || currentCatalog.defaultMaxPlayers));
    const parsedIdle = Math.min(1440, Math.max(5, Number(idleTimeout) || 15));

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
      lanIp: lanIp.trim() || undefined,
      publicAddr: publicAddr.trim(),
    };
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    if (name.trim().length < 2) {
      setLocalError(
        isTh
          ? "กรุณาตั้งชื่อเซิร์ฟเวอร์อย่างน้อย 2 ตัวอักษร"
          : "Please enter a server name (at least 2 characters)."
      );
      setStep(2);
      return;
    }

    const payload = buildPayload();

    // Edit mode: direct save
    if (isEdit) {
      await onSubmit(payload);
      return;
    }

    // Create mode: run live provisioning checklist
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
        detail: payload.autoStart
          ? isTh
            ? "สั่งเปิดเซิร์ฟเวอร์แล้ว"
            : "Start command dispatched"
          : isTh
            ? "ข้าม (เปิดเองภายหลังได้)"
            : "Skipped (start manually later)",
      },
      {
        id: "ready",
        status: "done",
        detail: res.warning
          ? res.warning
          : isTh
            ? "พร้อมใช้งานในแดชบอร์ดแล้ว"
            : "Available on your dashboard",
      },
    ]);
    setDeployResult(res);
    setDeploying(false);
  };

  const displayError = localError || error;
  const checklistLabels: Record<ProvisionStep["id"], { en: string; th: string }> = {
    validate: { en: "Validate config", th: "ตรวจสอบการตั้งค่า" },
    create: { en: "Create container", th: "สร้างคอนเทนเนอร์" },
    start: { en: "Start server", th: "เปิดเซิร์ฟเวอร์" },
    ready: { en: "Ready", th: "พร้อมใช้งาน" },
  };

  const renderTipsPanel = () => (
    <div className="mb-5 rounded-2xl border border-emerald-500/30 bg-emerald-500/[0.06] p-4 text-xs">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-display text-sm font-bold text-slate-900 dark:text-white">
          <BookOpen className="h-4 w-4 text-emerald-500" />
          <span>{isTh ? "คู่มือและคำแนะนำ Core Keeper" : "Core Keeper Tips"}</span>
        </div>
        <button
          type="button"
          onClick={() => setShowTips(false)}
          className="rounded-lg p-1 text-slate-400 hover:bg-white/60 hover:text-slate-700 dark:hover:bg-slate-800"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="mt-2.5 grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-emerald-500/20 bg-white/80 p-3 dark:bg-slate-900/70">
          <div className="font-mono text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
            {isTh ? "แท็ก Docker & SteamCMD" : "Docker Tags & SteamCMD"}
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
            {isTh
              ? "แท็ก escaping/core-keeper-dedicated คือรุ่น wrapper — ตอนเปิดเครื่อง SteamCMD จะโหลด Dedicated Server เวอร์ชันล่าสุดจาก Steam ให้ตรงกับเกมเสมอ แนะนำใช้ latest"
              : "Docker tags on escaping/core-keeper-dedicated are wrapper releases. On startup, SteamCMD pulls the latest Steam Dedicated Server build automatically. 'latest' is recommended."}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200/80 bg-white/80 p-3 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="font-mono text-[11px] font-bold text-indigo-700 dark:text-indigo-300">
            {isTh ? "วิธีเข้าเล่นสำหรับเพื่อน" : "How Friends Join"}
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
            {isTh
              ? "จอยผ่าน Core Keeper Game ID ได้โดยตรง (ไม่ต้อง port forward) หรือใช้ Public / playit.gg / LAN ตามที่ตั้งไว้"
              : "Friends can join directly using the live Core Keeper Game ID badge (no port forwarding required), or via Public (playit.gg / domain) / LAN."}
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-3 backdrop-blur-sm sm:p-5"
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="flex h-[min(780px,88vh)] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-2xl dark:border-slate-800 dark:bg-[#0c111d]"
      >
        {/* Top Modal Header */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200/80 px-5 py-4 sm:px-6 dark:border-slate-800">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate font-display text-lg font-bold text-slate-900 sm:text-xl dark:text-white">
                {isEdit
                  ? `${isTh ? "แก้ไขการตั้งค่า" : "Edit Server"} — ${editingServer?.name}`
                  : isTh
                    ? "สร้างเซิร์ฟเวอร์เกมใหม่"
                    : "Create Game Server Wizard"}
              </h2>
              {isCoreKeeper ? (
                <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                  {isTh ? "พร้อม & ปรับจูนแล้ว" : "Optimized"}
                </span>
              ) : null}
            </div>
            <p className="mt-0.5 truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
              {currentCatalog.image}:{version || "latest"}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {isCoreKeeper ? (
              <button
                type="button"
                onClick={() => setShowTips((v) => !v)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition",
                  showTips
                    ? "border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                    : "border-slate-200 text-slate-600 hover:border-emerald-400 dark:border-slate-700 dark:text-slate-300"
                )}
              >
                <BookOpen className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{isTh ? "คู่มือ" : "Tips"}</span>
              </button>
            ) : null}
            <button
              type="button"
              aria-label="Close modal"
              onClick={onClose}
              className="rounded-xl p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Main 2-Column Body */}
        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          {/* Left Stepper / Sidebar */}
          <aside className="flex shrink-0 flex-col border-b border-slate-200/80 bg-slate-50/80 p-3 md:w-56 md:border-r md:border-b-0 md:p-4 dark:border-slate-800 dark:bg-slate-950/60">
            <nav className="flex gap-1.5 overflow-x-auto md:flex-col md:overflow-visible">
              {steps.map((s) => {
                const Icon = s.icon;
                const active = step === s.id;
                const completed = !isEdit && step > s.id && !deployResult?.error;
                const allowed = canGoToStep(s.id);
                return (
                  <button
                    key={s.id}
                    type="button"
                    disabled={!allowed}
                    onClick={() => {
                      if (allowed) {
                        setLocalError(null);
                        setStep(s.id);
                      }
                    }}
                    className={cn(
                      "flex shrink-0 items-center gap-2.5 rounded-2xl px-3 py-2.5 text-left transition md:w-full",
                      active
                        ? "bg-indigo-600 text-white shadow-sm"
                        : completed
                          ? "bg-emerald-500/12 text-emerald-800 hover:bg-emerald-500/20 dark:text-emerald-300"
                          : allowed
                            ? "text-slate-600 hover:bg-white dark:text-slate-300 dark:hover:bg-slate-900"
                            : "cursor-not-allowed text-slate-400 opacity-55"
                    )}
                  >
                    <span
                      className={cn(
                        "flex h-7 w-7 shrink-0 items-center justify-center rounded-xl font-mono text-xs font-bold",
                        active
                          ? "bg-white/20 text-white"
                          : completed
                            ? "bg-emerald-500 text-slate-950"
                            : "bg-slate-200/80 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                      )}
                    >
                      {completed ? <Check className="h-3.5 w-3.5" /> : <Icon className="h-3.5 w-3.5" />}
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-xs font-bold">{s.title}</div>
                      <div
                        className={cn(
                          "hidden truncate text-[10px] md:block",
                          active ? "text-indigo-100" : "text-slate-500 dark:text-slate-400"
                        )}
                      >
                        {s.subtitle}
                      </div>
                    </div>
                  </button>
                );
              })}
            </nav>

            {/* Live Summary Mini Card (Desktop Sidebar) */}
            <div className="mt-auto hidden rounded-2xl border border-slate-200/80 bg-white p-3.5 md:block dark:border-slate-800 dark:bg-slate-900/70">
              <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {isTh ? "สรุปค่าปัจจุบัน" : "Live Summary"}
              </div>
              <div className="mt-2 space-y-1.5 text-[11px]">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">{isTh ? "เกม" : "Game"}</span>
                  <span className="truncate font-semibold text-slate-900 dark:text-white">
                    {currentCatalog.name.split(" (")[0]}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">{isTh ? "เวอร์ชัน" : "Tag"}</span>
                  <span className="truncate font-mono font-semibold text-indigo-600 dark:text-indigo-300">
                    {version || "latest"}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">RAM / CPU</span>
                  <span className="font-mono font-semibold text-slate-800 dark:text-slate-100">
                    {formatGb(ramLimitMb)}G · {cpuLimit}c
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">{isTh ? "พอร์ต" : "Port"}</span>
                  <span className="font-mono font-semibold text-slate-800 dark:text-slate-100">
                    :{hostPort || currentCatalog.defaultPort}
                  </span>
                </div>
              </div>
              <div className="mt-3 border-t border-slate-200/70 pt-2.5 dark:border-slate-800">
                <div className="flex justify-between font-mono text-[10px] text-slate-500">
                  <span>{isTh ? "RAM หลังเพิ่ม" : "Projected RAM"}</span>
                  <span
                    className={cn(
                      "font-bold",
                      ramZone === "danger"
                        ? "text-rose-500"
                        : ramZone === "warn"
                          ? "text-amber-500"
                          : "text-emerald-600 dark:text-emerald-400"
                    )}
                  >
                    {formatGb(projectedRunningEstMb)}/{formatGb(hostBudget.hostRamMb)}G
                  </span>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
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
              <div className="mb-4 flex items-start gap-2 rounded-2xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs font-medium text-rose-700 dark:text-rose-300">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{displayError}</span>
              </div>
            ) : null}

            {/* STEP 1: SELECT GAME & VERSION */}
            {step === 1 ? (
              <div className="space-y-6">
                <div>
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    {isTh ? "1. เลือกเทมเพลตเกม" : "1. Choose a Game Template"}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {isEdit
                      ? isTh
                        ? "ไม่สามารถเปลี่ยนเกมหลังจากสร้างคอนเทนเนอร์แล้ว แต่สามารถเปลี่ยนเวอร์ชันและ Flavor ได้"
                        : "Game template cannot be changed after creation, but you can switch flavor or Docker tag."
                      : isTh
                        ? "Core Keeper ถูกปรับจูนให้พร้อมที่สุดสำหรับ CT 105 และมีระบบ mod.io ในตัว"
                        : "Core Keeper is tuned and verified for this host with built-in mod.io support."}
                  </p>

                  <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {orderedCatalog.map((item) => {
                      const selected = item.id === selectedCatalogId;
                      const isFeatured = item.id === "core-keeper";
                      const Icon = pickGameIcon(item.id);
                      const disabled = isEdit && !selected;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          disabled={disabled}
                          onClick={() => applyCatalog(item)}
                          className={cn(
                            "flex flex-col rounded-2xl border p-4 text-left transition",
                            selected
                              ? isFeatured
                                ? "border-emerald-500 bg-emerald-500/[0.08] ring-2 ring-emerald-500/30"
                                : "border-indigo-500 bg-indigo-500/[0.08] ring-2 ring-indigo-500/30"
                              : disabled
                                ? "cursor-not-allowed border-slate-200/60 bg-slate-50 opacity-45 dark:border-slate-800 dark:bg-slate-900/40"
                                : "border-slate-200 bg-white hover:border-indigo-400 dark:border-slate-800 dark:bg-slate-900/60 dark:hover:border-indigo-500/60"
                          )}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span
                              className={cn(
                                "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl",
                                isFeatured
                                  ? "bg-emerald-500/20 text-emerald-600 dark:text-emerald-300"
                                  : "bg-indigo-500/15 text-indigo-600 dark:text-indigo-300"
                              )}
                            >
                              <Icon className="h-4.5 w-4.5" />
                            </span>
                            {isFeatured ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500 px-2 py-0.5 font-mono text-[9px] font-bold text-slate-950">
                                <Sparkles className="h-2.5 w-2.5" />
                                {isTh ? "พร้อมสุด" : "Optimized"}
                              </span>
                            ) : item.ownedInLibrary ? (
                              <span className="rounded-full bg-slate-200/80 px-2 py-0.5 font-mono text-[9px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                {item.copyCount}x
                              </span>
                            ) : null}
                          </div>
                          <div className="mt-3 font-display text-sm font-bold text-slate-900 dark:text-white">
                            {item.name}
                          </div>
                          <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                            {item.shortDesc}
                          </p>
                          <div className="mt-3 flex flex-wrap gap-2 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                            <span>{formatGb(item.recommendedRamMb, 0)}G RAM</span>
                            <span>· {item.defaultCpu} vCPU</span>
                            <span>· :{item.suggestedPort ?? item.defaultPort}</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Flavor + Version Tag */}
                <div className="rounded-2xl border border-slate-200/90 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/50">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className={LABEL_CLS}>
                        {isTh ? "Flavor / รูปแบบ" : "Server Flavor"}
                      </label>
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
                              "rounded-xl border px-3 py-2 text-xs font-semibold transition",
                              flavor === f.id
                                ? "border-indigo-500 bg-indigo-600 text-white"
                                : "border-slate-200 bg-white text-slate-700 hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300"
                            )}
                          >
                            {f.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <label className={LABEL_CLS}>
                        {isTh ? "เวอร์ชัน / Docker Tag" : "Version / Docker Tag"}
                      </label>
                      <input
                        type="text"
                        value={version}
                        onChange={(e) => setVersion(e.target.value)}
                        placeholder="latest"
                        className={cn(INPUT_CLS, "font-mono")}
                      />
                    </div>
                  </div>

                  {/* Live Docker Hub Tag Pills */}
                  <div className="mt-4 border-t border-slate-200/70 pt-3.5 dark:border-slate-800">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                        {liveTagSource === "dockerhub"
                          ? isTh
                            ? "แท็กจริงจาก Docker Hub (คลิกเพื่อเลือก)"
                            : "Live Docker Hub Tags (click to select)"
                          : isTh
                            ? "เวอร์ชันแนะนำ"
                            : "Preset Versions"}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono text-[10px] text-slate-500">
                        {loadingTags ? (
                          <>
                            <Loader2 className="h-3 w-3 animate-spin" />
                            <span>{isTh ? "กำลังดึง..." : "Fetching..."}</span>
                          </>
                        ) : (
                          `${liveTags.length} tags`
                        )}
                      </span>
                    </div>
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {liveTags.slice(0, 14).map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => setVersion(tag)}
                          className={cn(
                            "rounded-lg border px-2.5 py-1 font-mono text-[11px] font-semibold transition",
                            version === tag
                              ? "border-emerald-500 bg-emerald-500 text-slate-950"
                              : "border-slate-200 bg-white text-slate-700 hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300"
                          )}
                        >
                          {tag}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            ) : null}

            {/* STEP 2: NAME & RESOURCES */}
            {step === 2 ? (
              <div className="space-y-6">
                <div>
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    {isTh ? "2. ตั้งชื่อและจัดสรรทรัพยากร" : "2. Server Name & Resources"}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {isTh
                      ? "เลื่อนสไลเดอร์เพื่อปรับ RAM / vCPU พร้อมตรวจเช็กผลกระทบกับเครื่องโฮสต์แบบเรียลไทม์"
                      : "Tune RAM and vCPU with live host RAM & Swap guardrail feedback."}
                  </p>
                </div>

                <div>
                  <label className={LABEL_CLS}>
                    {isTh ? "ชื่อเซิร์ฟเวอร์ *" : "Server Name *"}
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={`${currentCatalog.name.split(" (")[0]} Squad`}
                    className={cn(INPUT_CLS, "h-11 text-sm font-semibold")}
                  />
                </div>

                {/* Sliders Grid */}
                <div className="grid gap-4 md:grid-cols-2">
                  {/* RAM Slider with Safe/Warn/Danger Zones */}
                  <div
                    className={cn(
                      "rounded-2xl border p-4",
                      ramZone === "danger"
                        ? "border-rose-500/45 bg-rose-500/[0.06]"
                        : ramZone === "warn"
                          ? "border-amber-500/45 bg-amber-500/[0.06]"
                          : "border-emerald-500/35 bg-emerald-500/[0.05]"
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100">
                        <HardDrive className="h-4 w-4 text-emerald-500" />
                        RAM Limit
                      </span>
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 font-mono text-xs font-bold",
                          ramZone === "danger"
                            ? "bg-rose-500/20 text-rose-700 dark:text-rose-300"
                            : ramZone === "warn"
                              ? "bg-amber-500/20 text-amber-700 dark:text-amber-300"
                              : "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                        )}
                      >
                        {formatGb(ramLimitMb)} GB ({ramLimitMb} MB)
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
                    <div className="mt-1 flex justify-between font-mono text-[10px] text-slate-500">
                      <span>0.5G</span>
                      <span>
                        {isTh ? "แนะนำ" : "Rec"} {formatGb(currentCatalog.recommendedRamMb)}G
                      </span>
                      <span>{formatGb(ramMaxSlider)}G</span>
                    </div>
                    <div className="mt-3 rounded-xl bg-white/75 px-3 py-2 font-mono text-[10px] text-slate-600 dark:bg-slate-900/70 dark:text-slate-300">
                      <div className="flex justify-between">
                        <span>{isTh ? "RAM โฮสต์ปัจจุบัน" : "Current Host Used"}</span>
                        <span>
                          {formatGb(hostBudget.hostUsedRamMb)} / {formatGb(hostBudget.hostRamMb)} GB
                        </span>
                      </div>
                      <div className="mt-0.5 flex justify-between">
                        <span>{isTh ? "โควตารวมหลังสร้าง" : "Total Reserved"}</span>
                        <span
                          className={cn(
                            projectedAllocatedMb > usableRamMbSafe && "font-bold text-amber-600 dark:text-amber-400"
                          )}
                        >
                          {formatGb(projectedAllocatedMb)} / {formatGb(hostBudget.usableRamMb)} GB
                        </span>
                      </div>
                      <div className="mt-0.5 flex justify-between">
                        <span>Swap</span>
                        <span className={cn(swapPct > 80 && "font-bold text-rose-600 dark:text-rose-400")}>
                          {hostBudget.swapTotalMb > 0
                            ? `${formatGb(hostBudget.swapUsedMb, 2)} / ${formatGb(hostBudget.swapTotalMb)} GB (${swapPct}%)`
                            : "—"}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* CPU Slider */}
                  <div
                    className={cn(
                      "rounded-2xl border p-4",
                      cpuZone === "danger"
                        ? "border-rose-500/45 bg-rose-500/[0.06]"
                        : cpuZone === "warn"
                          ? "border-amber-500/45 bg-amber-500/[0.06]"
                          : "border-indigo-500/35 bg-indigo-500/[0.05]"
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100">
                        <Cpu className="h-4 w-4 text-indigo-500" />
                        vCPU Limit
                      </span>
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 font-mono text-xs font-bold",
                          cpuZone === "danger"
                            ? "bg-rose-500/20 text-rose-700 dark:text-rose-300"
                            : cpuZone === "warn"
                              ? "bg-amber-500/20 text-amber-700 dark:text-amber-300"
                              : "bg-indigo-500/20 text-indigo-700 dark:text-indigo-300"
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
                            : "accent-indigo-500"
                      )}
                    />
                    <div className="mt-1 flex justify-between font-mono text-[10px] text-slate-500">
                      <span>0.5</span>
                      <span>
                        {isTh ? "แนะนำ" : "Rec"} {currentCatalog.defaultCpu} vCPU
                      </span>
                      <span>{cpuMaxSlider} vCPU</span>
                    </div>
                    <div className="mt-3 rounded-xl bg-white/75 px-3 py-2 text-[11px] leading-relaxed text-slate-600 dark:bg-slate-900/70 dark:text-slate-300">
                      {cpuZone === "danger"
                        ? isTh
                          ? "⚠ ใช้เกือบเต็มคอร์เครื่อง — อาจทำให้แอปอื่นบน CT 105 ช้าลงได้"
                          : "⚠ Uses nearly all host CPU cores — other apps may slow down."
                        : cpuZone === "warn"
                          ? isTh
                            ? "การใช้ CPU สูง เหมาะกับช่วงมีผู้เล่นเยอะ"
                            : "High CPU allocation — suitable for busy sessions."
                          : isTh
                            ? "✓ อยู่ในช่วงปลอดภัย สมดุลระหว่างความลื่นและความเสถียร"
                            : "✓ Safe zone — well balanced with host services."}
                    </div>
                  </div>
                </div>

                {/* Max Players, Auto-Sleep, Assigned Port */}
                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <label className={LABEL_CLS}>
                      {isTh ? "ผู้เล่นสูงสุด (2–64)" : "Max Players (2–64)"}
                    </label>
                    <input
                      type="number"
                      min={2}
                      max={64}
                      value={maxPlayers}
                      onChange={(e) => setMaxPlayers(e.target.value)}
                      className={cn(INPUT_CLS, "font-mono")}
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLS}>
                      {isTh ? "พักอัตโนมัติเมื่อว่าง (นาที)" : "Auto-Sleep Timeout (min)"}
                    </label>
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
                            "rounded-md px-2 py-0.5 font-mono text-[10px] font-semibold",
                            Number(idleTimeout) === m
                              ? "bg-indigo-600 text-white"
                              : "bg-slate-200/80 text-slate-600 hover:bg-slate-300 dark:bg-slate-800 dark:text-slate-300"
                          )}
                        >
                          {m}m
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className={LABEL_CLS}>
                      {isTh ? "พอร์ตที่ระบบจัดให้" : "Assigned Port"}
                    </label>
                    <div className="flex h-10 items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-xs font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                      <span>:{hostPort || currentCatalog.defaultPort}</span>
                      <span className="rounded bg-indigo-500/15 px-1.5 py-0.5 text-[10px] uppercase text-indigo-700 dark:text-indigo-300">
                        {currentCatalog.protocol}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Advanced Toggle (Port override, PUID/PGID, Backups) */}
                <div className="overflow-hidden rounded-2xl border border-slate-200/90 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setShowAdvancedResources((v) => !v)}
                    className="flex w-full items-center justify-between bg-slate-50/80 px-4 py-3 text-xs font-bold text-slate-700 transition hover:bg-slate-100 dark:bg-slate-900/50 dark:text-slate-200 dark:hover:bg-slate-900"
                  >
                    <span>
                      {isTh
                        ? "ตั้งค่าขั้นสูง (Port override, PUID/PGID, Backup)"
                        : "Advanced Settings (Port override, PUID/PGID, Backups)"}
                    </span>
                    <ChevronDown
                      className={cn(
                        "h-4 w-4 transition",
                        showAdvancedResources && "rotate-180"
                      )}
                    />
                  </button>
                  {showAdvancedResources ? (
                    <div className="grid gap-4 border-t border-slate-200/80 p-4 sm:grid-cols-2 lg:grid-cols-4 dark:border-slate-800">
                      <div>
                        <label className={LABEL_CLS}>
                          {isTh ? "กำหนดพอร์ตเอง" : "Host Port Override"}
                        </label>
                        <input
                          type="number"
                          min={1024}
                          max={65535}
                          value={hostPort}
                          onChange={(e) => setHostPort(e.target.value)}
                          className={cn(INPUT_CLS, "font-mono")}
                        />
                      </div>
                      <div>
                        <label className={LABEL_CLS}>PUID</label>
                        <input
                          type="number"
                          value={puid}
                          onChange={(e) => setPuid(e.target.value)}
                          className={cn(INPUT_CLS, "font-mono")}
                        />
                      </div>
                      <div>
                        <label className={LABEL_CLS}>PGID</label>
                        <input
                          type="number"
                          value={pgid}
                          onChange={(e) => setPgid(e.target.value)}
                          className={cn(INPUT_CLS, "font-mono")}
                        />
                      </div>
                      <div>
                        <label className={LABEL_CLS}>
                          {isTh ? "จำนวน Backup ที่เก็บ" : "Backups to Keep"}
                        </label>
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
                        <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                          <input
                            type="checkbox"
                            checked={autoBackup}
                            onChange={(e) => setAutoBackup(e.target.checked)}
                            className="rounded border-slate-300"
                          />
                          <span>{isTh ? "Auto-Backup รายวัน" : "Daily Auto-Backup"}</span>
                        </label>
                        <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                          <input
                            type="checkbox"
                            checked={autoUpdate}
                            onChange={(e) => setAutoUpdate(e.target.checked)}
                            className="rounded border-slate-300"
                          />
                          <span>{isTh ? "อัปเดต Image อัตโนมัติ" : "Auto-Update Image"}</span>
                        </label>
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>
            ) : null}

            {/* STEP 3: WORLD & MODS */}
            {step === 3 ? (
              <div className="space-y-5">
                <div>
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    {isTh ? "3. ตั้งค่าโลกและม็อด" : "3. World Settings & Mods"}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {isCoreKeeper
                      ? isTh
                        ? "ปรับค่าโลก Core Keeper และเลือกม็อดจาก mod.io ได้ในหน้าเดียว"
                        : "Configure your Core Keeper world and pick mods directly from mod.io."
                      : isTh
                        ? "ปรับค่าเกมเพลย์พื้นฐานและรายการม็อด"
                        : "Configure gameplay defaults and optional mods."}
                  </p>
                </div>

                {isCoreKeeper ? (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className={LABEL_CLS}>
                        {isTh ? "ชื่อโลก (WORLD_NAME)" : "World Name (WORLD_NAME)"}
                      </label>
                      <input
                        type="text"
                        value={getEnvKey("WORLD_NAME")}
                        onChange={(e) => setEnvKey("WORLD_NAME", e.target.value)}
                        placeholder="Core Keeper Server"
                        className={INPUT_CLS}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>
                        {isTh ? "World Seed (เฉพาะสร้างโลกใหม่)" : "World Seed (new world only)"}
                      </label>
                      <input
                        type="text"
                        value={getEnvKey("WORLD_SEED")}
                        onChange={(e) => setEnvKey("WORLD_SEED", e.target.value)}
                        placeholder={isTh ? "สุ่มอัตโนมัติ" : "Random"}
                        className={cn(INPUT_CLS, "font-mono")}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>
                        {isTh ? "ความยาก (WORLD_MODE)" : "Difficulty (WORLD_MODE)"}
                      </label>
                      <select
                        value={getEnvKey("WORLD_MODE") || "0"}
                        onChange={(e) => setEnvKey("WORLD_MODE", e.target.value)}
                        className={INPUT_CLS}
                      >
                        <option value="0">0 — Normal</option>
                        <option value="1">1 — Hard</option>
                        <option value="2">2 — Creative</option>
                        <option value="4">4 — Casual</option>
                      </select>
                    </div>
                    <div>
                      <label className={LABEL_CLS}>
                        {isTh ? "เทศกาล (SEASON)" : "Season Event (SEASON)"}
                      </label>
                      <select
                        value={getEnvKey("SEASON")}
                        onChange={(e) => setEnvKey("SEASON", e.target.value)}
                        className={INPUT_CLS}
                      >
                        <option value="">
                          {isTh ? "อัตโนมัติ (ตามวันที่จริง)" : "Auto (Real date)"}
                        </option>
                        <option value="0">0 — None</option>
                        <option value="1">1 — Easter</option>
                        <option value="2">2 — Halloween</option>
                        <option value="3">3 — Christmas</option>
                        <option value="4">4 — Valentine</option>
                        <option value="5">5 — Anniversary</option>
                        <option value="6">6 — Cherry Blossom</option>
                        <option value="7">7 — Lunar New Year</option>
                      </select>
                    </div>
                    <div>
                      <label className={LABEL_CLS}>
                        {isTh ? "สล็อตเซฟโลก (WORLD_INDEX)" : "World Slot (WORLD_INDEX)"}
                      </label>
                      <select
                        value={getEnvKey("WORLD_INDEX") || "0"}
                        onChange={(e) => setEnvKey("WORLD_INDEX", e.target.value)}
                        className={INPUT_CLS}
                      >
                        <option value="0">0 — Primary</option>
                        <option value="1">1 — Slot 1</option>
                        <option value="2">2 — Slot 2</option>
                      </select>
                    </div>
                    <div>
                      <label className={LABEL_CLS}>
                        {isTh ? "Game ID กำหนดเอง (ไม่บังคับ)" : "Custom Game ID (optional)"}
                      </label>
                      <input
                        type="text"
                        value={getEnvKey("GAME_ID")}
                        onChange={(e) => setEnvKey("GAME_ID", e.target.value)}
                        placeholder={isTh ? "สุ่มอัตโนมัติ (28 ตัวอักษร)" : "Auto-generated (28 chars)"}
                        className={cn(INPUT_CLS, "font-mono")}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className={LABEL_CLS}>
                        Discord Webhook URL (
                        {isTh ? "แจ้งเตือนสถานะ & Game ID อัตโนมัติ" : "optional"})
                      </label>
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
                    <div>
                      <label className={LABEL_CLS}>MOTD</label>
                      <input
                        type="text"
                        value={motd}
                        onChange={(e) => setMotd(e.target.value)}
                        placeholder="Welcome to Squad Deck"
                        className={INPUT_CLS}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>World Seed</label>
                      <input
                        type="text"
                        value={seed}
                        onChange={(e) => setSeed(e.target.value)}
                        placeholder="Random"
                        className={cn(INPUT_CLS, "font-mono")}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>{isTh ? "ความยาก" : "Difficulty"}</label>
                      <select
                        value={difficulty || "normal"}
                        onChange={(e) => setDifficulty(e.target.value)}
                        className={INPUT_CLS}
                      >
                        <option value="peaceful">Peaceful</option>
                        <option value="easy">Easy</option>
                        <option value="normal">Normal</option>
                        <option value="hard">Hard</option>
                      </select>
                    </div>
                    <div>
                      <label className={LABEL_CLS}>{isTh ? "โหมดเกม" : "Gamemode"}</label>
                      <select
                        value={gamemode || "survival"}
                        onChange={(e) => setGamemode(e.target.value)}
                        className={INPUT_CLS}
                      >
                        <option value="survival">Survival</option>
                        <option value="creative">Creative</option>
                        <option value="adventure">Adventure</option>
                      </select>
                    </div>
                    <div>
                      <label className={LABEL_CLS}>
                        {isTh ? "รหัสผ่านเซิร์ฟเวอร์ (ไม่บังคับ)" : "Server Password (optional)"}
                      </label>
                      <input
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={isEdit && editingServer?.hasPassword ? "••••••" : ""}
                        className={INPUT_CLS}
                      />
                      {isEdit && editingServer?.hasPassword ? (
                        <label className="mt-1 inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-slate-500">
                          <input
                            type="checkbox"
                            checked={clearPassword}
                            onChange={(e) => setClearPassword(e.target.checked)}
                          />
                          <span>{isTh ? "ล้างรหัสผ่านเดิม" : "Clear existing password"}</span>
                        </label>
                      ) : null}
                    </div>
                    <div>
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
                      <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                        <input
                          type="checkbox"
                          checked={pvp}
                          onChange={(e) => setPvp(e.target.checked)}
                          className="rounded border-slate-300"
                        />
                        <span>{isTh ? "เปิด PvP" : "Enable PvP"}</span>
                      </label>
                    </div>
                  </div>
                )}

                {/* Built-in mod.io Rich Picker for Core Keeper */}
                {isCoreKeeper ? (
                  <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/[0.05] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                        {isTh
                          ? "ติดตั้งม็อดอัตโนมัติ (mod.io Built-in Picker)"
                          : "Auto-Install Mods (mod.io Built-in Picker)"}
                      </span>
                      <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                        <input
                          type="checkbox"
                          checked={getEnvKey("MODS_ENABLED") === "true"}
                          onChange={(e) =>
                            setEnvKey("MODS_ENABLED", e.target.checked ? "true" : "")
                          }
                          className="rounded border-slate-300"
                        />
                        <span>MODS_ENABLED</span>
                      </label>
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                      {isTh ? (
                        <>
                          ระบบจำ API Key &amp; URL ในเบราว์เซอร์ให้อัตโนมัติ (localStorage) — ขอได้ที่{" "}
                          <a
                            href="https://mod.io/me/access"
                            target="_blank"
                            rel="noreferrer"
                            className="font-semibold text-emerald-700 underline dark:text-emerald-300"
                          >
                            mod.io/me/access
                          </a>
                        </>
                      ) : (
                        <>
                          Your mod.io API Key &amp; URL persist locally in your browser. Get them at{" "}
                          <a
                            href="https://mod.io/me/access"
                            target="_blank"
                            rel="noreferrer"
                            className="font-semibold text-emerald-700 underline dark:text-emerald-300"
                          >
                            mod.io/me/access
                          </a>
                          .
                        </>
                      )}
                    </p>

                    <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                      <div>
                        <label className={LABEL_CLS}>MODIO_API_KEY</label>
                        <input
                          type="password"
                          value={getEnvKey("MODIO_API_KEY")}
                          onChange={(e) => setEnvKey("MODIO_API_KEY", e.target.value)}
                          placeholder="mod.io API key"
                          className={cn(INPUT_CLS, "font-mono")}
                        />
                      </div>
                      <div>
                        <label className={LABEL_CLS}>MODIO_API_URL</label>
                        <input
                          type="text"
                          value={getEnvKey("MODIO_API_URL")}
                          onChange={(e) => setEnvKey("MODIO_API_URL", e.target.value)}
                          placeholder="https://u-xxxxx.modapi.io/v1"
                          className={cn(INPUT_CLS, "font-mono")}
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className={LABEL_CLS}>
                          {isTh
                            ? `รายชื่อม็อดที่เลือก (${selectedModioSlugs.length}) — คั่นด้วยลูกน้ำ`
                            : `Selected Mod IDs (${selectedModioSlugs.length}) — comma-separated`}
                        </label>
                        <input
                          type="text"
                          value={getEnvKey("MODS")}
                          onChange={(e) => setEnvKey("MODS", e.target.value)}
                          placeholder="core-lib,ck-qol:1.9.4"
                          className={cn(INPUT_CLS, "font-mono")}
                        />
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-2">
                      <div className="relative min-w-[160px] flex-1">
                        <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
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
                          placeholder={
                            isTh ? "ค้นหาม็อดบน mod.io..." : "Search mods on mod.io..."
                          }
                          className={cn(INPUT_CLS, "pl-9")}
                        />
                      </div>
                      <select
                        value={modioSort}
                        onChange={(e) => {
                          const next = e.target.value as
                            | "downloads"
                            | "rating"
                            | "updated"
                            | "newest";
                          setModioSort(next);
                          if (getEnvKey("MODIO_API_KEY")) void handleFetchModio(1, next);
                        }}
                        className={cn(INPUT_CLS, "w-40")}
                      >
                        <option value="downloads">{isTh ? "โหลดเยอะสุด" : "Most Downloaded"}</option>
                        <option value="rating">{isTh ? "เรตติ้งสูงสุด" : "Highest Rated"}</option>
                        <option value="updated">{isTh ? "อัปเดตล่าสุด" : "Recently Updated"}</option>
                        <option value="newest">{isTh ? "มาใหม่" : "Newest"}</option>
                      </select>
                      <button
                        type="button"
                        disabled={modioBusy || !getEnvKey("MODIO_API_KEY")}
                        onClick={() => void handleFetchModio(1, modioSort)}
                        className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-50"
                      >
                        {modioBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Search className="h-3.5 w-3.5" />
                        )}
                        <span>{isTh ? "ดึงม็อด" : "Fetch"}</span>
                      </button>
                    </div>

                    {modioError ? (
                      <p className="mt-2 text-[11px] text-rose-600 dark:text-rose-400">
                        {modioError}
                      </p>
                    ) : null}

                    {modioMods.length > 0 ? (
                      <>
                        <div className="mt-3 flex items-center justify-between text-[11px] text-slate-500">
                          <span className="font-mono">
                            {isTh
                              ? `หน้า ${modioPage}/${modioTotalPages} · ทั้งหมด ${modioTotal} ม็อด`
                              : `Page ${modioPage}/${modioTotalPages} · ${modioTotal} total`}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={modioBusy || modioPage <= 1}
                              onClick={() => void handleFetchModio(modioPage - 1, modioSort)}
                              className="rounded-lg border border-slate-300 px-2.5 py-1 text-[10px] font-semibold hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
                            >
                              {isTh ? "ก่อนหน้า" : "Prev"}
                            </button>
                            <button
                              type="button"
                              disabled={modioBusy || modioPage >= modioTotalPages}
                              onClick={() => void handleFetchModio(modioPage + 1, modioSort)}
                              className="rounded-lg border border-slate-300 px-2.5 py-1 text-[10px] font-semibold hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
                            >
                              {isTh ? "ถัดไป" : "Next"}
                            </button>
                          </div>
                        </div>

                        <div className="mt-2.5 grid max-h-72 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2">
                          {modioMods.map((m) => {
                            const activeSlugs = getEnvKey("MODS")
                              .split(",")
                              .map((x) => x.trim().split(":")[0]);
                            const selected = activeSlugs.includes(m.slug);
                            const coreLibMissing =
                              m.needsCoreLib && !activeSlugs.includes("core-lib");
                            return (
                              <div
                                key={m.id}
                                className={cn(
                                  "flex flex-col overflow-hidden rounded-xl border transition",
                                  selected
                                    ? "border-emerald-500 bg-emerald-500/10"
                                    : "border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-950"
                                )}
                              >
                                <div className="flex gap-2.5 p-2.5">
                                  {m.image ? (
                                    <img
                                      src={m.image}
                                      alt={m.name}
                                      className="h-14 w-20 shrink-0 rounded-lg bg-slate-900 object-cover"
                                      loading="lazy"
                                    />
                                  ) : (
                                    <div className="h-14 w-20 shrink-0 rounded-lg bg-slate-200 dark:bg-slate-800" />
                                  )}
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-start justify-between gap-1.5">
                                      <a
                                        href={m.url}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="truncate text-xs font-bold text-slate-900 hover:underline dark:text-white"
                                      >
                                        {m.name}
                                      </a>
                                      <button
                                        type="button"
                                        onClick={() => toggleModioSlug(m.slug)}
                                        className={cn(
                                          "shrink-0 rounded-md px-2 py-0.5 font-mono text-[10px] font-bold transition",
                                          selected
                                            ? "bg-emerald-500 text-slate-950"
                                            : "bg-slate-900 text-white hover:bg-emerald-600 dark:bg-white dark:text-slate-950"
                                        )}
                                      >
                                        {selected ? (isTh ? "เพิ่มแล้ว" : "Added") : "+ Add"}
                                      </button>
                                    </div>
                                    <div className="mt-0.5 line-clamp-2 text-[10px] text-slate-500 dark:text-slate-400">
                                      {m.summary || m.slug}
                                    </div>
                                    <div className="mt-1 flex flex-wrap items-center gap-1 font-mono text-[10px] text-slate-400">
                                      <span>v{m.version}</span>
                                      <span>· {m.downloads.toLocaleString()} dl</span>
                                      {m.ratingPct !== null ? <span>· {m.ratingPct}%</span> : null}
                                    </div>
                                  </div>
                                </div>
                                {m.hasDependencies || coreLibMissing || m.maybeClientOnly ? (
                                  <div className="flex flex-wrap gap-1 border-t border-slate-200/70 bg-slate-50/70 px-2.5 py-1.5 text-[10px] dark:border-slate-800 dark:bg-slate-900/60">
                                    {coreLibMissing ? (
                                      <button
                                        type="button"
                                        onClick={() => toggleModioSlug("core-lib")}
                                        className="rounded bg-amber-500/20 px-1.5 py-0.5 font-semibold text-amber-800 hover:bg-amber-500/30 dark:text-amber-300"
                                      >
                                        {isTh
                                          ? "⚠ ต้องลง core-lib ก่อน (+คลิกเพิ่ม)"
                                          : "⚠ Needs core-lib (+Add)"}
                                      </button>
                                    ) : m.hasDependencies ? (
                                      <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-semibold text-amber-700 dark:text-amber-300">
                                        {isTh ? "⚠ มีม็อดที่ต้องลงคู่กัน" : "⚠ Has dependencies"}
                                      </span>
                                    ) : null}
                                    {m.maybeClientOnly ? (
                                      <span className="rounded bg-rose-500/15 px-1.5 py-0.5 font-semibold text-rose-700 dark:text-rose-300">
                                        {isTh
                                          ? "อาจเป็น Client-Only (ระวัง crash)"
                                          : "May be Client-Only"}
                                      </span>
                                    ) : null}
                                  </div>
                                ) : null}
                              </div>
                            );
                          })}
                        </div>
                      </>
                    ) : null}
                  </div>
                ) : currentCatalog.supportsMods ? (
                  <div>
                    <label className={LABEL_CLS}>
                      {isTh ? "รายการม็อด (คั่นด้วยลูกน้ำ)" : "Mods (comma-separated)"}
                    </label>
                    <input
                      type="text"
                      value={modsText}
                      onChange={(e) => setModsText(e.target.value)}
                      placeholder={currentCatalog.modHint || ""}
                      className={cn(INPUT_CLS, "font-mono")}
                    />
                  </div>
                ) : null}

                {/* Advanced Toggle: Custom Env + Display Addresses */}
                <div className="overflow-hidden rounded-2xl border border-slate-200/90 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setShowAdvancedEnv((v) => !v)}
                    className="flex w-full items-center justify-between bg-slate-50/80 px-4 py-3 text-xs font-bold text-slate-700 transition hover:bg-slate-100 dark:bg-slate-900/50 dark:text-slate-200 dark:hover:bg-slate-900"
                  >
                    <span>
                      {isTh
                        ? "ตั้งค่าขั้นสูง (Custom Env, ที่อยู่ Public / LAN, Mod Pack URL)"
                        : "Advanced (Custom Env, Public / LAN Display, Mod Pack URL)"}
                    </span>
                    <ChevronDown
                      className={cn("h-4 w-4 transition", showAdvancedEnv && "rotate-180")}
                    />
                  </button>
                  {showAdvancedEnv ? (
                    <div className="space-y-4 border-t border-slate-200/80 p-4 dark:border-slate-800">
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                          <label className={LABEL_CLS}>
                            Public / playit.gg Address ({isTh ? "สำหรับแสดงใน /status" : "optional"})
                          </label>
                          <input
                            type="text"
                            value={publicAddr}
                            onChange={(e) => setPublicAddr(e.target.value)}
                            placeholder="xxx.gl.at.ply.gg:12345"
                            className={cn(INPUT_CLS, "font-mono")}
                          />
                        </div>
                        <div>
                          <label className={LABEL_CLS}>LAN IP</label>
                          <input
                            type="text"
                            value={lanIp}
                            onChange={(e) => setLanIp(e.target.value)}
                            placeholder="192.168.1.55"
                            className={cn(INPUT_CLS, "font-mono")}
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className={LABEL_CLS}>
                            {isTh ? "ลิงก์ Mod Pack สำหรับเพื่อน (ถ้ามี)" : "Join Mod Pack URL (optional)"}
                          </label>
                          <input
                            type="url"
                            value={joinPackUrl}
                            onChange={(e) => setJoinPackUrl(e.target.value)}
                            placeholder="https://..."
                            className={cn(INPUT_CLS, "font-mono")}
                          />
                        </div>
                      </div>
                      <div>
                        <label className={LABEL_CLS}>
                          Custom Environment Variables (KEY=VALUE)
                        </label>
                        <textarea
                          rows={5}
                          value={customEnvText}
                          onChange={(e) => setCustomEnvText(e.target.value)}
                          placeholder={"WORLD_NAME=My Core Keeper\nWORLD_MODE=0"}
                          className="w-full rounded-xl border border-slate-200 bg-white p-3 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                        />
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>
            ) : null}

            {/* STEP 4: REVIEW & DEPLOY */}
            {step === 4 ? (
              <div className="space-y-5">
                <div>
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    {isEdit
                      ? isTh
                        ? "4. ตรวจสอบการเปลี่ยนแปลง"
                        : "4. Review Changes"
                      : isTh
                        ? "4. ตรวจสอบและเริ่มสร้างเซิร์ฟเวอร์"
                        : "4. Review & Deploy"}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {isEdit
                      ? isTh
                        ? "กดบันทึกการตั้งค่าเพื่ออัปเดตเซิร์ฟเวอร์"
                        : "Confirm your configuration and save changes."
                      : isTh
                        ? "ตรวจสอบสเปกและผลกระทบ RAM ก่อนกดสร้างคอนเทนเนอร์"
                        : "Verify your configuration and host RAM impact before deploying."}
                  </p>
                </div>

                {/* Spec Summary Card */}
                <div className="rounded-2xl border border-slate-200/90 bg-slate-50/75 p-4 dark:border-slate-800 dark:bg-slate-900/60">
                  <div className="grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-3">
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        {isTh ? "ชื่อเซิร์ฟเวอร์" : "Server Name"}
                      </div>
                      <div className="mt-0.5 font-display text-sm font-bold text-slate-900 dark:text-white">
                        {name || "—"}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        {isTh ? "เกม / Flavor" : "Game / Flavor"}
                      </div>
                      <div className="mt-0.5 font-semibold text-slate-800 dark:text-slate-100">
                        {currentCatalog.name} ({flavor})
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Docker Tag
                      </div>
                      <div className="mt-0.5 font-mono font-bold text-indigo-600 dark:text-indigo-300">
                        {version || "latest"}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        RAM / vCPU
                      </div>
                      <div className="mt-0.5 font-mono font-bold text-slate-900 dark:text-white">
                        {formatGb(ramLimitMb)} GB · {cpuLimit} vCPU
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        {isTh ? "พอร์ต / ผู้เล่นสูงสุด" : "Port / Max Players"}
                      </div>
                      <div className="mt-0.5 font-mono font-semibold text-slate-800 dark:text-slate-100">
                        :{hostPort || currentCatalog.defaultPort} ({currentCatalog.protocol}) ·{" "}
                        {maxPlayers}p
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        {isTh ? "Auto-Sleep & Backup" : "Auto-Sleep & Backup"}
                      </div>
                      <div className="mt-0.5 font-mono font-semibold text-slate-800 dark:text-slate-100">
                        {idleTimeout}m ·{" "}
                        {autoBackup
                          ? isTh
                            ? `เก็บ ${backupKeep} ไฟล์`
                            : `Keep ${backupKeep}`
                          : "Off"}
                      </div>
                    </div>
                    {isCoreKeeper && getEnvKey("WORLD_NAME") ? (
                      <div>
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                          World Name
                        </div>
                        <div className="mt-0.5 font-semibold text-slate-800 dark:text-slate-100">
                          {getEnvKey("WORLD_NAME")}
                        </div>
                      </div>
                    ) : null}
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Mods
                      </div>
                      <div className="mt-0.5 font-mono font-semibold text-slate-800 dark:text-slate-100">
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
                    "rounded-2xl border p-4",
                    ramZone === "danger"
                      ? "border-rose-500/45 bg-rose-500/[0.07]"
                      : ramZone === "warn"
                        ? "border-amber-500/45 bg-amber-500/[0.07]"
                        : "border-emerald-500/35 bg-emerald-500/[0.06]"
                  )}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
                    <span className="inline-flex items-center gap-1.5 text-slate-800 dark:text-slate-100">
                      <Info className="h-4 w-4 text-indigo-500" />
                      {isTh ? "ผลกระทบต่อ RAM เครื่องโฮสต์" : "Host RAM Impact Preview"}
                    </span>
                    <span
                      className={cn(
                        "font-mono",
                        ramZone === "danger"
                          ? "text-rose-600 dark:text-rose-300"
                          : ramZone === "warn"
                            ? "text-amber-600 dark:text-amber-300"
                            : "text-emerald-600 dark:text-emerald-300"
                      )}
                    >
                      {formatGb(hostBudget.hostUsedRamMb)}G → ~{formatGb(projectedRunningEstMb)}G /{" "}
                      {formatGb(hostBudget.hostRamMb)}G
                    </span>
                  </div>
                  <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-200/90 dark:bg-slate-800">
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
                  <p className="mt-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                    {ramZone === "danger"
                      ? isTh
                        ? "⚠ ใกล้เต็มความจุ RAM เครื่องแล้ว แนะนำลด RAM limit หรือปิดเซิร์ฟเวอร์อื่นก่อนเปิด"
                        : "⚠ Near host RAM capacity — consider lowering RAM limit or stopping an idle server."
                      : ramZone === "warn"
                        ? isTh
                          ? "โควตาที่จองรวมเกิน usable RAM แต่ยังเปิดเล่นได้หากไม่เปิดทุกเซิร์ฟเวอร์พร้อมกัน"
                          : "Reserved limits exceed usable RAM, though fine if not all servers run simultaneously."
                        : isTh
                          ? "✓ ปลอดภัย มี RAM เหลือเพียงพอสำหรับ OS และบริการอื่น ๆ"
                          : "✓ Healthy headroom remaining for OS and other services."}
                  </p>
                </div>

                {/* Start Immediately Toggle */}
                {!isEdit && !deployResult?.ok ? (
                  <label className="flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-indigo-500/35 bg-indigo-500/[0.06] px-4 py-3.5 transition hover:bg-indigo-500/10">
                    <div className="flex items-center gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-500/20 text-indigo-600 dark:text-indigo-300">
                        <Play className="h-4 w-4" />
                      </span>
                      <div>
                        <div className="text-xs font-bold text-slate-900 dark:text-white">
                          {isTh ? "เปิดเซิร์ฟเวอร์ทันทีหลังสร้าง" : "Start server immediately"}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {isTh
                            ? "ระบบจะสร้างคอนเทนเนอร์และสั่งบูตให้พร้อมจอยทันที"
                            : "Create the container and start booting it right away."}
                        </div>
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={autoStart}
                      onChange={(e) => setAutoStart(e.target.checked)}
                      className="h-5 w-5 rounded border-slate-300 accent-indigo-600"
                    />
                  </label>
                ) : null}

                {/* Live Provisioning Checklist */}
                {!isEdit && (deploying || deployResult) ? (
                  <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-950/70">
                    <div className="mb-3 flex items-center justify-between">
                      <span className="font-display text-xs font-bold uppercase tracking-wider text-slate-500">
                        {isTh ? "สถานะการสร้างเซิร์ฟเวอร์" : "Live Provisioning Checklist"}
                      </span>
                      {deployResult?.ok ? (
                        <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-mono text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                          {isTh ? "เสร็จสมบูรณ์" : "Complete"}
                        </span>
                      ) : deploying ? (
                        <span className="font-mono text-[10px] text-indigo-500">
                          {isTh ? "กำลังดำเนินการ..." : "Running..."}
                        </span>
                      ) : null}
                    </div>
                    <div className="space-y-2.5">
                      {checklist.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-center gap-3 rounded-xl bg-slate-50 px-3 py-2 text-xs dark:bg-slate-900/70"
                        >
                          {item.status === "done" ? (
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                          ) : item.status === "active" ? (
                            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-indigo-500" />
                          ) : item.status === "error" ? (
                            <XCircle className="h-4 w-4 shrink-0 text-rose-500" />
                          ) : (
                            <span className="h-4 w-4 shrink-0 rounded-full border-2 border-slate-300 dark:border-slate-700" />
                          )}
                          <span
                            className={cn(
                              "font-semibold",
                              item.status === "done"
                                ? "text-emerald-700 dark:text-emerald-300"
                                : item.status === "error"
                                  ? "text-rose-600 dark:text-rose-400"
                                  : item.status === "skipped"
                                    ? "text-slate-400"
                                    : "text-slate-700 dark:text-slate-200"
                            )}
                          >
                            {isTh ? checklistLabels[item.id].th : checklistLabels[item.id].en}
                          </span>
                          {item.detail ? (
                            <span className="ml-auto truncate font-mono text-[10px] text-slate-500 dark:text-slate-400">
                              {item.detail}
                            </span>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>

        {/* Fixed Modal Footer */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-t border-slate-200/80 bg-slate-50/60 px-5 py-3.5 sm:px-6 dark:border-slate-800 dark:bg-slate-950/60">
          <button
            type="button"
            disabled={deploying}
            onClick={step === 1 || isEdit || deployResult?.ok ? onClose : goToPrev}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            {step === 1 || isEdit || deployResult?.ok ? (
              <span>{deployResult?.ok ? (isTh ? "ปิดหน้าต่าง" : "Close") : isTh ? "ยกเลิก" : "Cancel"}</span>
            ) : (
              <>
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>{isTh ? "ย้อนกลับ" : "Back"}</span>
              </>
            )}
          </button>

          <div className="flex items-center gap-2">
            {deployResult?.ok ? (
              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-emerald-500 px-5 text-xs font-bold text-slate-950 transition hover:bg-emerald-400"
              >
                <Check className="h-4 w-4" />
                <span>{isTh ? "เสร็จสิ้น & ดูแดชบอร์ด" : "Done & View Dashboard"}</span>
              </button>
            ) : isEdit ? (
              <button
                type="submit"
                disabled={submitting || !name.trim()}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-indigo-600 px-5 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-50"
              >
                {submitting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Save className="h-3.5 w-3.5" />
                )}
                <span>
                  {submitting
                    ? isTh
                      ? "กำลังบันทึก..."
                      : "Saving..."
                    : isTh
                      ? "บันทึกการตั้งค่า"
                      : "Save Changes"}
                </span>
              </button>
            ) : step < 4 ? (
              <button
                type="button"
                onClick={goToNext}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-indigo-600 px-5 text-xs font-semibold text-white transition hover:bg-indigo-500"
              >
                <span>{isTh ? "ถัดไป" : "Next Step"}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={deploying || submitting || !name.trim()}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-emerald-500 px-5 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
              >
                {deploying || submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Rocket className="h-4 w-4" />
                )}
                <span>
                  {deploying || submitting
                    ? isTh
                      ? "กำลังสร้าง..."
                      : "Deploying..."
                    : deployResult?.error
                      ? isTh
                        ? "ลองสร้างอีกครั้ง"
                        : "Retry Deploy"
                      : isTh
                        ? "สร้าง & เปิดใช้งาน"
                        : "Deploy Server"}
                </span>
              </button>
            )}
          </div>
        </div>
      </form>
    </div>
  );
}
