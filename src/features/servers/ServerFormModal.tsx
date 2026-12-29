"use client";

import React, { useEffect, useState } from "react";
import { Download, Plus, Save, Search, Server, Trash2, X } from "lucide-react";
import { CustomSelect } from "@/components/ui/CustomSelect";
import { cn } from "@/lib/utils";
import type { CatalogEntry, HostedServerItem } from "./types";

type FormTab = "general" | "gameplay" | "mods" | "network";

interface ModrinthHit {
  slug: string;
  title: string;
  description: string;
  downloads: number;
  iconUrl: string | null;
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

export function ServerFormModal({
  catalog,
  editingServer,
  initialCatalogId,
  submitting,
  error,
  onClose,
  onSubmit,
}: ServerFormModalProps) {
  const initialEntry =
    catalog.find((c) => c.id === (editingServer?.catalogId ?? initialCatalogId)) ?? catalog[0];

  const [tab, setTab] = useState<FormTab>("general");
  const [selectedCatalogId, setSelectedCatalogId] = useState(initialEntry.id);
  const currentCatalog = catalog.find((c) => c.id === selectedCatalogId) ?? initialEntry;

  const [name, setName] = useState(
    editingServer?.name ?? `${initialEntry.name.split(" (")[0]} Squad`
  );
  const [flavor, setFlavor] = useState(
    editingServer?.flavor ?? initialEntry.flavors[0]?.id ?? "default"
  );
  const [version, setVersion] = useState(
    editingServer?.version ?? initialEntry.flavors[0]?.defaultVersion ?? "latest"
  );
  const [customVersion, setCustomVersion] = useState(
    Boolean(
      editingServer &&
        initialEntry.versionPresets &&
        !initialEntry.versionPresets.includes(editingServer.version)
    )
  );
  // Core Keeper Thunderstore live mods browser
  const [ckModQuery, setCkModQuery] = useState("");
  const [ckMods, setCkMods] = useState<Array<{ id: string; name: string; owner: string; version: string; description: string; downloads: number; url: string }>>([]);
  const [ckModsLoading, setCkModsLoading] = useState(false);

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
    if (selectedCatalogId === "core-keeper" && tab === "mods" && ckMods.length === 0) {
      void loadCkMods("");
    }
  }, [selectedCatalogId, tab, ckMods.length]);

  const setEnvKey = (key: string, value: string) => {
    setCustomEnvText((prev) => {
      const obj = parseCustomEnvLines(prev);
      if (value.trim() === "") {
        delete obj[key];
      } else {
        obj[key] = value.trim();
      }
      return Object.entries(obj)
        .map(([k, v]) => `${k}=${v}`)
        .join("\n");
    });
  };

  const getEnvKey = (key: string): string => parseCustomEnvLines(customEnvText)[key] || "";

  const [liveTags, setLiveTags] = useState<string[]>([]);
  const [liveTagSource, setLiveTagSource] = useState<string>("presets");
  const [loadingTags, setLoadingTags] = useState(false);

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
  const [autoStart, setAutoStart] = useState(false);

  const [motd, setMotd] = useState(
    editingServer?.config.motd ?? `Squad Deck · ${initialEntry.name.split(" (")[0]}`
  );
  const [difficulty, setDifficulty] = useState(editingServer?.config.difficulty ?? "normal");
  const [gamemode, setGamemode] = useState(editingServer?.config.gamemode ?? "survival");
  const [pvp, setPvp] = useState(editingServer?.config.pvp !== "false");
  const [seed, setSeed] = useState(editingServer?.config.seed ?? "");
  const [password, setPassword] = useState("");
  const [clearPassword, setClearPassword] = useState(false);
  const [whitelist, setWhitelist] = useState(editingServer?.config.whitelist ?? "");
  const [autoUpdate, setAutoUpdate] = useState(editingServer?.config.autoUpdate !== "false");
  const [autoBackup, setAutoBackup] = useState(editingServer?.config.autoBackup !== "false");
  const [backupKeep, setBackupKeep] = useState(editingServer?.config.backupKeep ?? "7");
  const [puid, setPuid] = useState(editingServer?.config.puid ?? "1000");
  const [pgid, setPgid] = useState(editingServer?.config.pgid ?? "1000");
  const [joinPackUrl, setJoinPackUrl] = useState(editingServer?.config.joinPackUrl ?? "");

  const [modsText, setModsText] = useState(editingServer?.mods.join(", ") ?? "");
  const [customEnvText, setCustomEnvText] = useState(
    formatCustomEnvLines(editingServer?.config.customEnv)
  );

  const [lanIp, setLanIp] = useState(editingServer?.lanIp ?? "");
  const [tailscaleIp, setTailscaleIp] = useState(editingServer?.tailscaleIp ?? "");
  const [publicAddr, setPublicAddr] = useState(editingServer?.publicAddr ?? "");

  // Modrinth search (Minecraft only)
  const [modQuery, setModQuery] = useState("");
  const [modHits, setModHits] = useState<ModrinthHit[]>([]);
  const [modSearching, setModSearching] = useState(false);

  // Mod Presets & Steam Workshop Collection Parser
  const [presets, setPresets] = useState<
    Array<{ id: string; name: string; mods: string[]; joinPackUrl: string }>
  >([]);
  const [presetName, setPresetName] = useState("");
  const [presetBusy, setPresetBusy] = useState(false);
  const [workshopStatus, setWorkshopStatus] = useState<string | null>(null);
  const [workshopBusy, setWorkshopBusy] = useState(false);

  useEffect(() => {
    if (tab !== "mods") return;
    fetch(`/api/servers/mods/presets?catalogId=${encodeURIComponent(selectedCatalogId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (Array.isArray(d?.presets)) setPresets(d.presets);
      })
      .catch(() => {});
  }, [tab, selectedCatalogId]);

  const handleSavePreset = async () => {
    const mods = modsText.split(/[\n,;]+/).map((m) => m.trim()).filter(Boolean);
    if (!presetName.trim() || mods.length === 0) return;
    setPresetBusy(true);
    try {
      const res = await fetch("/api/servers/mods/presets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          catalogId: selectedCatalogId,
          name: presetName.trim(),
          mods,
          joinPackUrl: joinPackUrl.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.preset) {
        setPresets((p) => [data.preset, ...p]);
        setPresetName("");
      }
    } finally {
      setPresetBusy(false);
    }
  };

  const handleDeletePreset = async (id: string) => {
    const res = await fetch(`/api/servers/mods/presets?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) setPresets((p) => p.filter((x) => x.id !== id));
  };

  const handleExtractWorkshop = async () => {
    if (!joinPackUrl.trim()) return;
    setWorkshopBusy(true);
    setWorkshopStatus(null);
    try {
      const res = await fetch("/api/servers/mods/workshop-parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: joinPackUrl.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setWorkshopStatus(data.error || "Could not parse collection.");
        return;
      }
      const existing = modsText.split(/[\n,;]+/).map((s) => s.trim()).filter(Boolean);
      const merged = Array.from(new Set([...existing, ...(data.ids || [])]));
      setModsText(merged.join(", "));
      setWorkshopStatus(`Extracted ${data.count} Workshop ID(s).`);
    } finally {
      setWorkshopBusy(false);
    }
  };

  const applyCatalog = (entry: CatalogEntry) => {
    setSelectedCatalogId(entry.id);
    setName(`${entry.name.split(" (")[0]} Squad`);
    setFlavor(entry.flavors[0]?.id || "default");
    setVersion(entry.flavors[0]?.defaultVersion || "latest");
    setCustomVersion(false);
    setRamLimitMb(String(entry.recommendedRamMb));
    setCpuLimit(String(entry.defaultCpu));
    setHostPort(String(entry.suggestedPort ?? entry.defaultPort));
    setMaxPlayers(String(entry.defaultMaxPlayers));
    setMotd(`Squad Deck · ${entry.name.split(" (")[0]}`);
  };

  const handleModSearch = async () => {
    if (!modQuery.trim()) return;
    setModSearching(true);
    try {
      const params = new URLSearchParams({
        q: modQuery.trim(),
        version,
        loader: flavor.toLowerCase(),
      });
      const res = await fetch(`/api/servers/mods/search?${params.toString()}`);
      const data = await res.json();
      setModHits(data.hits || []);
    } finally {
      setModSearching(false);
    }
  };

  const appendModSlug = (slug: string) => {
    const existing = modsText
      .split(/[\n,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!existing.includes(slug)) {
      setModsText([...existing, slug].join(", "));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const mods = modsText
      .split(/[\n,;]+/)
      .map((m) => m.trim())
      .filter(Boolean);

    await onSubmit({
      catalogId: selectedCatalogId,
      name: name.trim(),
      flavor,
      version,
      ramLimitMb: Number(ramLimitMb),
      cpuLimit: Number(cpuLimit),
      hostPort: !editingServer && hostPort ? Number(hostPort) : undefined,
      idleTimeoutMinutes: Number(idleTimeout),
      maxPlayers: Number(maxPlayers),
      autoStart,
      motd: motd.trim(),
      difficulty,
      gamemode,
      pvp,
      seed: seed.trim(),
      password: password.trim(),
      clearPassword,
      whitelist: whitelist.trim(),
      autoUpdate,
      autoBackup,
      backupKeep: Number(backupKeep) || 7,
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative flex w-full max-w-2xl items-start justify-center"
      >
        <div className="max-h-[90vh] w-full overflow-y-auto rounded-2xl border border-slate-200/90 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-[#0c111d]">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            {editingServer ? `Configure — ${editingServer.name}` : "Create Game Server"}
          </h2>
          <button type="button" aria-label="Close modal" onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-slate-100/70 p-1 text-xs font-semibold dark:border-slate-700 dark:bg-slate-900/70">
          {(
            [
              { id: "general", label: "General" },
              { id: "gameplay", label: "Gameplay & Backups" },
              { id: "mods", label: "Mods & Env" },
              { id: "network", label: "Network" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={cn(
                "rounded-lg px-3 py-1.5 transition",
                tab === t.id
                  ? "bg-white text-indigo-600 shadow-xs dark:bg-slate-800 dark:text-indigo-300"
                  : "text-slate-600 hover:bg-white/60 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/70 dark:hover:text-white"
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div className="mb-4 rounded-2xl border border-emerald-500/25 bg-gradient-to-r from-emerald-500/10 via-indigo-500/5 to-transparent p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                    <span>{currentCatalog.name}</span>
                    <span className="rounded-full bg-indigo-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-indigo-700 dark:text-indigo-300">
                      {liveTagSource === "dockerhub" ? "Live Docker Hub" : "Presets"}
                    </span>
                  </div>
                  <div className="mt-0.5 truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    {currentCatalog.image}
                  </div>
                </div>
                <div className="font-mono text-[11px] text-slate-600 dark:text-slate-300">
                  {loadingTags ? "Fetching versions..." : `${liveTags.length} versions available`}
                </div>
              </div>
              {liveTags.length > 0 ? (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {liveTags.slice(0, 10).map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => {
                        setVersion(tag);
                        setCustomVersion(false);
                      }}
                      className={cn(
                        "rounded-lg border px-2.5 py-1 font-mono text-[11px] font-semibold transition",
                        version === tag
                          ? "border-emerald-500 bg-emerald-500 text-slate-950"
                          : "border-slate-200 bg-white/80 text-slate-700 hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-300"
                      )}
                    >
                      {tag}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
            {currentCatalog.id === "core-keeper" && tab === "general" ? (
              <div className="rounded-xl border border-slate-200/90 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-900/50">
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                    Core Keeper World Settings
                  </span>
                  <span className="font-mono text-[10px] text-slate-500">
                    Synced to Docker Env
                  </span>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">World Name</label>
                    <input
                      type="text"
                      value={getEnvKey("WORLD_NAME")}
                      onChange={(e) => setEnvKey("WORLD_NAME", e.target.value)}
                      placeholder="Core Keeper Server"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">World Seed (new world only)</label>
                    <input
                      type="text"
                      value={getEnvKey("WORLD_SEED")}
                      onChange={(e) => setEnvKey("WORLD_SEED", e.target.value)}
                      placeholder="Auto random"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">Difficulty (WORLD_MODE)</label>
                    <select
                      value={getEnvKey("WORLD_MODE") || "0"}
                      onChange={(e) => setEnvKey("WORLD_MODE", e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                    >
                      <option value="0">0 — Normal</option>
                      <option value="1">1 — Hard</option>
                      <option value="2">2 — Creative</option>
                      <option value="4">4 — Casual</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">Season Event (SEASON)</label>
                    <select
                      value={getEnvKey("SEASON")}
                      onChange={(e) => setEnvKey("SEASON", e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                    >
                      <option value="">Auto (Real-world date)</option>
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
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">World Slot (WORLD_INDEX)</label>
                    <select
                      value={getEnvKey("WORLD_INDEX") || "0"}
                      onChange={(e) => setEnvKey("WORLD_INDEX", e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                    >
                      <option value="0">Slot 0 (Primary)</option>
                      <option value="1">Slot 1</option>
                      <option value="2">Slot 2</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">Custom Game ID (optional)</label>
                    <input
                      type="text"
                      value={getEnvKey("GAME_ID")}
                      onChange={(e) => setEnvKey("GAME_ID", e.target.value)}
                      placeholder="Auto-generated (28 chars)"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">Discord Webhook URL (optional)</label>
                    <input
                      type="url"
                      value={getEnvKey("DISCORD_WEBHOOK_URL")}
                      onChange={(e) => setEnvKey("DISCORD_WEBHOOK_URL", e.target.value)}
                      placeholder="https://discord.com/api/webhooks/..."
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
                    />
                  </div>
                </div>
              </div>
            ) : null}
            {tab === "general" ? (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                {!editingServer ? (
                  <CustomSelect
                    label="Game Template"
                    value={selectedCatalogId}
                    onChange={(id) => {
                      const found = catalog.find((c) => c.id === id);
                      if (found) applyCatalog(found);
                    }}
                    options={catalog.map((c) => ({
                      value: c.id,
                      label: c.ownedInLibrary ? `${c.name} (In Library)` : c.name,
                    }))}
                  />
                ) : (
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                      Game Template
                    </label>
                    <div className="rounded-xl border border-slate-200 bg-slate-100/80 px-3.5 py-2.5 text-sm text-slate-600 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-300">
                      {currentCatalog.name}
                    </div>
                  </div>
                )}
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Display Name
                  </label>
                  <input required type="text" value={name} onChange={(e) => setName(e.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-900" />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <CustomSelect
                  label="Flavor / Branch"
                  value={flavor}
                  onChange={(val) => {
                    setFlavor(val);
                    const f = currentCatalog.flavors.find((x) => x.id === val);
                    if (f && !editingServer) setVersion(f.defaultVersion);
                  }}
                  options={currentCatalog.flavors.map((f) => ({ value: f.id, label: f.label }))}
                />
                <div>
                  {currentCatalog.versionPresets?.length && !customVersion ? (
                    <CustomSelect
                      label="Version"
                      value={version}
                      onChange={(val) => {
                        if (val === "__custom__") setCustomVersion(true);
                        else setVersion(val);
                      }}
                      options={[
                        ...currentCatalog.versionPresets.map((v) => ({ value: v, label: v })),
                        { value: "__custom__", label: "Custom version..." },
                      ]}
                    />
                  ) : (
                    <div>
                      <div className="mb-1.5 flex items-center justify-between">
                        <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                          Version
                        </label>
                        {currentCatalog.versionPresets?.length ? (
                          <button type="button" onClick={() => setCustomVersion(false)} className="text-[11px] font-semibold text-indigo-500 hover:underline">
                            Pick preset
                          </button>
                        ) : null}
                      </div>
                      <input required type="text" value={version} onChange={(e) => setVersion(e.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 font-mono text-sm dark:border-slate-700 dark:bg-slate-900" />
                    </div>
                  )}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-4">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">RAM (MB)</label>
                  <input type="number" min={512} max={32768} step={512} value={ramLimitMb} onChange={(e) => setRamLimitMb(e.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-900" />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">vCPUs</label>
                  <input type="number" min={0.5} max={16} step={0.5} value={cpuLimit} onChange={(e) => setCpuLimit(e.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-900" />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">Host Port</label>
                  <input type="number" min={1024} max={65535} disabled={Boolean(editingServer)} value={hostPort} onChange={(e) => setHostPort(e.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-sm disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900" />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">Max Players</label>
                  <input type="number" min={2} max={64} value={maxPlayers} onChange={(e) => setMaxPlayers(e.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-900" />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">Idle Auto-Sleep (minutes)</label>
                  <input type="number" min={5} max={1440} value={idleTimeout} onChange={(e) => setIdleTimeout(e.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-900" />
                </div>
                {!editingServer ? (
                  <label className="mt-6 inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                    <input type="checkbox" checked={autoStart} onChange={(e) => setAutoStart(e.target.checked)} className="h-4 w-4 accent-emerald-500" />
                    <span>Create &amp; Start immediately</span>
                  </label>
                ) : null}
              </div>

              {!editingServer &&
              (currentCatalog.suggestedExtraPorts.length > 0 || currentCatalog.suggestedCompanionPort) ? (
                <div className="rounded-xl border border-indigo-500/25 bg-indigo-500/8 px-3.5 py-2 font-mono text-[11px] text-indigo-700 dark:text-indigo-300">
                  Auto-reserved ports:{" "}
                  {currentCatalog.suggestedExtraPorts.map((p) => `${p.hostPort}/${p.protocol} (${p.label})`).join(", ")}
                  {currentCatalog.suggestedCompanionPort
                    ? `${currentCatalog.suggestedExtraPorts.length > 0 ? ", " : ""}${currentCatalog.suggestedCompanionPort}/tcp (${currentCatalog.companionLabel})`
                    : ""}
                </div>
              ) : null}
            </>
          ) : null}

          {tab === "gameplay" ? (
            <>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">MOTD / Description</label>
                <input type="text" value={motd} onChange={(e) => setMotd(e.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" />
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <CustomSelect label="Difficulty" value={difficulty} onChange={setDifficulty} options={[
                  { value: "peaceful", label: "Peaceful" },
                  { value: "easy", label: "Easy" },
                  { value: "normal", label: "Normal" },
                  { value: "hard", label: "Hard" },
                ]} />
                <CustomSelect label="Game Mode" value={gamemode} onChange={setGamemode} options={[
                  { value: "survival", label: "Survival" },
                  { value: "creative", label: "Creative" },
                  { value: "adventure", label: "Adventure" },
                ]} />
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">World Seed / Name</label>
                  <input type="text" value={seed} onChange={(e) => setSeed(e.target.value)} placeholder="Auto" className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-900" />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">Server / RCON Password</label>
                  <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder={editingServer?.hasPassword ? "Leave blank to keep" : "Optional"} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" />
                  {editingServer?.hasPassword ? (
                    <label className="mt-1 inline-flex items-center gap-1.5 text-[11px] text-slate-500">
                      <input type="checkbox" checked={clearPassword} onChange={(e) => setClearPassword(e.target.checked)} />
                      <span>Remove password</span>
                    </label>
                  ) : null}
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">Whitelist (comma-separated)</label>
                  <input type="text" value={whitelist} onChange={(e) => setWhitelist(e.target.value)} placeholder="Optional" className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" />
                </div>
              </div>
              <div className="flex flex-wrap gap-5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                <label className="inline-flex items-center gap-2"><input type="checkbox" checked={pvp} onChange={(e) => setPvp(e.target.checked)} /><span>PvP</span></label>
                <label className="inline-flex items-center gap-2"><input type="checkbox" checked={autoUpdate} onChange={(e) => setAutoUpdate(e.target.checked)} /><span>Auto-Update</span></label>
                <label className="inline-flex items-center gap-2"><input type="checkbox" checked={autoBackup} onChange={(e) => setAutoBackup(e.target.checked)} /><span>Auto-Backup</span></label>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">Keep Backups</label>
                  <input type="number" min={1} max={30} value={backupKeep} onChange={(e) => setBackupKeep(e.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-900" />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">PUID</label>
                  <input type="number" value={puid} onChange={(e) => setPuid(e.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-900" />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">PGID</label>
                  <input type="number" value={pgid} onChange={(e) => setPgid(e.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-900" />
                </div>
              </div>
            </>
          ) : null}

          {currentCatalog.id === "core-keeper" && tab === "mods" ? (
              <div className="rounded-xl border border-slate-200/90 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-900/50">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                    Core Keeper Mods (Thunderstore Live)
                  </span>
                  <span className="font-mono text-[10px] text-slate-500">
                    {ckModsLoading ? "Loading..." : `${ckMods.length} shown`}
                  </span>
                </div>
                <div className="mt-2.5 flex gap-2">
                  <input
                    type="text"
                    value={ckModQuery}
                    onChange={(e) => setCkModQuery(e.target.value)}
                    placeholder="Search Core Keeper mods (e.g. stack, map, auto)..."
                    className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                  />
                  <button
                    type="button"
                    onClick={() => void loadCkMods(ckModQuery)}
                    className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-600 dark:bg-white dark:text-slate-950"
                  >
                    Search
                  </button>
                </div>
                <div className="mt-3 grid max-h-56 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                  {ckMods.map((m) => (
                    <a
                      key={m.id}
                      href={m.url}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-lg border border-slate-200 bg-white p-2.5 text-left transition hover:border-indigo-400 dark:border-slate-800 dark:bg-slate-950"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="truncate text-xs font-semibold text-slate-900 dark:text-white">{m.name}</span>
                        <span className="shrink-0 font-mono text-[10px] text-slate-500">v{m.version}</span>
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-[10px] text-slate-500 dark:text-slate-400">{m.description}</p>
                      <div className="mt-1 font-mono text-[10px] text-indigo-600 dark:text-indigo-400">
                        {m.owner} · {m.downloads.toLocaleString()} dl
                      </div>
                    </a>
                  ))}
                </div>
              </div>
            ) : null}
            {tab === "mods" ? (
            <>
              {currentCatalog.id === "minecraft" ? (
                <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/6 p-3.5">
                  <div className="mb-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                    Modrinth Live Search ({flavor} · {version})
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={modQuery}
                      onChange={(e) => setModQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleModSearch();
                        }
                      }}
                      placeholder="Search lithium, bluemap, voice chat..."
                      className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                    />
                    <button
                      type="button"
                      disabled={modSearching}
                      onClick={handleModSearch}
                      className="inline-flex items-center gap-1 rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950 disabled:opacity-50"
                    >
                      <Search className="h-3.5 w-3.5" />
                      <span>{modSearching ? "..." : "Search"}</span>
                    </button>
                  </div>
                  {modHits.length > 0 ? (
                    <div className="mt-2.5 max-h-40 space-y-1.5 overflow-y-auto">
                      {modHits.map((hit) => (
                        <div key={hit.slug} className="flex items-center justify-between gap-2 rounded-xl bg-white/80 px-3 py-1.5 text-xs dark:bg-slate-900/70">
                          <div className="min-w-0">
                            <div className="truncate font-semibold">{hit.title}</div>
                            <div className="truncate font-mono text-[10px] text-slate-500">{hit.slug}</div>
                          </div>
                          <button type="button" onClick={() => appendModSlug(hit.slug)} className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-indigo-600 px-2 py-1 text-[11px] font-semibold text-white">
                            <Plus className="h-3 w-3" />
                            <span>Add</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
              ) : null}

              {currentCatalog.supportsMods ? (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Mods / Workshop IDs
                  </label>
                  <textarea rows={2} value={modsText} onChange={(e) => setModsText(e.target.value)} placeholder={currentCatalog.modHint} className="w-full rounded-xl border border-slate-200 bg-white p-3 font-mono text-xs dark:border-slate-700 dark:bg-slate-900" />
                </div>
              ) : null}

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Friend Join Pack / Mod Pack URL (Optional)
                </label>
                <div className="flex gap-2">
                  <input type="url" value={joinPackUrl} onChange={(e) => setJoinPackUrl(e.target.value)} placeholder="https://modrinth.com/... or Steam Workshop Collection" className="flex-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-900" />
                  {currentCatalog.supportsMods && joinPackUrl.includes("steamcommunity.com") ? (
                    <button
                      type="button"
                      disabled={workshopBusy}
                      onClick={handleExtractWorkshop}
                      className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-indigo-500/35 bg-indigo-500/10 px-3 py-2 text-xs font-semibold text-indigo-700 dark:text-indigo-300"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>{workshopBusy ? "..." : "Extract IDs"}</span>
                    </button>
                  ) : null}
                </div>
                {workshopStatus ? (
                  <p className="mt-1 font-mono text-[11px] text-indigo-600 dark:text-indigo-300">{workshopStatus}</p>
                ) : null}
              </div>

              {currentCatalog.supportsMods ? (
                <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/50">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">Mod Presets</span>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={presetName}
                        onChange={(e) => setPresetName(e.target.value)}
                        placeholder="Preset name..."
                        className="w-36 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] dark:border-slate-700 dark:bg-slate-900"
                      />
                      <button
                        type="button"
                        disabled={presetBusy || !presetName.trim()}
                        onClick={handleSavePreset}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white disabled:opacity-50 dark:bg-white dark:text-slate-950"
                      >
                        <Save className="h-3 w-3" />
                        <span>Save</span>
                      </button>
                    </div>
                  </div>
                  {presets.length === 0 ? (
                    <p className="text-[11px] text-slate-500">No saved presets for {currentCatalog.name} yet.</p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {presets.map((pr) => (
                        <div key={pr.id} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] dark:border-slate-700 dark:bg-slate-800">
                          <button
                            type="button"
                            onClick={() => {
                              setModsText(pr.mods.join(", "));
                              if (pr.joinPackUrl) setJoinPackUrl(pr.joinPackUrl);
                            }}
                            className="font-semibold text-indigo-600 hover:underline dark:text-indigo-300"
                          >
                            {pr.name} ({pr.mods.length})
                          </button>
                          <button type="button" onClick={() => handleDeletePreset(pr.id)} className="text-slate-400 hover:text-rose-500">
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : null}

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Custom Docker Env (`KEY=VALUE`, one per line)
                </label>
                <textarea rows={4} value={customEnvText} onChange={(e) => setCustomEnvText(e.target.value)} placeholder={"ONLINE_MODE=FALSE\nVIEW_DISTANCE=12"} className="w-full rounded-xl border border-slate-200 bg-white p-3 font-mono text-xs dark:border-slate-700 dark:bg-slate-900" />
              </div>
            </>
          ) : null}

          {tab === "network" ? (
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">Tailscale IP</label>
                <input type="text" value={tailscaleIp} onChange={(e) => setTailscaleIp(e.target.value)} placeholder="Env default" className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-900" />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">LAN IP</label>
                <input type="text" value={lanIp} onChange={(e) => setLanIp(e.target.value)} placeholder="Env default" className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-900" />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">Public / playit.gg</label>
                <input type="text" value={publicAddr} onChange={(e) => setPublicAddr(e.target.value)} placeholder="Optional" className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-900" />
              </div>
            </div>
          ) : null}

          {error ? (
            <div className="rounded-xl bg-rose-500/15 px-3.5 py-2 text-xs font-medium text-rose-700 dark:text-rose-300">
              {error}
            </div>
          ) : null}

          <div className="flex justify-end gap-2.5 border-t border-slate-200/70 pt-4 dark:border-slate-800/70">
            <button type="button" onClick={onClose} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-60">
              <Server className="h-4 w-4" />
              <span>{submitting ? "Saving..." : editingServer ? "Save Config" : autoStart ? "Create & Start" : "Create Server"}</span>
            </button>
          </div>
        </form>
        </div>

        {currentCatalog.id === "core-keeper" ? (
          <aside className="hidden max-h-[90vh] w-80 overflow-y-auto rounded-2xl border border-slate-200/90 bg-white p-5 text-xs shadow-2xl dark:border-slate-800 dark:bg-[#0c111d] xl:absolute xl:top-0 xl:left-[calc(100%+1rem)] xl:block">
            <div className="flex items-center justify-between">
              <span className="font-display text-sm font-bold text-slate-900 dark:text-white">
                Core Keeper Tips
              </span>
              <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                Guide
              </span>
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
              Tag ของ <code className="font-mono">escaping/core-keeper-dedicated</code> คือรุ่น Docker wrapper โดย SteamCMD จะโหลดตัวเกมล่าสุดอัตโนมัติ
            </p>
            <div className="mt-3 space-y-2">
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-2.5">
                <div className="font-mono text-[11px] font-bold text-emerald-700 dark:text-emerald-300">latest (แนะนำ)</div>
                <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                  ใช้คู่กับ Steam client ปัจจุบันได้เลย เมื่อเกมออกแพตช์ใหม่แค่กด Restart หรือ Pull &amp; Update
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-900/60">
                <div className="font-mono text-[11px] font-bold text-slate-800 dark:text-slate-200">v2.8.1 / v2.8.0</div>
                <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                  Stable wrapper รุ่นปัจจุบัน เหมาะสำหรับ pin tag กันการอัปเดตไม่คาดคิด
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-900/60">
                <div className="font-mono text-[11px] font-bold text-slate-800 dark:text-slate-200">v2.7.x / เก่ากว่า</div>
                <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                  Legacy fallback ใช้เฉพาะกรณี wrapper ใหม่มีปัญหา
                </p>
              </div>
            </div>
            <div className="mt-4 border-t border-slate-200 pt-3 dark:border-slate-800">
              <div className="text-[11px] font-bold text-slate-800 dark:text-slate-200">วิธีเข้าเล่น</div>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                เพื่อนเข้าเล่นด้วย <strong>Game ID</strong> จาก log ได้เลยโดยไม่ต้อง port forward (หรือใช้ <strong>Tailscale / playit.gg</strong> ผ่านพอร์ต <code className="font-mono">27015/udp</code>)
              </p>
            </div>
            <div className="mt-3 border-t border-slate-200 pt-3 dark:border-slate-800">
              <div className="text-[11px] font-bold text-slate-800 dark:text-slate-200">Mods</div>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                ดูรายชื่อม็อดจริงได้ในแท็บ <strong>Mods &amp; Env</strong> (ดึงสดจาก Thunderstore)
              </p>
            </div>
          </aside>
        ) : null}
      </div>
    </div>
  );
}
