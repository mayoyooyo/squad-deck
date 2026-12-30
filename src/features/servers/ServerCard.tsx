"use client";

import { SpringRollNumber } from "@/components/motion/SpringRollNumber";

import React, { useState } from "react";
import {
  Activity,
  AlertTriangle,
  Archive,
  ArrowDownCircle,
  Check,
  Clock,
  Code2,
  Copy,
  Cpu,
  ExternalLink,
  HardDrive,
  Loader2,
  Lock,
  Moon,
  Pencil,
  Pin,
  Play,
  RotateCw,
  Share2,
  Square,
  Terminal,
  Trash2,
  Users,
} from "lucide-react";
import { cn, isPublicAddress } from "@/lib/utils";
import type { ContainerStatsInfo, HostedServerItem } from "./types";

interface ServerCardProps {
  server: HostedServerItem;
  stats?: ContainerStatsInfo | null;
  busy: boolean;
  busyAction?: string | null;
  copiedId: string | null;
  onCopy: (key: string, value: string) => void;
  onCopyGuide: (srv: HostedServerItem) => void;
  onAction: (id: string, action: "start" | "stop" | "restart" | "pin" | "unpin") => void;
  onUpdateImage: (srv: HostedServerItem) => void;
  onEdit: (srv: HostedServerItem) => void;
  onBackups: (srv: HostedServerItem) => void;
  onConsole: (srv: HostedServerItem) => void;
  onCompose: (srv: HostedServerItem) => void;
  onExportJson: (srv: HostedServerItem) => void;
  onClone: (srv: HostedServerItem) => void;
  onDelete: (srv: HostedServerItem) => void;
}

function formatCountdown(sec: number): string {
  const safe = Math.max(0, Math.round(sec));
  if (safe < 60) return `Auto-sleep in ${safe}s`;
  const mins = Math.ceil(safe / 60);
  if (mins >= 60) {
    const hrs = Math.floor(mins / 60);
    const rem = mins % 60;
    return `Auto-sleep in ${hrs}h${rem > 0 ? ` ${rem}m` : ""}`;
  }
  return `Auto-sleep in ${mins}m`;
}

function formatVersionLabel(flavor: string, version: string): string {
  const f = (flavor || "").trim();
  const v = (version || "").trim();
  if (!f) return v || "latest";
  if (!v) return f;
  if (f.toLowerCase() === v.toLowerCase()) return v;
  return `${f} · ${v}`;
}

