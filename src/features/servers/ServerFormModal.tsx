"use client";

import React, { useEffect, useState } from "react";
import { ExternalLink, Save, Search, X } from "lucide-react";
import { CustomSelect } from "@/components/ui/CustomSelect";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { CatalogEntry, HostedServerItem } from "./types";

type FormTab = "general" | "world" | "mods" | "network";

interface CkModHit {
  id: string;
  name: string;
  owner: string;
  version: string;
  description: string;
  downloads: number;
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
  tailscaleIp?: string;
  publicAddr: string;
}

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

interface ServerFormModalProps {
  catalog: CatalogEntry[];
  editingServer: HostedServerItem | null;
  initialCatalogId: string;
  submitting: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (values: ServerFormValues) => Promise<void>;
}

const INPUT_CLS =
  "h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:placeholder:text-slate-500";
const LABEL_CLS = "mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300";

export function ServerFormModal({
  catalog,
  editingServer,
  initialCatalogId,
  submitting,
  error,
  onClose,
  onSubmit,
}: ServerFormModalProps) {
  const { lang } = useI18n();
  const isTh = lang === "th";

  const initialEntry =
    catalog.find((c) => c.id === (editingServer?.catalogId ?? initialCatalogId)) ?? catalog[0];

  const [tab, setTab] = useState<FormTab>("general");
  const [selectedCatalogId, setSelectedCatalogId] = useState(initialEntry.id);
  const currentCatalog = catalog.find((c) => c.id === selectedCatalogId) ?? initialEntry;
  const isCoreKeeper = currentCatalog.id === "core-keeper";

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
    String(editingServer?.ramLimitMb ?? initialEntry.recommendedRamMb)
  );
  const [cpuLimit, setCpuLimit] = useState(
    String(editingServer?.cpuLimit ?? initialEntry.defaultCpu)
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
  const [autoStart, setAutoStart] = useState(cfg.autoStart === "true");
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
  const [lanIp, setLanIp] = useState(editingServer?.lanIp ?? "");
  const [tailscaleIp, setTailscaleIp] = useState(editingServer?.tailscaleIp ?? "");
  const [publicAddr, setPublicAddr] = useState(editingServer?.publicAddr ?? "");

  // Live Docker Hub tags (shown ONLY inside General tab)
  const [liveTags, setLiveTags] = useState<string[]>([]);
  const [liveTagSource, setLiveTagSource] = useState<string>("presets");
  const [loadingTags, setLoadingTags] = useState(false);

  // Core Keeper Thunderstore live mods browser
  const [ckModQuery, setCkModQuery] = useState("");
  const [ckMods, setCkMods] = useState<CkModHit[]>([]);
  const [ckModsLoading, setCkModsLoading] = useState(false);
  const [modioQuery, setModioQuery] = useState("");
  const [modioSort, setModioSort] = useState<"downloads" | "rating" | "updated" | "newest">("downloads");
  const [modioPage, setModioPage] = useState(1);
  const [modioTotalPages, setModioTotalPages] = useState(1);
  const [modioMods, setModioMods] = useState<Array<{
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
  }>>([]);
  const [modioBusy, setModioBusy] = useState(false);
  const [modioError, setModioError] = useState<string | null>(null);
  const [modioTotal, setModioTotal] = useState(0);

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

  useEffect(() => {
    let active = true;
    setLoadingTags(true);
    fetch(`/api/servers/catalog/info?id=${encodeURIComponent(selectedCatalogId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!active || !d) return;
        if (Array.isArray(d.tags) && d.tags.length > 0) setLiveTags(d.tags);
        if (d.source) setLiveTagSource(d.source);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingTags(false);
      });
    return () => {
      active = false;
    };
  }, [selectedCatalogId]);

  const loadCkMods = async (query = "") => {
    setCkModsLoading(true);
    try {
      const r = await fetch(`/api/servers/mods/core-keeper?q=${encodeURIComponent(query)}`);
      if (!r.ok) return;
      const d = await r.json();
      if (Array.isArray(d.mods)) setCkMods(d.mods);
    } finally {
      setCkModsLoading(false);
    }
  };

  useEffect(() => {
    if (isCoreKeeper && tab === "mods" && ckMods.length === 0) {
      void loadCkMods("");
    }
  }, [isCoreKeeper, tab, ckMods.length]);

  const getEnvKey = (key: string): string => parseCustomEnvLines(customEnvText)[key] || "";
  useEffect(() => {
    if (!isCoreKeeper) return;
    try {
      const savedUrl = localStorage.getItem("squad-deck-modio-url");
      if (savedUrl && !parseCustomEnvLines(customEnvText).MODIO_API_URL) {
        setCustomEnvText((prev) => {
          const obj = parseCustomEnvLines(prev);
          obj.MODIO_API_URL = savedUrl;
          return Object.entries(obj).map(([k, v]) => `${k}=${v}`).join("\n");
        });
      }
    } catch {}
  }, [isCoreKeeper]);

  const setEnvKey = (key: string, value: string) => {
    if (key === "MODIO_API_URL" && value.trim()) {
      try { localStorage.setItem("squad-deck-modio-url", value.trim()); } catch {}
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

  const applyCatalog = (entry: CatalogEntry) => {
    setSelectedCatalogId(entry.id);
    setName(`${entry.name.split(" (")[0]} Squad`);
    setFlavor(entry.flavors[0]?.id || "default");
    setVersion(entry.flavors[0]?.defaultVersion || "latest");
    setRamLimitMb(String(entry.recommendedRamMb));
    setCpuLimit(String(entry.defaultCpu));
    setHostPort(String(entry.suggestedPort ?? entry.defaultPort));
    setMaxPlayers(String(entry.defaultMaxPlayers));
    setCkMods([]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const mods = modsText
      .split(/[,\n]/)
      .map((s) => s.trim())
      .filter(Boolean);

    await onSubmit({
      catalogId: selectedCatalogId,
      name: name.trim(),
      flavor,
      version: version.trim() || "latest",
      ramLimitMb: Number(ramLimitMb) || currentCatalog.recommendedRamMb,
      cpuLimit: Number(cpuLimit) || currentCatalog.defaultCpu,
      hostPort: Number(hostPort) || undefined,
      idleTimeoutMinutes: Number(idleTimeout) || 15,
      maxPlayers: Number(maxPlayers) || currentCatalog.defaultMaxPlayers,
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
      backupKeep: Number(backupKeep) || 5,
      puid: Number(puid) || 1000,
      pgid: Number(pgid) || 1000,
      joinPackUrl: joinPackUrl.trim(),
      mods,
      customEnv: parseCustomEnvLines(customEnvText),
      lanIp: lanIp.trim() || undefined,
      tailscaleIp: tailscaleIp.trim() || undefined,
      publicAddr: publicAddr.trim(),
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm"
    >
      {/* Wrapper keeps the main modal DEAD-CENTER; Tips panel floats outside on the RIGHT */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative flex w-full max-w-2xl items-start justify-center"
      >
        <form
          onSubmit={handleSubmit}
          className="flex h-[540px] max-h-[84vh] w-full flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-2xl dark:border-slate-800 dark:bg-[#0c111d]"
        >
          {/* Fixed Header */}
          <div className="flex shrink-0 items-center justify-between border-b border-slate-200/80 px-6 py-4 dark:border-slate-800">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {editingServer
                  ? `${isTh ? "ตั้งค่า" : "Configure"} — ${editingServer.name}`
                  : isTh
                    ? "สร้างเซิร์ฟเวอร์เกม"
                    : "Create Game Server"}
              </h2>
              <p className="mt-0.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                {currentCatalog.image}
              </p>
            </div>
            <button
              type="button"
              aria-label="Close modal"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Fixed Tabs */}
          <div className="shrink-0 border-b border-slate-200/80 px-6 py-2.5 dark:border-slate-800">
            <div className="inline-flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1 text-xs font-semibold dark:bg-slate-900">
              {(
                [
                  { id: "general", label: isTh ? "ทั่วไป" : "General" },
                  {
                    id: "world",
                    label: isCoreKeeper
                      ? isTh
                        ? "โลก & Backup"
                        : "World & Backups"
                      : isTh
                        ? "เกมเพลย์ & Backup"
                        : "Gameplay & Backups",
                  },
                  { id: "mods", label: isTh ? "ม็อด & Env" : "Mods & Env" },
                  { id: "network", label: isTh ? "เครือข่าย" : "Network" },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={cn(
                    "rounded-lg px-3.5 py-1.5 transition",
                    tab === t.id
                      ? "bg-white text-indigo-600 shadow-xs dark:bg-slate-800 dark:text-indigo-300"
                      : "text-slate-600 hover:bg-white/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/70 dark:hover:text-white"
                  )}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* Scrollable Body (fixed modal height prevents jumping!) */}
          <div className="flex-1 overflow-y-auto px-6 py-5">
            {error ? (
              <div className="mb-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300">
                {error}
              </div>
            ) : null}

            {/* TAB 1: GENERAL */}
            {tab === "general" ? (
              <div className="space-y-5">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className={LABEL_CLS}>
                      {isTh ? "เกม / เทมเพลต" : "Game Template"}
                    </label>
                    {editingServer ? (
                      <div className={cn(INPUT_CLS, "flex items-center bg-slate-50 text-slate-500 dark:bg-slate-900")}>
                        {currentCatalog.name}
                      </div>
                    ) : (
                      <select
                        value={selectedCatalogId}
                        onChange={(e) => {
                          const found = catalog.find((c) => c.id === e.target.value);
                          if (found) applyCatalog(found);
                        }}
                        className={INPUT_CLS}
                      >
                        {catalog.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                  <div>
                    <label className={LABEL_CLS}>
                      {isTh ? "ชื่อเซิร์ฟเวอร์" : "Server Name"}
                    </label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder={`${currentCatalog.name.split(" (")[0]} Squad`}
                      className={INPUT_CLS}
                    />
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
                  <div>
                    <label className={LABEL_CLS}>
                      {isTh ? "พอร์ตเกม (Host Port)" : "Game Port (Host)"}
                    </label>
                    <input
                      type="number"
                      value={hostPort}
                      onChange={(e) => setHostPort(e.target.value)}
                      placeholder={String(currentCatalog.defaultPort)}
                      className={cn(INPUT_CLS, "font-mono")}
                    />
                  </div>
                </div>

                {/* Live Docker Hub Tag Pills (General Tab ONLY) */}
                <div className="rounded-xl border border-slate-200/90 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-900/50">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                      {liveTagSource === "dockerhub"
                        ? isTh
                          ? "เวอร์ชันจาก Docker Hub (คลิกเลือก)"
                          : "Live Docker Hub Tags (click to select)"
                        : isTh
                          ? "เวอร์ชันแนะนำ"
                          : "Preset Versions"}
                    </span>
                    <span className="font-mono text-[10px] text-slate-500">
                      {loadingTags
                        ? isTh
                          ? "กำลังดึง..."
                          : "Fetching..."
                        : `${liveTags.length} tags`}
                    </span>
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {liveTags.slice(0, 10).map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => setVersion(tag)}
                        className={cn(
                          "rounded-md border px-2.5 py-1 font-mono text-[11px] font-semibold transition",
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

                {/* Resources */}
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                  <div>
                    <label className={LABEL_CLS}>RAM (MB)</label>
                    <input
                      type="number"
                      step={512}
                      min={512}
                      value={ramLimitMb}
                      onChange={(e) => setRamLimitMb(e.target.value)}
                      placeholder={String(currentCatalog.recommendedRamMb)}
                      className={cn(INPUT_CLS, "font-mono")}
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLS}>vCPU</label>
                    <input
                      type="number"
                      step={0.5}
                      min={0.5}
                      value={cpuLimit}
                      onChange={(e) => setCpuLimit(e.target.value)}
                      placeholder={String(currentCatalog.defaultCpu)}
                      className={cn(INPUT_CLS, "font-mono")}
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLS}>
                      {isTh ? "ผู้เล่นสูงสุด" : "Max Players"}
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={maxPlayers}
                      onChange={(e) => setMaxPlayers(e.target.value)}
                      placeholder={String(currentCatalog.defaultMaxPlayers)}
                      className={cn(INPUT_CLS, "font-mono")}
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLS}>
                      {isTh ? "ปิดเมื่อว่าง (นาที)" : "Auto-Sleep (min)"}
                    </label>
                    <input
                      type="number"
                      min={5}
                      max={1440}
                      value={idleTimeout}
                      onChange={(e) => setIdleTimeout(e.target.value)}
                      placeholder="15"
                      className={cn(INPUT_CLS, "font-mono")}
                    />
                  </div>
                </div>
              </div>
            ) : null}

            {/* TAB 2: WORLD / GAMEPLAY & BACKUPS (no duplicates with General!) */}
            {tab === "world" ? (
              <div className="space-y-5">
                {isCoreKeeper ? (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
                        {isTh ? "World Seed (เฉพาะโลกใหม่)" : "World Seed (new world only)"}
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
                        <option value="">{isTh ? "อัตโนมัติ (ตามวันที่จริง)" : "Auto (Real date)"}</option>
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
                        {isTh ? "Game ID เอง (ไม่บังคับ)" : "Custom Game ID (optional)"}
                      </label>
                      <input
                        type="text"
                        value={getEnvKey("GAME_ID")}
                        onChange={(e) => setEnvKey("GAME_ID", e.target.value)}
                        placeholder={isTh ? "สุ่มอัตโนมัติ (28 ตัว)" : "Auto-generated (28 chars)"}
                        className={cn(INPUT_CLS, "font-mono")}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className={LABEL_CLS}>
                        Discord Webhook URL ({isTh ? "แจ้งเตือนสถานะ/Game ID" : "optional"})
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
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
                      <label className={LABEL_CLS}>{isTh ? "World Seed" : "World Seed"}</label>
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
                      <input
                        type="text"
                        value={difficulty}
                        onChange={(e) => setDifficulty(e.target.value)}
                        placeholder="normal"
                        className={INPUT_CLS}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>{isTh ? "โหมดเกม" : "Gamemode"}</label>
                      <input
                        type="text"
                        value={gamemode}
                        onChange={(e) => setGamemode(e.target.value)}
                        placeholder="survival"
                        className={INPUT_CLS}
                      />
                    </div>
                  </div>
                )}

                <div className="border-t border-slate-200/80 pt-4 dark:border-slate-800">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label className={LABEL_CLS}>
                        {isTh ? "จำนวนไฟล์ Backup ที่เก็บไว้" : "Backups to Keep"}
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={30}
                        value={backupKeep}
                        onChange={(e) => setBackupKeep(e.target.value)}
                        placeholder="5"
                        className={cn(INPUT_CLS, "font-mono")}
                      />
                    </div>
                    <div className="flex flex-col justify-end gap-2 pb-1">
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
                          checked={autoStart}
                          onChange={(e) => setAutoStart(e.target.checked)}
                          className="rounded border-slate-300"
                        />
                        <span>{isTh ? "เปิดอัตโนมัติพร้อม Docker" : "Auto-start with Docker"}</span>
                      </label>
                    </div>
                  </div>
                </div>
              </div>
            ) : null}

            {/* TAB 3: MODS & ENV */}
            {tab === "mods" ? (
              <div className="space-y-4">
                {isCoreKeeper ? (
                  <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/[0.05] p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                        {isTh ? "ติดตั้งม็อดอัตโนมัติ (mod.io Built-in)" : "Auto-Install Mods (mod.io Built-in)"}
                      </span>
                      <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                        <input
                          type="checkbox"
                          checked={getEnvKey("MODS_ENABLED") === "true"}
                          onChange={(e) => setEnvKey("MODS_ENABLED", e.target.checked ? "true" : "")}
                          className="rounded border-slate-300"
                        />
                        <span>MODS_ENABLED</span>
                      </label>
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                      {isTh ? (
                        <>
                          Image <code className="font-mono">escaping/core-keeper-dedicated</code> รองรับลงม็อดจาก{" "}
                          <a href="https://mod.io/g/corekeeper" target="_blank" rel="noreferrer" className="underline text-emerald-700 dark:text-emerald-300">mod.io</a>{" "}
                          อัตโนมัติตอนเปิดเซิร์ฟ — ขอ API Key/URL ได้ที่{" "}
                          <a href="https://mod.io/me/access" target="_blank" rel="noreferrer" className="underline text-emerald-700 dark:text-emerald-300">mod.io/me/access</a>
                        </>
                      ) : (
                        <>
                          Automatically installs mods from{" "}
                          <a href="https://mod.io/g/corekeeper" target="_blank" rel="noreferrer" className="underline text-emerald-700 dark:text-emerald-300">mod.io</a>{" "}
                          on container startup. Get your API Key &amp; URL at{" "}
                          <a href="https://mod.io/me/access" target="_blank" rel="noreferrer" className="underline text-emerald-700 dark:text-emerald-300">mod.io/me/access</a>.
                        </>
                      )}
                    </p>
                    <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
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
                          {isTh ? "รายชื่อม็อด (MODS — คั่นด้วยลูกน้ำ เช่น core-lib,ck-qol)" : "Mod IDs (MODS — comma-separated)"}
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
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      <input
                        type="text"
                        value={modioQuery}
                        onChange={(e) => setModioQuery(e.target.value)}
                        placeholder={isTh ? "ค้นหาม็อดบน mod.io..." : "Search mods on mod.io..."}
                        className={cn(INPUT_CLS, "min-w-[140px] flex-1")}
                      />
                      <select
                        value={modioSort}
                        onChange={(e) => {
                          const next = e.target.value as "downloads" | "rating" | "updated" | "newest";
                          setModioSort(next);
                          if (getEnvKey("MODIO_API_KEY")) void handleFetchModio(1, next);
                        }}
                        className={cn(INPUT_CLS, "w-36")}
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
                        className="h-9 shrink-0 rounded-lg bg-emerald-600 px-3.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                      >
                        {modioBusy ? "..." : isTh ? "ดึงม็อด" : "Fetch"}
                      </button>
                    </div>
                    {modioError ? (
                      <p className="mt-1.5 text-[11px] text-rose-600 dark:text-rose-400">{modioError}</p>
                    ) : null}
                    {modioMods.length > 0 ? (
                      <>
                        <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-500">
                          <span className="font-mono">
                            {isTh ? `หน้า ${modioPage}/${modioTotalPages} · ทั้งหมด ${modioTotal} ม็อด` : `Page ${modioPage}/${modioTotalPages} · ${modioTotal} total`}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={modioBusy || modioPage <= 1}
                              onClick={() => void handleFetchModio(modioPage - 1, modioSort)}
                              className="rounded border border-slate-300 px-2 py-0.5 text-[10px] font-semibold hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
                            >
                              {isTh ? "ก่อนหน้า" : "Prev"}
                            </button>
                            <button
                              type="button"
                              disabled={modioBusy || modioPage >= modioTotalPages}
                              onClick={() => void handleFetchModio(modioPage + 1, modioSort)}
                              className="rounded border border-slate-300 px-2 py-0.5 text-[10px] font-semibold hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
                            >
                              {isTh ? "ถัดไป" : "Next"}
                            </button>
                          </div>
                        </div>
                        <div className="mt-2.5 grid max-h-60 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                          {modioMods.map((m) => {
                            const activeSlugs = getEnvKey("MODS").split(",").map((x) => x.trim().split(":")[0]);
                            const selected = activeSlugs.includes(m.slug);
                            const coreLibMissing = m.needsCoreLib && !activeSlugs.includes("core-lib");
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
                                <div className="flex gap-2.5 p-2">
                                  {m.image ? (
                                    <img
                                      src={m.image}
                                      alt={m.name}
                                      className="h-14 w-20 shrink-0 rounded-lg object-cover bg-slate-900"
                                      loading="lazy"
                                    />
                                  ) : (
                                    <div className="h-14 w-20 shrink-0 rounded-lg bg-slate-200 dark:bg-slate-800" />
                                  )}
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-start justify-between gap-1">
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
                                        {selected ? "Added" : "+ Add"}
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
                                {(m.hasDependencies || coreLibMissing || m.maybeClientOnly) ? (
                                  <div className="flex flex-wrap gap-1 border-t border-slate-200/70 bg-slate-50/70 px-2 py-1.5 text-[10px] dark:border-slate-800 dark:bg-slate-900/60">
                                    {coreLibMissing ? (
                                      <button
                                        type="button"
                                        onClick={() => toggleModioSlug("core-lib")}
                                        className="rounded bg-amber-500/20 px-1.5 py-0.5 font-semibold text-amber-800 hover:bg-amber-500/30 dark:text-amber-300"
                                      >
                                        {isTh ? "⚠ ต้องลง core-lib ก่อน (+คลิกเพิ่ม)" : "⚠ Needs core-lib (+Add)"}
                                      </button>
                                    ) : m.hasDependencies ? (
                                      <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-semibold text-amber-700 dark:text-amber-300">
                                        {isTh ? "⚠ มีม็อดที่ต้องลงคู่กัน" : "⚠ Has dependencies"}
                                      </span>
                                    ) : null}
                                    {m.maybeClientOnly ? (
                                      <span className="rounded bg-rose-500/15 px-1.5 py-0.5 font-semibold text-rose-700 dark:text-rose-300">
                                        {isTh ? "อาจเป็น Client-Only (ระวัง server crash)" : "May be Client-Only"}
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
                ) : null}
                                {!isCoreKeeper && currentCatalog.supportsMods ? (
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

                <div>
                  <label className={LABEL_CLS}>
                    {isTh ? "Custom Environment Variables (KEY=VALUE)" : "Custom Environment Variables (KEY=VALUE)"}
                  </label>
                  <textarea
                    rows={5}
                    value={customEnvText}
                    onChange={(e) => setCustomEnvText(e.target.value)}
                    placeholder={"WORLD_NAME=My Core Keeper\nWORLD_MODE=0"}
                    className="w-full rounded-lg border border-slate-200 bg-white p-3 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              </div>
            ) : null}

            {/* TAB 4: NETWORK */}
            {tab === "network" ? (
              <div className="space-y-4">
                <div className="rounded-xl border border-slate-200/90 bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-300">
                  {isTh ? (
                    <>
                      ใช้สำหรับแสดงที่อยู่ให้เพื่อนกด Copy ในหน้า <strong>/status</strong> เท่านั้น
                      {isCoreKeeper ? (
                        <> — สำหรับ <strong>Core Keeper</strong> ไม่จำเป็นต้องตั้งค่านี้หากเพื่อนเข้าเล่นด้วย <strong>Game ID</strong></>
                      ) : null}
                    </>
                  ) : (
                    <>
                      Used to display copyable addresses on the <strong>/status</strong> page for your friends.
                      {isCoreKeeper ? (
                        <> Optional for <strong>Core Keeper</strong> when joining via <strong>Game ID</strong>.</>
                      ) : null}
                    </>
                  )}
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
                  <div>
                    <label className={LABEL_CLS}>Tailscale IP</label>
                    <input
                      type="text"
                      value={tailscaleIp}
                      onChange={(e) => setTailscaleIp(e.target.value)}
                      placeholder="100.x.x.x"
                      className={cn(INPUT_CLS, "font-mono")}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className={LABEL_CLS}>Public / playit.gg Address</label>
                    <input
                      type="text"
                      value={publicAddr}
                      onChange={(e) => setPublicAddr(e.target.value)}
                      placeholder="xxx.gl.at.ply.gg:12345"
                      className={cn(INPUT_CLS, "font-mono")}
                    />
                  </div>
                </div>
              </div>
            ) : null}
          </div>

          {/* Fixed Footer */}
          <div className="flex shrink-0 items-center justify-end gap-2 border-t border-slate-200/80 px-6 py-3.5 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="h-9 rounded-lg border border-slate-200 px-4 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {isTh ? "ยกเลิก" : "Cancel"}
            </button>
            <button
              type="submit"
              disabled={submitting || !name.trim()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-indigo-600 px-5 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              <span>
                {submitting
                  ? isTh
                    ? "กำลังบันทึก..."
                    : "Saving..."
                  : editingServer
                    ? isTh
                      ? "บันทึกการตั้งค่า"
                      : "Save Changes"
                    : isTh
                      ? "สร้างเซิร์ฟเวอร์"
                      : "Create Server"}
              </span>
            </button>
          </div>
        </form>

        {/* Floating OUTSIDE Tips Panel on the RIGHT (modal stays dead-center!) */}
        {isCoreKeeper ? (
          <aside className="hidden h-[540px] max-h-[84vh] w-80 overflow-y-auto rounded-2xl border border-slate-200/90 bg-white p-5 text-xs shadow-2xl dark:border-slate-800 dark:bg-[#0c111d] xl:absolute xl:top-0 xl:left-[calc(100%+1rem)] xl:block">
            <div className="flex items-center justify-between">
              <span className="font-display text-sm font-bold text-slate-900 dark:text-white">
                {isTh ? "คู่มือ Core Keeper" : "Core Keeper Tips"}
              </span>
              <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                Steam
              </span>
            </div>

            <p className="mt-2 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
              {isTh ? (
                <>
                  Docker tag ของ <code className="font-mono">escaping/core-keeper-dedicated</code> คือรุ่น{" "}
                  <strong>wrapper</strong> — ตอนเปิดเครื่อง SteamCMD จะโหลด{" "}
                  <strong>Core Keeper Dedicated Server เวอร์ชันล่าสุดจาก Steam</strong> ให้ตรงกับเกมบน Steam เสมอ
                </>
              ) : (
                <>
                  Docker tags on <code className="font-mono">escaping/core-keeper-dedicated</code> are{" "}
                  <strong>wrapper releases</strong>. On boot, SteamCMD automatically pulls the{" "}
                  <strong>latest Steam Dedicated Server build</strong> to match your Steam client.
                </>
              )}
            </p>

            <div className="mt-3 space-y-2">
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-2.5">
                <div className="font-mono text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                  latest {isTh ? "(แนะนำ)" : "(Recommended)"}
                </div>
                <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                  {isTh
                    ? "ตรงกับ Steam client ปัจจุบันเสมอ เมื่อเกมออกแพตช์แค่กด Restart"
                    : "Always matches the current Steam client. Just restart after game patches."}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-900/60">
                <div className="font-mono text-[11px] font-bold text-slate-800 dark:text-slate-200">
                  v2.8.1 / v2.8.0
                </div>
                <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                  {isTh
                    ? "Wrapper รุ่นเสถียรล่าสุด เหมาะสำหรับ pin tag"
                    : "Latest stable wrapper release if you prefer pinning a tag."}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-900/60">
                <div className="font-mono text-[11px] font-bold text-slate-800 dark:text-slate-200">
                  v2.7.x / {isTh ? "เก่ากว่า" : "older"}
                </div>
                <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                  {isTh
                    ? "ใช้เป็น fallback กรณี wrapper รุ่นใหม่มีปัญหาเท่านั้น"
                    : "Legacy fallback only if a newer wrapper has a regression."}
                </p>
              </div>
            </div>

            <div className="mt-4 border-t border-slate-200 pt-3 dark:border-slate-800">
              <div className="text-[11px] font-bold text-slate-800 dark:text-slate-200">
                {isTh ? "วิธีจอยเกม" : "How to Join"}
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                {isTh ? (
                  <>
                    ใช้ <strong>Game ID</strong> ในเกมได้เลย (ไม่ต้องใช้ playit.gg / port forward) หรือเชื่อมผ่าน{" "}
                    <strong>Tailscale</strong> พอร์ต <code className="font-mono">27015/udp</code>
                  </>
                ) : (
                  <>
                    Friends can join via <strong>Game ID</strong> directly (no playit.gg or port forwarding
                    needed), or via <strong>Tailscale</strong> on <code className="font-mono">27015/udp</code>.
                  </>
                )}
              </p>
            </div>
          </aside>
        ) : null}
      </div>
    </div>
  );
}
