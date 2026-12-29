import React, { useEffect, useState } from "react";
import {
  Activity,
  Archive,
  ArrowDownCircle,
  Check,
  Code2,
  Copy,
  Cpu,
  ExternalLink,
  HardDrive,
  Lock,
  Pencil,
  Pin,
  Play,
  RotateCw,
  Share2,
  Square,
  Terminal,
  Trash2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { ContainerStatsInfo, HostedServerItem } from "./types";

interface ServerCardProps {
  server: HostedServerItem;
  stats?: ContainerStatsInfo | null;
  networkMode: "tailscale" | "lan" | "public";
  busy: boolean;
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

export function ServerCard({
  server: srv,
  stats,
  networkMode,
  busy,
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
  const [liveGameId, setLiveGameId] = useState<string | null>(null);
  const [loadingGameId, setLoadingGameId] = useState(false);
  const [copiedGameId, setCopiedGameId] = useState(false);

  useEffect(() => {
    if (srv.catalogId !== "core-keeper" || srv.status === "stopped" || srv.status === "sleeping") {
      setLiveGameId(null);
      return;
    }
    let active = true;
    setLoadingGameId(true);
    fetch(`/api/servers/${encodeURIComponent(srv.id)}/game-id`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && d?.gameId) setLiveGameId(String(d.gameId));
      })
      .catch(() => {})
      .finally(() => { if (active) setLoadingGameId(false); });
    return () => {
      active = false;
    };
  }, [srv.id, srv.catalogId, srv.status]);

  const isOnline = srv.status === "online";
  const isBooting = srv.status === "booting";
  const isActive = isOnline || isBooting;
  const host =
    networkMode === "lan"
      ? srv.lanIp
      : networkMode === "public"
        ? srv.publicAddr || "Configure Public/playit.gg"
        : srv.tailscaleIp;
  const addr = host.includes(":") || host.startsWith("Configure") ? host : `${host}:${srv.hostPort}`;
  const steamConnectUrl = srv.steamConnectUrls?.[networkMode] ?? null;
  const companionHost =
    networkMode === "lan" ? srv.lanIp : networkMode === "public" ? srv.publicAddr : srv.tailscaleIp;
  const companionHref =
    srv.companionPort && companionHost ? `http://${companionHost}:${srv.companionPort}` : "";

  return (
    <article className="bento-card flex flex-col rounded-3xl p-5 shadow-xs">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase",
                isOnline
                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                  : isBooting
                    ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                    : "bg-slate-200/80 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
              )}
            >
              <span
                className={cn(
                  "h-1.5 w-1.5 rounded-full",
                  isOnline ? "bg-emerald-500" : isBooting ? "animate-pulse bg-amber-500" : "bg-slate-400"
                )}
              />
              {srv.status}
            </span>
            <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
              {srv.flavor} · {srv.version}
            </span>
            {srv.hasPassword ? (
              <span className="inline-flex items-center gap-0.5 rounded-md bg-amber-500/12 px-1.5 py-0.5 font-mono text-[10px] text-amber-700 dark:text-amber-300">
                <Lock className="h-2.5 w-2.5" />
                PW
              </span>
            ) : loadingGameId ? (
              <div className="mt-1.5 h-6 w-44 animate-pulse rounded-lg bg-emerald-500/15" />
            ) : null}
          </div>
          <h3 className="mt-2 font-display text-xl font-bold text-slate-900 dark:text-white">
            {srv.name}
          </h3>
            {liveGameId ? (
              <div className="mt-1.5 inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1 font-mono text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                <span>Game ID: {liveGameId}</span>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(liveGameId);
                    setCopiedGameId(true);
                    setTimeout(() => setCopiedGameId(false), 1500);
                  }}
                  className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] hover:bg-emerald-500/35"
                >
                  {copiedGameId ? "Copied" : "Copy"}
                </button>
              </div>
            ) : null}
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {srv.catalogName} · <code className="font-mono">{srv.containerName}</code>
          </p>
        </div>

        <div className="flex items-center gap-1">
          <button type="button" title="Edit config" onClick={() => onEdit(srv)} className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:border-indigo-400 hover:text-indigo-500 dark:border-slate-700 dark:text-slate-300">
            <Pencil className="h-4 w-4" />
          </button>
          <button type="button" title="Backups" onClick={() => onBackups(srv)} className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:border-indigo-400 hover:text-indigo-500 dark:border-slate-700 dark:text-slate-300">
            <Archive className="h-4 w-4" />
          </button>
          <button type="button" title="Console & Logs" onClick={() => onConsole(srv)} className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:border-indigo-400 hover:text-indigo-500 dark:border-slate-700 dark:text-slate-300">
            <Terminal className="h-4 w-4" />
          </button>
          <button type="button" title="Docker Compose YAML" onClick={() => onCompose(srv)} className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:border-indigo-400 hover:text-indigo-500 dark:border-slate-700 dark:text-slate-300">
            <Code2 className="h-4 w-4" />
          </button>
          <button type="button" title="Clone server" onClick={() => onClone(srv)} className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:border-indigo-400 hover:text-indigo-500 dark:border-slate-700 dark:text-slate-300">
            <Copy className="h-4 w-4" />
          </button>
          <button type="button" title="Export JSON config" onClick={() => onExportJson(srv)} className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:border-indigo-400 hover:text-indigo-500 dark:border-slate-700 dark:text-slate-300">
            <ArrowDownCircle className="h-4 w-4" />
          </button>
          <button type="button" disabled={busy} title="Delete" onClick={() => onDelete(srv)} className="rounded-xl border border-slate-200 p-2 text-slate-500 hover:border-rose-400 hover:text-rose-500 dark:border-slate-700 dark:text-slate-400">
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between gap-2 rounded-2xl border border-slate-200/80 bg-slate-50/90 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-900/70">
        <div className="min-w-0">
          <div className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
            {networkMode} Address ({srv.protocol.toUpperCase()})
            {srv.extraPorts.length > 0
              ? ` · +${srv.extraPorts.map((p) => `${p.hostPort}/${p.protocol}`).join(", ")}`
              : ""}
          </div>
          <div className="truncate font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">
            {addr}
          </div>
        </div>
        <button
          type="button"
          onClick={() => onCopy(srv.id, addr)}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-xs hover:text-indigo-600 dark:bg-slate-800 dark:text-slate-200"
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
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-3 font-mono text-xs text-slate-500 dark:text-slate-400">
        <span className="inline-flex items-center gap-1">
          <HardDrive className="h-3.5 w-3.5" />
          {(srv.ramLimitMb / 1024).toFixed(1)} GB RAM
        </span>
        <span className="inline-flex items-center gap-1">
          <Cpu className="h-3.5 w-3.5" />
          {srv.cpuLimit} vCPU
        </span>
        <span>{srv.playerCount}/{srv.maxPlayers} players</span>
        <span>{srv.pinAwake ? "Pinned Awake" : `Auto-sleep: ${srv.idleTimeoutMinutes}m`}</span>
      </div>

      {stats && isActive ? (
        <div className="mt-2.5 flex flex-wrap items-center gap-3 rounded-xl bg-emerald-500/8 px-3 py-1.5 font-mono text-[11px] text-emerald-700 dark:text-emerald-300">
          <span className="inline-flex items-center gap-1">
            <Activity className="h-3 w-3" />
            CPU {stats.cpuPct}%
          </span>
          <span>
            RAM {(stats.memUsageMb / 1024).toFixed(2)} / {(stats.memLimitMb / 1024).toFixed(1)} GB
          </span>
          {stats.uptime ? <span className="text-slate-500 dark:text-slate-400">{stats.uptime}</span> : null}
        </div>
      ) : null}

      {srv.mods.length > 0 ? (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {srv.mods.slice(0, 5).map((m) => (
            <span key={m} className="rounded-md bg-indigo-500/10 px-2 py-0.5 font-mono text-[10px] font-medium text-indigo-700 dark:text-indigo-300">
              {m}
            </span>
          ))}
          {srv.mods.length > 5 ? (
            <span className="font-mono text-[10px] text-slate-400">+{srv.mods.length - 5} more</span>
          ) : null}
        </div>
      ) : null}

      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-200/70 pt-4 dark:border-slate-800/80">
        {!isActive ? (
          <button type="button" disabled={busy} onClick={() => onAction(srv.id, "start")} className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50">
            <Play className="h-3.5 w-3.5" />
            <span>Start Server</span>
          </button>
        ) : (
          <>
            <button type="button" disabled={busy} onClick={() => onAction(srv.id, "stop")} className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500/15 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-500/25 dark:text-rose-300 disabled:opacity-50">
              <Square className="h-3.5 w-3.5" />
              <span>Stop</span>
            </button>
            <button type="button" disabled={busy} onClick={() => onAction(srv.id, "restart")} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:border-indigo-400 dark:border-slate-700 dark:text-slate-200">
              <RotateCw className="h-3.5 w-3.5" />
              <span>Restart</span>
            </button>
          </>
        )}

        <button
          type="button"
          disabled={busy}
          onClick={() => onUpdateImage(srv)}
          title="Pull latest Docker image & recreate (with pre-update backup)"
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:border-indigo-400 dark:border-slate-700 dark:text-slate-300 disabled:opacity-50"
        >
          <ArrowDownCircle className="h-3.5 w-3.5" />
          <span>Update</span>
        </button>

        <button
          type="button"
          disabled={busy}
          onClick={() => onAction(srv.id, srv.pinAwake ? "unpin" : "pin")}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition",
            srv.pinAwake
              ? "border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300"
              : "border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300"
          )}
        >
          <Pin className="h-3.5 w-3.5" />
          <span>{srv.pinAwake ? "Pinned" : "Pin Awake"}</span>
        </button>

        <button type="button" onClick={() => onCopyGuide(srv)} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:border-indigo-400 dark:border-slate-700 dark:text-slate-300">
          <Share2 className="h-3.5 w-3.5" />
          <span>{copiedId === `guide-${srv.id}` ? "Copied" : "Share"}</span>
        </button>

        {steamConnectUrl && isOnline ? (
          <a href={steamConnectUrl} className="inline-flex items-center gap-1 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300">
            <Play className="h-3 w-3" />
            <span>Steam Join</span>
          </a>
        ) : null}

        {companionHref && srv.companionLabel ? (
          <a href={companionHref} target="_blank" rel="noreferrer" className="ml-auto inline-flex items-center gap-1 rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-3 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-500/20 dark:text-indigo-300">
            <span>{srv.companionLabel}{srv.companionPort ? ` :${srv.companionPort}` : ""}</span>
            <ExternalLink className="h-3 w-3" />
          </a>
        ) : null}
      </div>
    </article>
  );
}
