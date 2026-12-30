"use client";

import React, { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  Activity,
  Check,
  Clock,
  Copy,
  Cpu,
  Download,
  HardDrive,
  KeyRound,
  Loader2,
  Package,
  Play,
  RefreshCw,
  Server,
  Square,
  Users,
} from "lucide-react";
import { ColorSwipeHeading } from "@/components/motion/ColorSwipeHeading";
import { DecryptedText } from "@/components/motion/DecryptedText";
import { SpringRollNumber } from "@/components/motion/SpringRollNumber";
import { cn, isPublicAddress } from "@/lib/utils";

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
  publicAddr: string;
  companionPort: number | null;
  companionLabel: string | null;
  steamConnectUrls?: {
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

function formatVersionLabel(flavor: string, version: string): string {
  const f = (flavor || "").trim();
  const v = (version || "").trim();
  if (!f) return v || "latest";
  if (!v || f.toLowerCase() === v.toLowerCase()) return f;
  return `${f} ${v}`;
}

function formatPublicHostPort(publicAddr: string, port: number): string | null {
  if (!isPublicAddress(publicAddr)) return null;
  const trimmed = publicAddr.trim();
  return trimmed.includes(":") ? trimmed : `${trimmed}:${port}`;
}

export default function StatusPage() {
  const [servers, setServers] = useState<StatusServerItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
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

  const copyText = (key: string, value: string) => {
    navigator.clipboard.writeText(value);
    setCopiedId(key);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const buildJoinGuide = (s: StatusServerItem) => {
    const publicHost = formatPublicHostPort(s.publicAddr, s.hostPort);
    const lines = [
      `${s.name} (${s.catalogName})`,
      s.gameId
        ? `Session Game ID: ${s.gameId}`
        : publicHost
          ? `Address: ${publicHost}`
          : s.catalogId === "core-keeper"
            ? "Join via Session Game ID (no IP required)"
            : "Public address not configured",
      `Version: ${formatVersionLabel(s.flavor, s.version)}`,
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
    <div className="min-h-[calc(100dvh-4rem)] bg-[#f8f9fb] pb-24 text-[#0f1115] dark:bg-[#0a0b0e] dark:text-[#f0f2f5]">
      <div className="mx-auto max-w-6xl px-4 pt-10 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#e2e5ea] pb-6 dark:border-[#252a34]">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#e2e5ea] bg-white px-2.5 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#4b5563] dark:border-[#252a34] dark:bg-[#111318] dark:text-[#9aa3b2]">
              <span
                className={cn(
                  "h-1.5 w-1.5 rounded-full",
                  onlineCount > 0 ? "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.75)]" : "bg-zinc-400 dark:bg-zinc-600"
                )}
              />
              <span>
                {loading ? "CHECKING" : `${onlineCount} / ${totalCount} ONLINE`}
              </span>
            </div>
            <ColorSwipeHeading
              as="h1"
              accent="gradient"
              className="mt-3 font-display text-3xl font-semibold tracking-tight text-[#0f1115] dark:text-[#f0f2f5] sm:text-4xl"
            >
              Game Server Status
            </ColorSwipeHeading>
            <p className="mt-1.5 text-sm text-[#4b5563] dark:text-[#9aa3b2]">
              Live telemetry, direct join codes, and auto-sleep status for self-hosted servers.
            </p>
          </div>

          <button
            type="button"
            disabled={refreshing}
            onClick={() => loadStatus("manual")}
            className="inline-flex h-10 shrink-0 items-center gap-2 rounded-lg border border-[#e2e5ea] bg-white px-3.5 text-xs font-semibold leading-none text-[#0f1115] transition hover:border-[#cfd5de] hover:bg-[#f3f4f6] disabled:opacity-50 dark:border-[#252a34] dark:bg-[#111318] dark:text-[#f0f2f5] dark:hover:border-[#323946] dark:hover:bg-[#171a21]"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", refreshing && "animate-spin")} />
            <span>Refresh</span>
          </button>
        </div>

        {/* 3-Card KPI Strip */}
        <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="flex min-w-0 items-center gap-3.5 rounded-xl border border-[#e2e5ea] bg-white p-4 dark:border-[#252a34] dark:bg-[#111318]">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#e2e5ea] bg-[#f3f4f6] text-[#4b5563] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2]">
              <Server className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="truncate text-[11px] font-medium uppercase tracking-wider text-[#6b7280]">
                Active Servers
              </div>
              <div className="mt-0.5 flex h-7 items-center font-mono text-xl font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
                {loading ? (
                  <span className="shimmer inline-block h-6 w-16 rounded-md" />
                ) : (
                  <span className="inline-flex items-center gap-1">
                    <SpringRollNumber value={onlineCount} />
                    <span className="text-[#6b7280]">/</span>
                    <SpringRollNumber value={totalCount} />
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex min-w-0 items-center gap-3.5 rounded-xl border border-[#e2e5ea] bg-white p-4 dark:border-[#252a34] dark:bg-[#111318]">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#e2e5ea] bg-[#f3f4f6] text-[#4b5563] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2]">
              <Users className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="truncate text-[11px] font-medium uppercase tracking-wider text-[#6b7280]">
                Players Online
              </div>
              <div className="mt-0.5 flex h-7 items-center font-mono text-xl font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
                {loading ? (
                  <span className="shimmer inline-block h-6 w-10 rounded-md" />
                ) : (
                  <SpringRollNumber value={totalPlayers} />
                )}
              </div>
            </div>
          </div>

          <div className="flex min-w-0 items-center gap-3.5 rounded-xl border border-[#e2e5ea] bg-white p-4 dark:border-[#252a34] dark:bg-[#111318]">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#e2e5ea] bg-[#f3f4f6] text-[#4b5563] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2]">
              <Clock className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="truncate text-[11px] font-medium uppercase tracking-wider text-[#6b7280]">
                Auto-Sleep Policy
              </div>
              <div className="mt-0.5 flex h-7 items-center truncate font-mono text-xl font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
                {loading ? (
                  <span className="shimmer inline-block h-6 w-20 rounded-md" />
                ) : (
                  <span className="inline-flex items-center">
                    <SpringRollNumber value={autoSleepMin} />
                    <span>m Idle</span>
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        {message ? (
          <div
            className={cn(
              "mt-4 rounded-lg border px-4 py-3 text-xs font-medium",
              message.type === "error"
                ? "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300"
                : "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
            )}
          >
            {message.text}
          </div>
        ) : null}

        {/* Server Cards */}
        {loading ? (
          <div className="mt-6 grid gap-4 lg:grid-cols-2">
            {Array.from({ length: 2 }).map((_, idx) => (
              <div
                key={idx}
                className="h-80 shimmer rounded-xl border border-[#e2e5ea] bg-[#f3f4f6] dark:border-[#252a34] dark:bg-[#111318]"
              />
            ))}
          </div>
        ) : servers.length === 0 ? (
          <div className="mt-6 rounded-xl border border-[#e2e5ea] bg-white p-12 text-center dark:border-[#252a34] dark:bg-[#111318]">
            <Activity className="mx-auto h-7 w-7 text-[#6b7280]" />
            <p className="mt-3 font-display text-base font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
              No servers configured yet
            </p>
            <p className="mt-1 text-sm text-[#6b7280]">
              Create a game server from the Servers dashboard to monitor it here.
            </p>
          </div>
        ) : (
          <div className="mt-6 grid gap-4 lg:grid-cols-2">
            {servers.map((s) => {
              const online = s.status === "online";
              const booting = s.status === "booting";
              const publicHost = formatPublicHostPort(s.publicAddr, s.hostPort);
              const steamConnectUrl = publicHost ? s.steamConnectUrls?.public ?? null : null;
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
              const versionLabel = formatVersionLabel(s.flavor, s.version);
              const isBusy = busyId === s.id;

              return (
                <motion.article
                  key={s.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.22, ease: "easeOut" }}
                  className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-[#e2e5ea] bg-white p-5 transition-colors hover:border-blue-500/35 dark:border-[#252a34] dark:bg-[#111318] dark:hover:border-blue-500/35"
                >
                  {/* Top Row */}
                  <div className="flex min-w-0 items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={cn(
                            "inline-flex h-5 items-center gap-1.5 rounded-full border px-2.5 font-mono text-[10px] font-semibold leading-none uppercase tracking-wider",
                            online
                              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                              : booting
                                ? "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400"
                                : "border-[#e2e5ea] bg-[#f3f4f6] text-[#6b7280] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2]"
                          )}
                        >
                          <span
                            className={cn(
                              "h-1.5 w-1.5 rounded-full",
                              online
                                ? "animate-pulse bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.85)]"
                                : booting
                                  ? "animate-pulse bg-amber-500"
                                  : "bg-zinc-400 dark:bg-zinc-600"
                            )}
                          />
                          {online ? "Online" : booting ? "Booting" : "Sleeping"}
                        </span>

                        {online && s.stats?.uptime ? (
                          <span className="truncate font-mono text-[11px] text-[#6b7280]">
                            {s.stats.uptime}
                          </span>
                        ) : null}
                      </div>

                      <h2 className="mt-2 truncate font-display text-xl font-semibold tracking-tight text-[#0f1115] dark:text-[#f0f2f5]">
                        {s.name}
                      </h2>
                      <p className="truncate text-xs text-[#6b7280] dark:text-[#9aa3b2]">
                        {s.catalogName} · {versionLabel}
                      </p>
                    </div>

                    <span
                      className={cn(
                        "inline-flex h-6 shrink-0 items-center gap-1 rounded-lg border px-2.5 font-mono text-[10px] font-semibold leading-none uppercase tracking-wide",
                        online && !s.pinAwake && s.playerCount === 0 && remainingSec !== null
                          ? "border-amber-500/35 bg-amber-500/12 text-amber-700 dark:text-amber-400"
                          : "border-[#e2e5ea] bg-[#f3f4f6] text-[#4b5563] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2]"
                      )}
                    >
                      <Clock className="h-3 w-3" />
                      {s.pinAwake ? (
                        <span>Pinned</span>
                      ) : online && s.playerCount === 0 && remainingSec !== null ? (
                        <span>AUTO-SLEEP · {formatCountdown(remainingSec)}</span>
                      ) : (
                        <span>{s.idleTimeoutMinutes}m IDLE</span>
                      )}
                    </span>
                  </div>

                  {s.motd ? (
                    <p className="mt-2 truncate text-xs text-[#4b5563] dark:text-[#9aa3b2]">
                      {s.motd}
                    </p>
                  ) : null}

                  {/* Session Game ID Card */}
                  {(isCoreKeeper || s.gameId) && (online || booting) ? (
                    <div className="mt-4 flex min-w-0 items-center justify-between gap-3 rounded-lg border border-emerald-500/30 bg-emerald-500/[0.06] px-3.5 py-3">
                      <div className="min-w-0">
                        <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                          Session Game ID
                        </div>
                        {s.gameId ? (
                          <div className="mt-0.5 truncate font-mono text-base font-semibold tracking-wide text-[#0f1115] dark:text-[#f0f2f5]">
                            <DecryptedText text={s.gameId} trigger="both" intervalMs={35} />
                          </div>
                        ) : (
                          <div className="mt-0.5 truncate font-mono text-xs text-[#6b7280] dark:text-[#9aa3b2]">
                            Waiting for Game ID from logs...
                          </div>
                        )}
                      </div>
                      {s.gameId ? (
                        <button
                          type="button"
                          onClick={() => copyText(`gid-${s.id}`, s.gameId!)}
                          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-[#3b82f6] px-3 text-xs font-semibold leading-none text-white shadow-sm shadow-blue-500/20 transition hover:bg-[#2563eb] active:scale-[0.98]"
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

                  {/* Public Address / Direct Join Card (NEVER shows private LAN IP) */}
                  <div className="mt-3 flex min-w-0 items-center justify-between gap-3 rounded-lg border border-[#e2e5ea] bg-[#f3f4f6] px-3.5 py-2.5 dark:border-[#252a34] dark:bg-[#171a21]">
                    <div className="min-w-0">
                      <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#6b7280]">
                        {publicHost
                          ? "Public Address"
                          : isCoreKeeper
                            ? "Direct Join"
                            : "Public Address"}
                      </div>
                      {publicHost ? (
                        <div className="truncate font-mono text-sm font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
                          {publicHost}
                        </div>
                      ) : isCoreKeeper ? (
                        <div className="flex items-center gap-1.5 truncate text-xs font-medium text-[#4b5563] dark:text-[#9aa3b2]">
                          <KeyRound className="h-3.5 w-3.5 shrink-0 text-[#6b7280]" />
                          <span className="truncate">Join via Session Game ID (no IP required)</span>
                        </div>
                      ) : (
                        <div className="truncate text-xs text-[#6b7280]">Not configured</div>
                      )}
                    </div>
                    {publicHost ? (
                      <button
                        type="button"
                        onClick={() => copyText(s.id, publicHost)}
                        className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-[#e2e5ea] bg-white px-3 text-xs font-semibold leading-none text-[#0f1115] transition hover:border-[#cfd5de] dark:border-[#323946] dark:bg-[#111318] dark:text-[#f0f2f5]"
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
                    ) : null}
                  </div>

                  {/* Telemetry Progress Bars */}
                  <div className="mt-4 space-y-2.5 rounded-lg border border-[#e2e5ea] bg-[#f8f9fb] p-3.5 dark:border-[#252a34] dark:bg-[#0d0f13]">
                    <div>
                      <div className="mb-1 flex items-center justify-between text-[11px]">
                        <span className="inline-flex items-center gap-1.5 font-medium text-[#4b5563] dark:text-[#9aa3b2]">
                          <Users className="h-3.5 w-3.5 text-blue-500 dark:text-blue-400" />
                          Players
                        </span>
                        <span className="font-mono font-medium text-[#0f1115] dark:text-[#f0f2f5]">
                          {s.playerCount} / {s.maxPlayers}
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#e2e5ea] dark:bg-[#252a34]">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-blue-500 to-cyan-400 transition-[width] duration-300 ease-out"
                          style={{ width: `${online ? playerPct : 0}%` }}
                        />
                      </div>
                    </div>

                    <div>
                      <div className="mb-1 flex items-center justify-between text-[11px]">
                        <span className="inline-flex items-center gap-1.5 font-medium text-[#4b5563] dark:text-[#9aa3b2]">
                          <HardDrive className="h-3.5 w-3.5 text-emerald-500 dark:text-emerald-400" />
                          Memory
                        </span>
                        <span className="font-mono font-medium text-[#0f1115] dark:text-[#f0f2f5]">
                          {online || booting
                            ? `${formatGb(memUsed)} / ${formatGb(memLimit)} GB`
                            : `0.0 / ${formatGb(s.ramLimitMb)} GB`}
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#e2e5ea] dark:bg-[#252a34]">
                        <div
                          className={cn(
                            "h-full rounded-full transition-all",
                            memPct >= 85
                              ? "bg-rose-500"
                              : memPct >= 70
                                ? "bg-amber-500"
                                : "bg-gradient-to-r from-emerald-500 to-teal-400"
                          )}
                          style={{ width: `${online || booting ? memPct : 0}%` }}
                        />
                      </div>
                    </div>

                    <div>
                      <div className="mb-1 flex items-center justify-between text-[11px]">
                        <span className="inline-flex items-center gap-1.5 font-medium text-[#4b5563] dark:text-[#9aa3b2]">
                          <Cpu className="h-3.5 w-3.5 text-amber-500 dark:text-amber-400" />
                          CPU
                        </span>
                        <span className="font-mono font-medium text-[#0f1115] dark:text-[#f0f2f5]">
                          {online || booting ? `${cpuPct.toFixed(1)}%` : "0.0%"}
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#e2e5ea] dark:bg-[#252a34]">
                        <div
                          className={cn(
                            "h-full rounded-full transition-all",
                            cpuPct >= 85
                              ? "bg-rose-500"
                              : cpuPct >= 60
                                ? "bg-amber-500"
                                : "bg-gradient-to-r from-amber-500 to-orange-400"
                          )}
                          style={{
                            width: `${online || booting ? Math.max(cpuPct > 0 ? 2 : 0, cpuPct) : 0}%`,
                          }}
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
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#e2e5ea] bg-[#f3f4f6] px-2.5 text-[11px] font-medium leading-none text-[#0f1115] hover:border-[#cfd5de] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#f0f2f5]"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>Mod Pack</span>
                        </a>
                      ) : null}
                      {s.mods.length > 0 ? (
                        <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#6b7280]">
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
                      className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#e2e5ea] bg-white px-3.5 text-xs font-semibold leading-none text-[#0f1115] transition hover:border-[#cfd5de] hover:bg-[#f3f4f6] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#f0f2f5] dark:hover:border-[#323946] dark:hover:bg-[#1e222b]"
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
                        className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#3b82f6] px-3.5 text-xs font-semibold leading-none text-white shadow-sm shadow-blue-500/20 transition hover:bg-[#2563eb] active:scale-[0.98]"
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
                        className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#3b82f6] px-3.5 text-xs font-semibold leading-none text-white shadow-sm shadow-blue-500/20 transition hover:bg-[#2563eb] active:scale-[0.98] disabled:opacity-60"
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
                        className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 text-xs font-semibold leading-none text-rose-700 transition hover:bg-rose-500/15 disabled:opacity-60 dark:text-rose-400"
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
                </motion.article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
