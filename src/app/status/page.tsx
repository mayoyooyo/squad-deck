"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  Check,
  Clock,
  Copy,
  Cpu,
  Download,
  Globe,
  HardDrive,
  Loader2,
  Package,
  Play,
  RefreshCw,
  Server,
  Square,
  Users,
  Wifi,
} from "lucide-react";
import { MeshGradientBackdrop } from "@/components/visuals/MeshGradientBackdrop";
import { cn } from "@/lib/utils";

interface ServerStats {
  cpuPct: number;
  memUsageMb: number;
  memLimitMb: number;
  uptime: string;
}

interface StatusServerItem {
  id: string;
  name: string;
  catalogId: string;
  catalogName: string;
  flavor: string;
  version: string;
  status: "online" | "booting" | "sleeping" | "stopped";
  playerCount: number;
  maxPlayers: number;
  idleTimeoutMinutes: number;
  pinAwake: boolean;
  gameId: string | null;
  autoSleepRemainingSec: number | null;
  ramLimitMb: number;
  stats: ServerStats | null;
  hostPort: number;
  protocol: string;
  lanIp: string;
  publicAddr: string;
  companionPort: number | null;
  companionLabel: string | null;
  steamConnectUrls?: {
    lan: string | null;
    public: string | null;
  };
  mods: string[];
  joinPackUrl: string;
  motd: string;
  hasPassword: boolean;
}

function formatCountdown(sec: number): string {
  const clamped = Math.max(0, Math.floor(sec));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
}

function formatGb(mb: number): string {
  return (mb / 1024).toFixed(mb >= 1024 ? 1 : 2);
}