export function ServerCard({
  server: srv,
  stats,
  busy,
  busyAction,
  copiedId,
  onCopy,
  onCopyGuide,
  onAction,
  onUpdateImage,
  onEdit,
  onBackups,
  onConsole,
  onCompose,
  onExportJson,
  onClone,
  onDelete,
}: ServerCardProps) {
  const [copiedGameId, setCopiedGameId] = useState(false);

  const isOnline = srv.status === "online";
  const isBooting = srv.status === "booting";
  const isSleeping = srv.status === "sleeping";
  const isActive = isOnline || isBooting;

  const liveStats = stats ?? srv.stats ?? null;
  const liveGameId = srv.catalogId === "core-keeper" && isActive ? srv.gameId || null : null;

  const validPublicHost = isPublicAddress(srv.publicAddr || "") ? (srv.publicAddr || "").trim() : "";
  const addr = validPublicHost
    ? validPublicHost.includes(":")
      ? validPublicHost
      : `${validPublicHost}:${srv.hostPort}`
    : "";

  const steamConnectUrl = validPublicHost ? srv.steamConnectUrls?.public ?? null : null;
  const companionHref =
    srv.companionPort && validPublicHost
      ? `http://${validPublicHost.split(":")[0]}:${srv.companionPort}`
      : "";

  const statusLabel = isOnline
    ? "Online"
    : isBooting
      ? "Booting"
      : isSleeping
        ? "Sleeping"
        : "Stopped";

  const memUsageMb = liveStats?.memUsageMb ?? 0;
  const memLimitMb = liveStats?.memLimitMb || srv.ramLimitMb;
  const memPct = memLimitMb > 0 ? Math.min(100, Math.round((memUsageMb / memLimitMb) * 100)) : 0;

  const showAutoSleepCountdown =
    isActive &&
    !srv.pinAwake &&
    srv.playerCount === 0 &&
    typeof srv.autoSleepRemainingSec === "number" &&
    srv.autoSleepRemainingSec >= 0;

  const handleCopyGameId = () => {
    if (!liveGameId) return;
    void navigator.clipboard.writeText(liveGameId);
    setCopiedGameId(true);
    setTimeout(() => setCopiedGameId(false), 1600);
  };

  const isActionBusy = (act: string) => busy && busyAction === act;
  const versionLabel = formatVersionLabel(srv.flavor, srv.version);

  return (
    <article
      className={cn(
        "flex min-w-0 flex-col overflow-hidden rounded-2xl border bg-white p-5 transition duration-200 hover:-translate-y-0.5 dark:bg-[#111318]",
        isOnline
          ? srv.catalogId === "core-keeper"
            ? "border-blue-500/35 hover:border-blue-500/60"
            : "border-[#cfd5de] hover:border-blue-500/45 dark:border-[#323946]"
          : isBooting
            ? "border-amber-500/40 dark:border-amber-500/35"
            : "border-[#e2e5ea] hover:border-[#cfd5de] dark:border-[#252a34] dark:hover:border-[#323946]"
      )}
    >
      {/* Top Header */}
      <div className="flex min-w-0 items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cn(
                "inline-flex h-5 items-center gap-1.5 rounded-full px-2 font-mono text-[10px] font-semibold uppercase leading-none tracking-wide",
                isOnline
                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                  : isBooting
                    ? "bg-amber-500/15 text-amber-700 dark:text-amber-400"
                    : "bg-[#f3f4f6] text-[#6b7280] dark:bg-[#171a21] dark:text-[#9aa3b2]"
              )}
            >
              {isSleeping ? (
                <Moon className="h-3 w-3" />
              ) : (
                <span
                  className={cn(
                    "h-1.5 w-1.5 rounded-full",
                    isOnline
                      ? "bg-emerald-500"
                      : isBooting
                        ? "animate-pulse bg-amber-500"
                        : "bg-[#6b7280]"
                  )}
                />
              )}
              {statusLabel}
            </span>

            <span className="truncate font-mono text-[11px] text-[#6b7280] dark:text-[#9aa3b2]">
              {versionLabel}
            </span>

            {srv.hasPassword ? (
              <span className="inline-flex h-5 items-center gap-0.5 rounded-md bg-amber-500/12 px-1.5 font-mono text-[10px] font-medium leading-none text-amber-700 dark:text-amber-400">
                <Lock className="h-2.5 w-2.5" />
                PW
              </span>
            ) : null}

            {srv.pinAwake ? (
              <span className="inline-flex h-5 items-center gap-0.5 rounded-md bg-amber-500/12 px-1.5 font-mono text-[10px] font-medium leading-none text-amber-700 dark:text-amber-400">
                <Pin className="h-2.5 w-2.5" />
                Pinned
              </span>
            ) : null}
          </div>

          <h3 className="mt-2 truncate font-display text-lg font-semibold tracking-tight text-[#0f1115] dark:text-[#f0f2f5]">
            {srv.name}
          </h3>
          <p className="truncate text-xs text-[#6b7280] dark:text-[#9aa3b2]">
            {srv.catalogName} · <code className="font-mono">{srv.containerName}</code>
          </p>
        </div>

        {/* Utility Icon Actions */}
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            disabled={busy}
            title="Edit configuration"
            onClick={() => onEdit(srv)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#e2e5ea] bg-white text-[#4b5563] transition hover:border-[#cfd5de] hover:text-[#0f1115] disabled:opacity-50 dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2] dark:hover:border-[#323946] dark:hover:text-[#f0f2f5]"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={busy}
            title="Clone server"
            onClick={() => onClone(srv)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#e2e5ea] bg-white text-[#4b5563] transition hover:border-[#cfd5de] hover:text-[#0f1115] disabled:opacity-50 dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2] dark:hover:border-[#323946] dark:hover:text-[#f0f2f5]"
          >
            {isActionBusy("clone") ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
          </button>
          <button
            type="button"
            title="Docker Compose YAML"
            onClick={() => onCompose(srv)}
            className="hidden h-8 w-8 items-center justify-center rounded-lg border border-[#e2e5ea] bg-white text-[#4b5563] transition hover:border-[#cfd5de] hover:text-[#0f1115] sm:inline-flex dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2] dark:hover:border-[#323946] dark:hover:text-[#f0f2f5]"
          >
            <Code2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Export JSON"
            onClick={() => onExportJson(srv)}
            className="hidden h-8 w-8 items-center justify-center rounded-lg border border-[#e2e5ea] bg-white text-[#4b5563] transition hover:border-[#cfd5de] hover:text-[#0f1115] sm:inline-flex dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2] dark:hover:border-[#323946] dark:hover:text-[#f0f2f5]"
          >
            <ArrowDownCircle className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={busy}
            title="Delete server"
            onClick={() => onDelete(srv)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#e2e5ea] bg-white text-[#6b7280] transition hover:border-rose-500/40 hover:text-rose-500 disabled:opacity-50 dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2] dark:hover:border-rose-500/40 dark:hover:text-rose-400"
          >
            {isActionBusy("delete") ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-rose-500" />
            ) : (
              <Trash2 className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Crash Alert */}
      {srv.crash ? (
        <div className="mt-3 flex min-w-0 items-start gap-2 overflow-hidden rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-700 dark:text-rose-400">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <div className="min-w-0 flex-1">
            <span className="font-semibold">
              {srv.crash.oomKilled
                ? "Stopped due to Out-of-Memory (OOM Killed)"
                : `Exited unexpectedly (code ${srv.crash.exitCode})`}
            </span>
            {srv.crash.error ? (
              <div className="truncate font-mono text-[10px] opacity-85">{srv.crash.error}</div>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Prominent Core Keeper Game ID Copy Badge */}
      {liveGameId ? (
        <div className="mt-3 flex min-w-0 flex-wrap items-center justify-between gap-2 overflow-hidden rounded-xl border border-emerald-500/30 bg-emerald-500/[0.08] px-3.5 py-2.5">
          <div className="min-w-0 flex-1">
            <div className="truncate font-mono text-[10px] font-semibold uppercase tracking-wider text-emerald-700/85 dark:text-emerald-400/85">
              Session Game ID
            </div>
            <div className="truncate font-mono text-sm font-semibold tracking-wide text-emerald-800 dark:text-emerald-300">
              {liveGameId}
            </div>
          </div>
          <button
            type="button"
            onClick={handleCopyGameId}
            className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#3b82f6] px-3 text-xs font-semibold leading-none text-white shadow-sm shadow-blue-500/20 transition hover:bg-[#2563eb]"
          >
            {copiedGameId ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-500" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>Copy ID</span>
              </>
            )}
          </button>
        </div>
      ) : srv.catalogId === "core-keeper" && isBooting ? (
        <div className="mt-3 flex min-w-0 items-center gap-2 overflow-hidden rounded-xl border border-amber-500/30 bg-amber-500/[0.08] px-3.5 py-2 font-mono text-[11px] text-amber-700 dark:text-amber-400">
          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
          <span className="truncate">Waiting for Session Game ID...</span>
        </div>
      ) : null}

      {/* Public Address / Direct Join Box */}
      <div className="mt-3 flex min-w-0 flex-wrap items-center justify-between gap-2 overflow-hidden rounded-xl border border-[#e2e5ea] bg-[#f3f4f6] px-3.5 py-2.5 dark:border-[#252a34] dark:bg-[#171a21]">
        <div className="min-w-0 flex-1">
          <div className="truncate font-mono text-[10px] font-medium uppercase tracking-wider text-[#6b7280]">
            {validPublicHost
              ? `PUBLIC ADDRESS (${srv.protocol.toUpperCase()})`
              : srv.catalogId === "core-keeper"
                ? "DIRECT JOIN"
                : "PUBLIC ADDRESS"}
          </div>
          {validPublicHost ? (
            <div className="truncate font-mono text-sm font-medium text-[#0f1115] dark:text-[#f0f2f5]">
              {addr}
            </div>
          ) : srv.catalogId === "core-keeper" ? (
            <div className="truncate text-xs font-medium text-[#4b5563] dark:text-[#9aa3b2]">
              Join via Session Game ID (no IP required)
            </div>
          ) : (
            <div className="truncate text-xs italic text-[#6b7280]">
              Public address not set
            </div>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {validPublicHost ? (
            <button
              type="button"
              onClick={() => onCopy(srv.id, addr)}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-[#e2e5ea] bg-white px-3 text-xs font-medium leading-none text-[#0f1115] transition hover:border-[#cfd5de] dark:border-[#252a34] dark:bg-[#111318] dark:text-[#f0f2f5] dark:hover:border-[#323946]"
            >
              {copiedId === srv.id ? (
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
          <button
            type="button"
            onClick={() => onCopyGuide(srv)}
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-[#e2e5ea] bg-white px-3 text-xs font-medium leading-none text-[#0f1115] transition hover:border-[#cfd5de] dark:border-[#252a34] dark:bg-[#111318] dark:text-[#f0f2f5] dark:hover:border-[#323946]"
          >
            {copiedId === `guide-${srv.id}` ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-500" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Share2 className="h-3.5 w-3.5" />
                <span>Join Guide</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Specs & Auto-Sleep Countdown */}
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 font-mono text-xs text-[#6b7280] dark:text-[#9aa3b2]">
        <span className="inline-flex items-center gap-1">
          <HardDrive className="h-3.5 w-3.5" />
          {(srv.ramLimitMb / 1024).toFixed(1).replace(/\.0$/, "")} GB RAM
        </span>
        <span className="inline-flex items-center gap-1">
          <Cpu className="h-3.5 w-3.5" />
          {srv.cpuLimit} vCPU
        </span>
        <span className="inline-flex items-center gap-1">
          <Users className="h-3.5 w-3.5" />
          <SpringRollNumber value={srv.playerCount} />/<SpringRollNumber value={srv.maxPlayers} /> players
        </span>
        {showAutoSleepCountdown ? (
          <span className="inline-flex h-5 items-center justify-center gap-1 rounded-full bg-amber-500/12 px-2 font-medium leading-none text-amber-700 dark:text-amber-400">
            <Clock className="h-3 w-3" />
            {formatCountdown(srv.autoSleepRemainingSec!)}
          </span>
        ) : srv.pinAwake ? (
          <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400">
            <Pin className="h-3 w-3" />
            Pinned awake
          </span>
        ) : (
          <span className="inline-flex items-center gap-1">
            <Moon className="h-3 w-3" />
            Auto-sleep: {srv.idleTimeoutMinutes}m
          </span>
        )}
      </div>

      {/* Live Stats Strip */}
      {liveStats && isActive ? (
        <div className="mt-2.5 overflow-hidden rounded-xl border border-[#e2e5ea] bg-[#f3f4f6] px-3.5 py-2.5 dark:border-[#252a34] dark:bg-[#171a21]">
          <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] font-medium text-[#0f1115] dark:text-[#f0f2f5]">
            <span className="inline-flex items-center gap-1.5">
              <Activity className="h-3.5 w-3.5 text-emerald-500" />
              CPU <SpringRollNumber value={liveStats.cpuPct.toFixed(1).replace(/\.0$/, "")} />%
            </span>
            <span>
              RAM {(memUsageMb / 1024).toFixed(2)} / {(memLimitMb / 1024).toFixed(1)} GB ({memPct}%)
            </span>
            {liveStats.uptime ? (
              <span className="truncate font-normal text-[#6b7280] dark:text-[#9aa3b2]">
                Up {liveStats.uptime}
              </span>
            ) : null}
          </div>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#e2e5ea] dark:bg-[#252a34]">
            <div
              className={cn(
                "h-full rounded-full transition-all",
                memPct >= 88
                  ? "bg-rose-500"
                  : memPct >= 70
                    ? "bg-amber-500"
                    : "bg-[#4b5563] dark:bg-[#9aa3b2]"
              )}
              style={{ width: `${memPct}%` }}
            />
          </div>
        </div>
      ) : null}

      {/* Mods Pills */}
      {srv.mods.length > 0 ? (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {srv.mods.slice(0, 5).map((m) => (
            <span
              key={m}
              className="inline-flex h-5 max-w-full items-center truncate rounded-md border border-[#e2e5ea] bg-[#f3f4f6] px-2 font-mono text-[10px] font-medium leading-none text-[#4b5563] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2]"
            >
              {m}
            </span>
          ))}
          {srv.mods.length > 5 ? (
            <span className="font-mono text-[10px] text-[#6b7280]">
              +{srv.mods.length - 5} more
            </span>
          ) : null}
        </div>
      ) : null}

      {/* Action Buttons */}
      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#e2e5ea] pt-4 dark:border-[#252a34]">
        {!isActive ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => onAction(srv.id, "start")}
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-[#3b82f6] px-3.5 text-xs font-semibold leading-none text-white shadow-sm shadow-blue-500/20 transition hover:bg-[#2563eb] disabled:opacity-50"
          >
            {isActionBusy("start") ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Play className="h-3.5 w-3.5" />
            )}
            <span>{isActionBusy("start") ? "Starting..." : "Start"}</span>
          </button>
        ) : (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={() => onAction(srv.id, "stop")}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-rose-500/35 bg-rose-500/12 px-3.5 text-xs font-semibold leading-none text-rose-700 transition hover:bg-rose-500/20 disabled:opacity-50 dark:text-rose-400"
            >
              {isActionBusy("stop") ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Square className="h-3.5 w-3.5" />
              )}
              <span>{isActionBusy("stop") ? "Stopping..." : "Stop"}</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => onAction(srv.id, "restart")}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-[#e2e5ea] bg-white px-3 text-xs font-medium leading-none text-[#0f1115] transition hover:bg-[#f3f4f6] disabled:opacity-50 dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#f0f2f5] dark:hover:bg-[#1f242d]"
            >
              {isActionBusy("restart") ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RotateCw className="h-3.5 w-3.5" />
              )}
              <span>{isActionBusy("restart") ? "Restarting..." : "Restart"}</span>
            </button>
          </>
        )}

        <button
          type="button"
          onClick={() => onConsole(srv)}
          className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-[#e2e5ea] bg-white px-3 text-xs font-medium leading-none text-[#4b5563] transition hover:bg-[#f3f4f6] hover:text-[#0f1115] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2] dark:hover:bg-[#1f242d] dark:hover:text-[#f0f2f5]"
        >
          <Terminal className="h-3.5 w-3.5" />
          <span>Logs</span>
        </button>

        <button
          type="button"
          onClick={() => onBackups(srv)}
          className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-[#e2e5ea] bg-white px-3 text-xs font-medium leading-none text-[#4b5563] transition hover:bg-[#f3f4f6] hover:text-[#0f1115] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2] dark:hover:bg-[#1f242d] dark:hover:text-[#f0f2f5]"
        >
          <Archive className="h-3.5 w-3.5" />
          <span>Backups</span>
        </button>

        <button
          type="button"
          disabled={busy}
          onClick={() => onAction(srv.id, srv.pinAwake ? "unpin" : "pin")}
          className={cn(
            "inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-medium leading-none transition disabled:opacity-50",
            srv.pinAwake
              ? "border-amber-500/35 bg-amber-500/12 text-amber-700 dark:text-amber-400"
              : "border-[#e2e5ea] bg-white text-[#4b5563] hover:bg-[#f3f4f6] hover:text-[#0f1115] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2] dark:hover:bg-[#1f242d] dark:hover:text-[#f0f2f5]"
          )}
        >
          {isActionBusy("pin") || isActionBusy("unpin") ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Pin className="h-3.5 w-3.5" />
          )}
          <span>{srv.pinAwake ? "Pinned" : "Pin Awake"}</span>
        </button>

        <button
          type="button"
          disabled={busy}
          onClick={() => onUpdateImage(srv)}
          title="Pull latest Docker image & recreate (with pre-update backup)"
          className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-[#e2e5ea] bg-white px-3 text-xs font-medium leading-none text-[#4b5563] transition hover:bg-[#f3f4f6] hover:text-[#0f1115] disabled:opacity-50 dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2] dark:hover:bg-[#1f242d] dark:hover:text-[#f0f2f5]"
        >
          {isActionBusy("update") ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <ArrowDownCircle className="h-3.5 w-3.5" />
          )}
          <span>Update</span>
        </button>

        {steamConnectUrl && isOnline ? (
          <a
            href={steamConnectUrl}
            className="inline-flex h-9 items-center justify-center gap-1 rounded-lg border border-emerald-500/35 bg-emerald-500/12 px-3 text-xs font-semibold leading-none text-emerald-700 transition hover:bg-emerald-500/20 dark:text-emerald-400"
          >
            <Play className="h-3 w-3" />
            <span>Steam Join</span>
          </a>
        ) : null}

        {companionHref && srv.companionLabel ? (
          <a
            href={companionHref}
            target="_blank"
            rel="noreferrer"
            className="ml-auto inline-flex h-9 items-center justify-center gap-1 rounded-lg border border-[#e2e5ea] bg-[#f3f4f6] px-3 text-xs font-medium leading-none text-[#0f1115] transition hover:border-[#cfd5de] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#f0f2f5] dark:hover:border-[#323946]"
          >
            <span className="truncate">
              {srv.companionLabel}
              {srv.companionPort ? ` :${srv.companionPort}` : ""}
            </span>
            <ExternalLink className="h-3 w-3 shrink-0" />
          </a>
        ) : null}
      </div>
    </article>
  );
}
