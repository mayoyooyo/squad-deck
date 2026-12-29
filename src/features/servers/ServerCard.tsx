"use client";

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
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { ContainerStatsInfo, HostedServerItem, NetworkMode } from "./types";

interface ServerCardProps {
  server: HostedServerItem;
  stats?: ContainerStatsInfo | null;
  networkMode: NetworkMode;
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

function formatCountdown(sec: number, isTh: boolean): string {
  const safe = Math.max(0, Math.round(sec));
  if (safe < 60) {
    return isTh ? `พักอัตโนมัติใน ${safe} วิ` : `Auto-sleep in ${safe}s`;
  }
  const mins = Math.ceil(safe / 60);
  if (mins >= 60) {
    const hrs = Math.floor(mins / 60);
    const rem = mins % 60;
    return isTh
      ? `พักอัตโนมัติใน ${hrs} ชม.${rem > 0 ? ` ${rem} น.` : ""}`
      : `Auto-sleep in ${hrs}h${rem > 0 ? ` ${rem}m` : ""}`;
  }
  return isTh ? `พักอัตโนมัติใน ${mins} นาที` : `Auto-sleep in ${mins}m`;
}

export function ServerCard({
  server: srv,
  stats,
  networkMode,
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
  const { lang } = useI18n();
  const isTh = lang === "th";
  const [copiedGameId, setCopiedGameId] = useState(false);

  const isOnline = srv.status === "online";
  const isBooting = srv.status === "booting";
  const isSleeping = srv.status === "sleeping";
  const isActive = isOnline || isBooting;

  const liveStats = stats ?? srv.stats ?? null;
  const liveGameId = srv.catalogId === "core-keeper" && isActive ? srv.gameId || null : null;

  const host =
    networkMode === "lan"
      ? srv.lanIp
      : srv.publicAddr || (isTh ? "ยังไม่ได้ตั้งค่า Public / playit.gg" : "Configure Public / playit.gg");
  const isUnconfiguredPublic = networkMode === "public" && !srv.publicAddr;
  const addr =
    isUnconfiguredPublic || host.includes(":") ? host : `${host}:${srv.hostPort}`;

  const steamConnectUrl = srv.steamConnectUrls?.[networkMode] ?? null;
  const companionHost = networkMode === "lan" ? srv.lanIp : srv.publicAddr;
  const companionHref =
    srv.companionPort && companionHost ? `http://${companionHost}:${srv.companionPort}` : "";

  const statusLabel = isOnline
    ? isTh
      ? "ออนไลน์"
      : "Online"
    : isBooting
      ? isTh
        ? "กำลังเปิด..."
        : "Booting"
      : isSleeping
        ? isTh
          ? "พักอยู่ (Sleep)"
          : "Sleeping"
        : isTh
          ? "ปิดอยู่"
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

  return (
    <article
      className={cn(
        "bento-card flex flex-col rounded-3xl p-5 shadow-xs transition",
        isOnline
          ? "border-emerald-500/30 dark:border-emerald-500/25"
          : isBooting
            ? "border-amber-500/35 dark:border-amber-500/30"
            : ""
      )}
    >
      {/* Top Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wide",
                isOnline
                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                  : isBooting
                    ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                    : isSleeping
                      ? "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300"
                      : "bg-slate-200/80 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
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
                        : "bg-slate-400"
                  )}
                />
              )}
              {statusLabel}
            </span>

            <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
              {srv.flavor} · {srv.version}
            </span>

            {srv.hasPassword ? (
              <span className="inline-flex items-center gap-0.5 rounded-md bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                <Lock className="h-2.5 w-2.5" />
                {isTh ? "มีรหัส" : "PW"}
              </span>
            ) : null}

            {srv.pinAwake ? (
              <span className="inline-flex items-center gap-0.5 rounded-md bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                <Pin className="h-2.5 w-2.5" />
                {isTh ? "ปักหมุดเปิดตลอด" : "Pinned"}
              </span>
            ) : null}
          </div>

          <h3 className="mt-2 truncate font-display text-xl font-bold text-slate-900 dark:text-white">
            {srv.name}
          </h3>
          <p className="truncate text-xs text-slate-500 dark:text-slate-400">
            {srv.catalogName} · <code className="font-mono">{srv.containerName}</code>
          </p>
        </div>

        {/* Compact Utility Icon Actions (Edit / Clone / Compose / Export / Delete) */}
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            disabled={busy}
            title={isTh ? "แก้ไขการตั้งค่า" : "Edit configuration"}
            onClick={() => onEdit(srv)}
            className="rounded-xl border border-slate-200 p-2 text-slate-600 transition hover:border-indigo-400 hover:text-indigo-500 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={busy}
            title={isTh ? "โคลนเซิร์ฟเวอร์" : "Clone server"}
            onClick={() => onClone(srv)}
            className="rounded-xl border border-slate-200 p-2 text-slate-600 transition hover:border-indigo-400 hover:text-indigo-500 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300"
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
            className="hidden rounded-xl border border-slate-200 p-2 text-slate-600 transition hover:border-indigo-400 hover:text-indigo-500 sm:inline-flex dark:border-slate-700 dark:text-slate-300"
          >
            <Code2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title={isTh ? "ส่งออก JSON" : "Export JSON"}
            onClick={() => onExportJson(srv)}
            className="hidden rounded-xl border border-slate-200 p-2 text-slate-600 transition hover:border-indigo-400 hover:text-indigo-500 sm:inline-flex dark:border-slate-700 dark:text-slate-300"
          >
            <ArrowDownCircle className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={busy}
            title={isTh ? "ลบเซิร์ฟเวอร์" : "Delete server"}
            onClick={() => onDelete(srv)}
            className="rounded-xl border border-slate-200 p-2 text-slate-500 transition hover:border-rose-400 hover:text-rose-500 disabled:opacity-50 dark:border-slate-700 dark:text-slate-400"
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
        <div className="mt-3 flex items-start gap-2 rounded-2xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-700 dark:text-rose-300">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <div className="min-w-0 flex-1">
            <span className="font-semibold">
              {srv.crash.oomKilled
                ? isTh
                  ? "ถูกปิดเพราะ RAM เต็ม (OOM Killed)"
                  : "Stopped due to Out-of-Memory (OOM Killed)"
                : isTh
                  ? `เซิร์ฟเวอร์ปิดผิดปกติ (Exit ${srv.crash.exitCode})`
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
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2.5">
          <div className="min-w-0">
            <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-700/80 dark:text-emerald-300/80">
              {isTh ? "Core Keeper Game ID (จอยตรงได้เลย)" : "Core Keeper Game ID (Direct Join)"}
            </div>
            <div className="truncate font-mono text-sm font-bold text-emerald-800 dark:text-emerald-200">
              {liveGameId}
            </div>
          </div>
          <button
            type="button"
            onClick={handleCopyGameId}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950 transition hover:bg-emerald-400"
          >
            {copiedGameId ? (
              <>
                <Check className="h-3.5 w-3.5" />
                <span>{isTh ? "คัดลอกแล้ว" : "Copied"}</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>{isTh ? "คัดลอก Game ID" : "Copy ID"}</span>
              </>
            )}
          </button>
        </div>
      ) : srv.catalogId === "core-keeper" && isBooting ? (
        <div className="mt-3 flex items-center gap-2 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2 font-mono text-[11px] text-amber-700 dark:text-amber-300">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          <span>{isTh ? "กำลังรอ Game ID จากเซิร์ฟเวอร์..." : "Waiting for Game ID from server logs..."}</span>
        </div>
      ) : null}

      {/* Address Copy Box */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200/80 bg-slate-50/90 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-900/70">
        <div className="min-w-0 flex-1">
          <div className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
            {networkMode === "public"
              ? isTh
                ? "Public (playit.gg / Domain)"
                : "Public (playit.gg / Domain)"
              : isTh
                ? "เครือข่ายภายใน (LAN)"
                : "LAN Address"}{" "}
            ({srv.protocol.toUpperCase()})
            {srv.extraPorts.length > 0
              ? ` · +${srv.extraPorts.map((p) => `${p.hostPort}/${p.protocol}`).join(", ")}`
              : ""}
          </div>
          <div
            className={cn(
              "truncate font-mono text-sm font-semibold",
              isUnconfiguredPublic
                ? "text-slate-400 italic"
                : "text-slate-900 dark:text-slate-100"
            )}
          >
            {addr}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            disabled={isUnconfiguredPublic}
            onClick={() => onCopy(srv.id, addr)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-xs transition hover:text-indigo-600 disabled:opacity-45 dark:bg-slate-800 dark:text-slate-200"
          >
            {copiedId === srv.id ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-500" />
                <span>{isTh ? "คัดลอกแล้ว" : "Copied"}</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>{isTh ? "คัดลอกที่อยู่" : "Copy Address"}</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => onCopyGuide(srv)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-indigo-400 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            {copiedId === `guide-${srv.id}` ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-500" />
                <span>{isTh ? "คัดลอกแล้ว" : "Copied"}</span>
              </>
            ) : (
              <>
                <Share2 className="h-3.5 w-3.5" />
                <span>{isTh ? "คู่มือจอย" : "Join Guide"}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Specs & Auto-Sleep Countdown */}
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 font-mono text-xs text-slate-500 dark:text-slate-400">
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
          {srv.playerCount}/{srv.maxPlayers} {isTh ? "ผู้เล่น" : "players"}
        </span>
        {showAutoSleepCountdown ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/12 px-2 py-0.5 font-semibold text-amber-700 dark:text-amber-300">
            <Clock className="h-3 w-3" />
            {formatCountdown(srv.autoSleepRemainingSec!, isTh)}
          </span>
        ) : srv.pinAwake ? (
          <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
            <Pin className="h-3 w-3" />
            {isTh ? "ไม่พักอัตโนมัติ" : "Pinned awake"}
          </span>
        ) : (
          <span className="inline-flex items-center gap-1">
            <Moon className="h-3 w-3" />
            {isTh ? `พักเมื่อว่าง ${srv.idleTimeoutMinutes} น.` : `Auto-sleep: ${srv.idleTimeoutMinutes}m`}
          </span>
        )}
      </div>

      {/* Live Stats Strip (Actual RAM / Limit + CPU + Uptime) */}
      {liveStats && isActive ? (
        <div className="mt-2.5 rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.06] px-3.5 py-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
            <span className="inline-flex items-center gap-1.5">
              <Activity className="h-3.5 w-3.5" />
              CPU {liveStats.cpuPct.toFixed(1).replace(/\.0$/, "")}%
            </span>
            <span>
              RAM {(memUsageMb / 1024).toFixed(2)} / {(memLimitMb / 1024).toFixed(1)} GB ({memPct}%)
            </span>
            {liveStats.uptime ? (
              <span className="font-normal text-slate-500 dark:text-slate-400">
                {isTh ? "เปิดมาแล้ว " : "Up "}
                {liveStats.uptime}
              </span>
            ) : null}
          </div>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-emerald-950/15 dark:bg-slate-800">
            <div
              className={cn(
                "h-full rounded-full transition-all",
                memPct >= 88 ? "bg-rose-500" : memPct >= 70 ? "bg-amber-500" : "bg-emerald-500"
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
              className="rounded-md bg-indigo-500/10 px-2 py-0.5 font-mono text-[10px] font-medium text-indigo-700 dark:text-indigo-300"
            >
              {m}
            </span>
          ))}
          {srv.mods.length > 5 ? (
            <span className="font-mono text-[10px] text-slate-400">
              {isTh ? `+อีก ${srv.mods.length - 5}` : `+${srv.mods.length - 5} more`}
            </span>
          ) : null}
        </div>
      ) : null}

      {/* GPORTAL-style Action Buttons */}
      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-200/70 pt-4 dark:border-slate-800/80">
        {!isActive ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => onAction(srv.id, "start")}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
          >
            {isActionBusy("start") ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Play className="h-3.5 w-3.5" />
            )}
            <span>
              {isActionBusy("start")
                ? isTh
                  ? "กำลังเปิด..."
                  : "Starting..."
                : isTh
                  ? "เปิดเซิร์ฟเวอร์"
                  : "Start"}
            </span>
          </button>
        ) : (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={() => onAction(srv.id, "stop")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500/15 px-3.5 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-500/25 disabled:opacity-50 dark:text-rose-300"
            >
              {isActionBusy("stop") ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Square className="h-3.5 w-3.5" />
              )}
              <span>
                {isActionBusy("stop") ? (isTh ? "กำลังปิด..." : "Stopping...") : isTh ? "ปิด" : "Stop"}
              </span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => onAction(srv.id, "restart")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-indigo-400 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200"
            >
              {isActionBusy("restart") ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RotateCw className="h-3.5 w-3.5" />
              )}
              <span>
                {isActionBusy("restart")
                  ? isTh
                    ? "กำลังรี..."
                    : "Restarting..."
                  : isTh
                    ? "รีสตาร์ท"
                    : "Restart"}
              </span>
            </button>
          </>
        )}

        <button
          type="button"
          onClick={() => onConsole(srv)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:border-indigo-400 hover:text-indigo-600 dark:border-slate-700 dark:text-slate-300"
        >
          <Terminal className="h-3.5 w-3.5" />
          <span>{isTh ? "คอนโซล / Logs" : "Logs"}</span>
        </button>

        <button
          type="button"
          onClick={() => onBackups(srv)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:border-indigo-400 hover:text-indigo-600 dark:border-slate-700 dark:text-slate-300"
        >
          <Archive className="h-3.5 w-3.5" />
          <span>{isTh ? "สำรองข้อมูล" : "Backups"}</span>
        </button>

        <button
          type="button"
          disabled={busy}
          onClick={() => onAction(srv.id, srv.pinAwake ? "unpin" : "pin")}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition disabled:opacity-50",
            srv.pinAwake
              ? "border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300"
              : "border-slate-200 text-slate-600 hover:border-amber-400 dark:border-slate-700 dark:text-slate-300"
          )}
        >
          {isActionBusy("pin") || isActionBusy("unpin") ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Pin className="h-3.5 w-3.5" />
          )}
          <span>{srv.pinAwake ? (isTh ? "ปักหมุดอยู่" : "Pinned") : isTh ? "เปิดตลอด" : "Pin Awake"}</span>
        </button>

        <button
          type="button"
          disabled={busy}
          onClick={() => onUpdateImage(srv)}
          title={
            isTh
              ? "ดึง Docker image ล่าสุดและสร้าง container ใหม่ (มี backup อัตโนมัติ)"
              : "Pull latest Docker image & recreate (with pre-update backup)"
          }
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:border-indigo-400 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300"
        >
          {isActionBusy("update") ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <ArrowDownCircle className="h-3.5 w-3.5" />
          )}
          <span>{isTh ? "อัปเดต" : "Update"}</span>
        </button>

        {steamConnectUrl && isOnline ? (
          <a
            href={steamConnectUrl}
            className="inline-flex items-center gap-1 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-500/20 dark:text-emerald-300"
          >
            <Play className="h-3 w-3" />
            <span>{isTh ? "จอยผ่าน Steam" : "Steam Join"}</span>
          </a>
        ) : null}

        {companionHref && srv.companionLabel ? (
          <a
            href={companionHref}
            target="_blank"
            rel="noreferrer"
            className="ml-auto inline-flex items-center gap-1 rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-3 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-500/20 dark:text-indigo-300"
          >
            <span>
              {srv.companionLabel}
              {srv.companionPort ? ` :${srv.companionPort}` : ""}
            </span>
            <ExternalLink className="h-3 w-3" />
          </a>
        ) : null}
      </div>
    </article>
  );
}