export default function StatusPage() {
  const [servers, setServers] = useState<StatusServerItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [networkMode, setNetworkMode] = useState<"public" | "lan">("public");
  const [canWake, setCanWake] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<"wake" | "stop" | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: "error" | "success"; text: string } | null>(null);
  const [lastSyncAt, setLastSyncAt] = useState<number>(() => Date.now());
  const [nowTs, setNowTs] = useState<number>(() => Date.now());

  const loadStatus = useCallback(async (mode: "initial" | "silent" | "manual" = "initial") => {
    if (mode === "initial") setLoading(true);
    if (mode === "manual") setRefreshing(true);
    try {
      const res = await fetch("/api/status");
      if (!res.ok) return;
      const data = await res.json();
      setServers(data.servers || []);
      setCanWake(Boolean(data.canWake));
      setIsAdmin(Boolean(data.isAdmin));
      const now = Date.now();
      setLastSyncAt(now);
      setNowTs(now);
    } finally {
      if (mode === "initial") setLoading(false);
      if (mode === "manual") setRefreshing(false);
    }
  }, []);

  const hasBooting = servers.some((s) => s.status === "booting");
  const hasCountdown = servers.some(
    (s) =>
      s.status === "online" &&
      !s.pinAwake &&
      s.playerCount === 0 &&
      typeof s.autoSleepRemainingSec === "number"
  );

  useEffect(() => {
    loadStatus("initial");
    const interval = setInterval(
      () => {
        if (document.visibilityState === "visible") loadStatus("silent");
      },
      hasBooting ? 5000 : 20000
    );
    return () => clearInterval(interval);
  }, [loadStatus, hasBooting]);

  useEffect(() => {
    if (!hasCountdown) return;
    const tick = setInterval(() => setNowTs(Date.now()), 1000);
    return () => clearInterval(tick);
  }, [hasCountdown]);

  const elapsedSec = Math.max(0, Math.floor((nowTs - lastSyncAt) / 1000));

  const getAddress = (s: StatusServerItem) => {
    const host = networkMode === "lan" ? s.lanIp : s.publicAddr || s.lanIp;
    if (!host) return `:${s.hostPort}`;
    return host.includes(":") ? host : `${host}:${s.hostPort}`;
  };

  const copyText = (key: string, value: string) => {
    navigator.clipboard.writeText(value);
    setCopiedId(key);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const buildJoinGuide = (s: StatusServerItem) => {
    const lines = [
      `${s.name} (${s.catalogName})`,
      s.gameId ? `Session Game ID: ${s.gameId}` : `Address: ${getAddress(s)}`,
      `Version: ${s.flavor} ${s.version}`,
    ];
    if (s.hasPassword) lines.push("Password: Ask host");
    if (s.joinPackUrl) lines.push(`Mod Pack: ${s.joinPackUrl}`);
    if (s.mods.length > 0) lines.push(`Mods: ${s.mods.join(", ")}`);
    return lines.join("\n");
  };

  const handleWake = async (s: StatusServerItem) => {
    setBusyId(s.id);
    setBusyAction("wake");
    setMessage(null);
    try {
      const res = await fetch(`/api/status/${encodeURIComponent(s.id)}/wake`, {
        method: "POST",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessage({ type: "error", text: data.error || "Could not wake server." });
        return;
      }
      setMessage({ type: "success", text: data.detail || `Woke ${s.name}.` });
      await loadStatus("silent");
    } finally {
      setBusyId(null);
      setBusyAction(null);
    }
  };

  const handleStop = async (s: StatusServerItem) => {
    setBusyId(s.id);
    setBusyAction("stop");
    setMessage(null);
    try {
      const res = await fetch(`/api/servers/${encodeURIComponent(s.id)}/action`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "stop" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessage({ type: "error", text: data.error || "Could not stop server." });
        return;
      }
      setMessage({ type: "success", text: `Stopped ${s.name}.` });
      await loadStatus("silent");
    } finally {
      setBusyId(null);
      setBusyAction(null);
    }
  };

  const totalCount = servers.length;
  const onlineCount = servers.filter((s) => s.status === "online" || s.status === "booting").length;
  const totalPlayers = servers.reduce((sum, s) => sum + (s.status === "online" ? s.playerCount : 0), 0);
  const autoSleepMin =
    servers.length > 0 ? Math.min(...servers.map((s) => s.idleTimeoutMinutes)) : 15;

  return (
    <div className="relative min-h-screen pb-24">
      <MeshGradientBackdrop intensity="subtle" />

      <div className="relative z-10 mx-auto max-w-6xl px-4 pt-8 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              <span
                className={cn(
                  "h-2 w-2 rounded-full",
                  onlineCount > 0 ? "bg-emerald-500" : "bg-slate-400"
                )}
              />
              <span>
                {loading ? "CHECKING..." : `${onlineCount} / ${totalCount} ONLINE`}
              </span>
            </div>
            <h1 className="mt-3 font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-4xl">
              Game Server Status
            </h1>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
              Live telemetry, join addresses, and auto-sleep status for self-hosted game servers.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex h-10 items-center rounded-xl border border-slate-200/90 bg-white/80 p-1 backdrop-blur-md dark:border-slate-700/80 dark:bg-slate-900/80">
              <button
                type="button"
                onClick={() => setNetworkMode("public")}
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold leading-none transition",
                  networkMode === "public"
                    ? "bg-indigo-600 text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                )}
              >
                <Globe className="h-3.5 w-3.5" />
                <span>Public</span>
              </button>
              <button
                type="button"
                onClick={() => setNetworkMode("lan")}
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold leading-none transition",
                  networkMode === "lan"
                    ? "bg-indigo-600 text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                )}
              >
                <Wifi className="h-3.5 w-3.5" />
                <span>LAN</span>
              </button>
            </div>

            <button
              type="button"
              disabled={refreshing}
              onClick={() => loadStatus("manual")}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white/85 px-3.5 text-xs font-semibold leading-none text-slate-700 transition hover:border-indigo-400 disabled:opacity-50 dark:border-slate-700/80 dark:bg-slate-900/80 dark:text-slate-200"
            >
              <RefreshCw className={cn("h-3.5 w-3.5", refreshing && "animate-spin")} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* 3-Card KPI Strip */}
        <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="bento-card flex min-w-0 items-center gap-3.5 rounded-2xl p-4">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-300">
              <Server className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="truncate text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Active Servers
              </div>
              <div className="font-mono text-xl font-bold text-slate-900 dark:text-white">
                {loading ? "—" : `${onlineCount} / ${totalCount}`}
              </div>
            </div>
          </div>

          <div className="bento-card flex min-w-0 items-center gap-3.5 rounded-2xl p-4">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-300">
              <Users className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="truncate text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Players Online
              </div>
              <div className="font-mono text-xl font-bold text-slate-900 dark:text-white">
                {loading ? "—" : totalPlayers}
              </div>
            </div>
          </div>

          <div className="bento-card flex min-w-0 items-center gap-3.5 rounded-2xl p-4">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-300">
              <Clock className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="truncate text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Auto-Sleep Policy
              </div>
              <div className="truncate font-mono text-xl font-bold text-slate-900 dark:text-white">
                {autoSleepMin}m Idle
              </div>
            </div>
          </div>
        </div>

        {message ? (
          <div
            className={cn(
              "mt-4 rounded-2xl border px-4 py-3 text-xs font-medium",
              message.type === "error"
                ? "border-rose-500/40 bg-rose-500/12 text-rose-700 dark:text-rose-300"
                : "border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
            )}
          >
            {message.text}
          </div>
        ) : null}

        {/* Server Cards */}
        {loading ? (
          <div className="mt-6 grid gap-5 lg:grid-cols-2">
            {Array.from({ length: 2 }).map((_, idx) => (
              <div
                key={idx}
                className="h-80 animate-pulse rounded-3xl border border-slate-200/60 bg-slate-200/45 dark:border-slate-800/60 dark:bg-slate-800/35"
              />
            ))}
          </div>
        ) : servers.length === 0 ? (
          <div className="bento-card mt-6 rounded-3xl p-12 text-center">
            <Activity className="mx-auto h-8 w-8 text-slate-400" />
            <p className="mt-3 font-display text-lg font-semibold text-slate-900 dark:text-white">
              No servers configured yet
            </p>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Create a game server from the Servers dashboard to monitor it here.
            </p>
          </div>
        ) : (
          <div className="mt-6 grid gap-5 lg:grid-cols-2">
            {servers.map((s) => {
              const online = s.status === "online";
              const booting = s.status === "booting";
              const addr = getAddress(s);
              const steamConnectUrl = s.steamConnectUrls?.[networkMode] ?? null;
              const isCoreKeeper =
                s.catalogId === "core-keeper" ||
                s.catalogName.toLowerCase().includes("core keeper");
              const remainingSec =
                typeof s.autoSleepRemainingSec === "number"
                  ? Math.max(0, s.autoSleepRemainingSec - elapsedSec)
                  : null;
              const memUsed = s.stats?.memUsageMb ?? 0;
              const memLimit = s.stats?.memLimitMb || s.ramLimitMb || 1;
              const memPct = Math.min(100, Math.round((memUsed / memLimit) * 100));
              const cpuPct = Math.min(100, Math.round((s.stats?.cpuPct ?? 0) * 10) / 10);
              const playerPct = Math.min(
                100,
                Math.round((s.playerCount / Math.max(1, s.maxPlayers)) * 100)
              );
              const isBusy = busyId === s.id;

              return (
                <article
                  key={s.id}
                  className="bento-card flex min-w-0 flex-col overflow-hidden rounded-3xl p-5 shadow-xs backdrop-blur-xl sm:p-6"
                >
                  {/* Top Row */}
                  <div className="flex min-w-0 items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={cn(
                            "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider",
                            online
                              ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                              : booting
                                ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                                : "bg-slate-200/80 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                          )}
                        >
                          <span
                            className={cn(
                              "h-2 w-2 rounded-full",
                              online
                                ? "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.75)]"
                                : booting
                                  ? "animate-pulse bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.75)]"
                                  : "bg-slate-400"
                            )}
                          />
                          {online ? "Online" : booting ? "Booting" : "Sleeping"}
                        </span>

                        {online && s.stats?.uptime ? (
                          <span className="truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                            {s.stats.uptime}
                          </span>
                        ) : null}
                      </div>

                      <h2 className="mt-2 truncate font-display text-2xl font-bold text-slate-900 dark:text-white">
                        {s.name}
                      </h2>
                      <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                        {s.catalogName} · {s.flavor} {s.version}
                      </p>
                    </div>

                    <span className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-slate-200/80 bg-slate-50/80 px-2.5 py-1 font-mono text-[11px] font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300">
                      <Clock className="h-3 w-3" />
                      {s.pinAwake ? (
                        <span className="text-indigo-500 dark:text-indigo-300">Pinned</span>
                      ) : online && s.playerCount === 0 && remainingSec !== null ? (
                        <span className="text-amber-600 dark:text-amber-300">
                          {formatCountdown(remainingSec)}
                        </span>
                      ) : (
                        <span>{s.idleTimeoutMinutes}m</span>
                      )}
                    </span>
                  </div>

                  {s.motd ? (
                    <p className="mt-2 truncate text-xs text-slate-600 dark:text-slate-300">
                      {s.motd}
                    </p>
                  ) : null}

                  {/* Session Game ID Card */}
                  {(isCoreKeeper || s.gameId) && (online || booting) ? (
                    <div className="mt-4 flex min-w-0 items-center justify-between gap-3 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3">
                      <div className="min-w-0">
                        <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                          Session Game ID
                        </div>
                        {s.gameId ? (
                          <div className="mt-0.5 truncate font-mono text-base font-bold tracking-wide text-slate-900 dark:text-white">
                            {s.gameId}
                          </div>
                        ) : (
                          <div className="mt-0.5 truncate font-mono text-xs text-emerald-700/80 dark:text-emerald-300/80">
                            Waiting for Game ID from logs...
                          </div>
                        )}
                      </div>
                      {s.gameId ? (
                        <button
                          type="button"
                          onClick={() => copyText(`gid-${s.id}`, s.gameId!)}
                          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-emerald-500 px-3 text-xs font-bold leading-none text-slate-950 transition hover:bg-emerald-400"
                        >
                          {copiedId === `gid-${s.id}` ? (
                            <>
                              <Check className="h-3.5 w-3.5" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" />
                              <span>Copy ID</span>
                            </>
                          )}
                        </button>
                      ) : null}
                    </div>
                  ) : null}

                  {/* Address Card */}
                  <div className="mt-3 flex min-w-0 items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/90 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900/70">
                    <div className="min-w-0">
                      <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        {networkMode === "lan" ? "LAN Address" : "Public Address"}
                      </div>
                      <div className="truncate font-mono text-sm font-bold text-slate-900 dark:text-white">
                        {addr}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyText(s.id, addr)}
                      className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold leading-none text-slate-700 shadow-xs transition hover:border-indigo-400 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      {copiedId === s.id ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-500" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Telemetry Progress Bars */}
                  <div className="mt-4 space-y-2.5 rounded-2xl border border-slate-200/60 bg-white/50 p-3.5 dark:border-slate-800/70 dark:bg-slate-900/40">
                    <div>
                      <div className="mb-1 flex items-center justify-between text-[11px]">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-slate-600 dark:text-slate-300">
                          <Users className="h-3.5 w-3.5 text-indigo-500" />
                          Players
                        </span>
                        <span className="font-mono font-semibold text-slate-800 dark:text-slate-100">
                          {s.playerCount} / {s.maxPlayers}
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-800">
                        <div
                          className="h-full rounded-full bg-indigo-500 transition-all"
                          style={{ width: `${online ? playerPct : 0}%` }}
                        />
                      </div>
                    </div>

                    <div>
                      <div className="mb-1 flex items-center justify-between text-[11px]">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-slate-600 dark:text-slate-300">
                          <HardDrive className="h-3.5 w-3.5 text-emerald-500" />
                          Memory
                        </span>
                        <span className="font-mono font-semibold text-slate-800 dark:text-slate-100">
                          {online || booting
                            ? `${formatGb(memUsed)} / ${formatGb(memLimit)} GB`
                            : `0.0 / ${formatGb(s.ramLimitMb)} GB`}
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-800">
                        <div
                          className={cn(
                            "h-full rounded-full transition-all",
                            memPct >= 85
                              ? "bg-rose-500"
                              : memPct >= 70
                                ? "bg-amber-500"
                                : "bg-emerald-500"
                          )}
                          style={{ width: `${online || booting ? memPct : 0}%` }}
                        />
                      </div>
                    </div>

                    <div>
                      <div className="mb-1 flex items-center justify-between text-[11px]">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-slate-600 dark:text-slate-300">
                          <Cpu className="h-3.5 w-3.5 text-sky-500" />
                          CPU
                        </span>
                        <span className="font-mono font-semibold text-slate-800 dark:text-slate-100">
                          {online || booting ? `${cpuPct.toFixed(1)}%` : "0.0%"}
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-800">
                        <div
                          className={cn(
                            "h-full rounded-full transition-all",
                            cpuPct >= 85
                              ? "bg-rose-500"
                              : cpuPct >= 60
                                ? "bg-amber-500"
                                : "bg-sky-500"
                          )}
                          style={{ width: `${online || booting ? Math.max(cpuPct > 0 ? 2 : 0, cpuPct) : 0}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Mods / Join Pack */}
                  {s.joinPackUrl || s.mods.length > 0 ? (
                    <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                      {s.joinPackUrl ? (
                        <a
                          href={s.joinPackUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-indigo-500/35 bg-indigo-500/10 px-2.5 text-[11px] font-semibold leading-none text-indigo-700 hover:bg-indigo-500/20 dark:text-indigo-300"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>Mod Pack</span>
                        </a>
                      ) : null}
                      {s.mods.length > 0 ? (
                        <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                          <Package className="h-3.5 w-3.5" />
                          {s.mods.length} mod{s.mods.length === 1 ? "" : "s"}
                        </span>
                      ) : null}
                    </div>
                  ) : null}

                  {/* Action Bar */}
                  <div className="mt-auto flex flex-wrap items-center gap-2 pt-4">
                    <button
                      type="button"
                      onClick={() => copyText(`guide-${s.id}`, buildJoinGuide(s))}
                      className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white/85 px-3.5 text-xs font-semibold leading-none text-slate-700 transition hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-900/75 dark:text-slate-200"
                    >
                      {copiedId === `guide-${s.id}` ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-500" />
                          <span>Guide Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          <span>Copy Join Guide</span>
                        </>
                      )}
                    </button>

                    {online && steamConnectUrl ? (
                      <a
                        href={steamConnectUrl}
                        className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 text-xs font-bold leading-none text-slate-950 transition hover:bg-emerald-400"
                      >
                        <Play className="h-3.5 w-3.5" />
                        <span>Launch Steam</span>
                      </a>
                    ) : null}

                    {!online && !booting && (canWake || isAdmin) ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleWake(s)}
                        className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 text-xs font-bold leading-none text-slate-950 transition hover:bg-emerald-400 disabled:opacity-60"
                      >
                        {isBusy && busyAction === "wake" ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Play className="h-3.5 w-3.5" />
                        )}
                        <span>{isBusy && busyAction === "wake" ? "Waking..." : "Wake"}</span>
                      </button>
                    ) : null}

                    {(online || booting) && isAdmin ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleStop(s)}
                        className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 text-xs font-semibold leading-none text-rose-700 transition hover:bg-rose-500/20 disabled:opacity-60 dark:text-rose-300"
                      >
                        {isBusy && busyAction === "stop" ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Square className="h-3.5 w-3.5" />
                        )}
                        <span>{isBusy && busyAction === "stop" ? "Stopping..." : "Stop"}</span>
                      </button>
                    ) : null}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
