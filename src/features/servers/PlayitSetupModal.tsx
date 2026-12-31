"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Globe,
  Loader2,
  RefreshCw,
  RotateCw,
  Save,
  ShieldAlert,
  X,
} from "lucide-react";
import { SpringModal } from "@/components/motion/MotionPrimitives";
import {
  getPlayitTunnelPreset,
  type PlayitStatus,
} from "@/lib/servers/playit";
import { cn, isPublicAddress } from "@/lib/utils";
import type { HostedServerItem } from "./types";

interface PlayitSetupModalProps {
  servers: HostedServerItem[];
  onClose: () => void;
  onStatusChange?: (status: PlayitStatus) => void;
  onServerAddressSaved?: () => Promise<void> | void;
}

export function PlayitSetupModal({
  servers,
  onClose,
  onStatusChange,
  onServerAddressSaved,
}: PlayitSetupModalProps) {
  const [status, setStatus] = useState<PlayitStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [restarting, setRestarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [addrDrafts, setAddrDrafts] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    for (const s of servers) map[s.id] = s.publicAddr || "";
    return map;
  });
  const [savingId, setSavingId] = useState<string | null>(null);

  useEffect(() => {
    setAddrDrafts((prev) => {
      const next = { ...prev };
      for (const s of servers) {
        if (next[s.id] === undefined) next[s.id] = s.publicAddr || "";
      }
      return next;
    });
  }, [servers]);

  const fetchStatus = useCallback(
    async (forceRefresh = false) => {
      if (forceRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const res = await fetch(
          `/api/servers/playit${forceRefresh ? "?refresh=1" : ""}`,
          { cache: "no-store" }
        );
        const data = (await res.json().catch(() => null)) as
          | (PlayitStatus & { error?: string })
          | null;
        if (!res.ok || !data) {
          setError(data?.error || `Failed to load playit.gg status (HTTP ${res.status}).`);
          return;
        }
        setStatus(data);
        onStatusChange?.(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load playit.gg status.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [onStatusChange]
  );

  useEffect(() => {
    void fetchStatus(false);
  }, [fetchStatus]);

  const copyText = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((k) => (k === key ? null : k)), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleRestart = async () => {
    setRestarting(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/servers/playit", { method: "POST" });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        message?: string;
        error?: string;
      } | null;
      if (!res.ok || !data?.ok) {
        setError(data?.error || `Restart failed (HTTP ${res.status}).`);
        return;
      }
      setNotice("playit-agent restarted. Refreshing status...");
      await new Promise((r) => setTimeout(r, 1500));
      await fetchStatus(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Restart failed.");
    } finally {
      setRestarting(false);
    }
  };

  const handleSavePublicAddr = async (srv: HostedServerItem) => {
    const raw = (addrDrafts[srv.id] || "").trim();
    setError(null);
    setNotice(null);

    if (raw && !isPublicAddress(raw)) {
      setError(
        `"${raw}" looks like a private/LAN address. Paste the public domain or IP:port assigned by playit.gg.`
      );
      return;
    }

    setSavingId(srv.id);
    try {
      const res = await fetch(`/api/servers/${encodeURIComponent(srv.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ publicAddr: raw }),
      });
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) {
        setError(data?.error || `Failed to save address (HTTP ${res.status}).`);
        return;
      }
      setNotice(
        raw
          ? `Saved public address "${raw}" for ${srv.name}.`
          : `Cleared public address for ${srv.name}.`
      );
      await onServerAddressSaved?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save public address.");
    } finally {
      setSavingId(null);
    }
  };

  const badge = (() => {
    if (!status) return { label: "Checking", cls: "bg-zinc-500/15 text-zinc-600 dark:text-zinc-300" };
    if (!status.available) {
      return { label: "Unavailable", cls: "bg-zinc-500/15 text-zinc-600 dark:text-zinc-300" };
    }
    if (!status.exists) {
      return { label: "Not Installed", cls: "bg-zinc-500/15 text-zinc-600 dark:text-zinc-300" };
    }
    if (status.claimUrl && !status.connected) {
      return { label: "Unclaimed", cls: "bg-amber-500/15 text-amber-700 dark:text-amber-300" };
    }
    if (status.connected) {
      return { label: "Connected", cls: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" };
    }
    if (status.running) {
      return { label: "Running", cls: "bg-sky-500/15 text-sky-700 dark:text-sky-300" };
    }
    return { label: "Stopped", cls: "bg-rose-500/15 text-rose-700 dark:text-rose-300" };
  })();

  return (
    <SpringModal
      onBackdropClick={onClose}
      className="flex max-h-[88dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#e2e5ea] bg-white shadow-2xl dark:border-[#252a34] dark:bg-[#111318]"
    >
      {/* Header */}
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#e2e5ea] px-5 py-4 sm:px-6 dark:border-[#252a34]">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-blue-500/25 bg-blue-500/10 text-blue-600 dark:text-blue-400">
            <Globe className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate font-display text-base font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
                Public Tunnel (playit.gg)
              </h2>
              <span
                className={cn(
                  "inline-flex h-5 items-center rounded-full px-2 font-mono text-[10px] font-semibold leading-none",
                  badge.cls
                )}
              >
                {badge.label}
              </span>
            </div>
            <p className="mt-0.5 truncate text-xs text-[#6b7280] dark:text-[#9aa3b2]">
              Expose servers behind a private home IP (CGNAT) without router port forwarding.
            </p>
          </div>
        </div>
        <button
          type="button"
          aria-label="Close modal"
          onClick={onClose}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#6b7280] transition hover:bg-[#f3f4f6] hover:text-[#0f1115] dark:hover:bg-[#171a21] dark:hover:text-[#f0f2f5]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
        {error ? (
          <div className="flex items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-700 dark:text-rose-300">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        {notice ? (
          <div className="flex items-start gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{notice}</span>
          </div>
        ) : null}

        {/* Section 1: Live Agent Status */}
        <section className="overflow-hidden rounded-xl border border-[#e2e5ea] bg-[#f8f9fb] p-4 dark:border-[#252a34] dark:bg-[#171a21]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-xs font-semibold uppercase tracking-wider text-[#6b7280]">
              1. Agent Status
            </h3>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={loading || refreshing}
                onClick={() => void fetchStatus(true)}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#e2e5ea] bg-white px-2.5 text-[11px] font-medium leading-none text-[#0f1115] transition hover:bg-[#f3f4f6] disabled:opacity-50 dark:border-[#252a34] dark:bg-[#111318] dark:text-[#f0f2f5]"
              >
                <RefreshCw className={cn("h-3 w-3", refreshing && "animate-spin")} />
                <span>Refresh</span>
              </button>
              {status?.exists ? (
                <button
                  type="button"
                  disabled={restarting}
                  onClick={() => void handleRestart()}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#e2e5ea] bg-white px-2.5 text-[11px] font-medium leading-none text-[#0f1115] transition hover:bg-[#f3f4f6] disabled:opacity-50 dark:border-[#252a34] dark:bg-[#111318] dark:text-[#f0f2f5]"
                >
                  {restarting ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <RotateCw className="h-3 w-3" />
                  )}
                  <span>Restart Agent</span>
                </button>
              ) : null}
            </div>
          </div>

          {loading ? (
            <div className="shimmer mt-3 h-20 rounded-lg bg-[#e2e5ea]/60 dark:bg-[#252a34]/60" />
          ) : !status?.exists ? (
            <div className="mt-3 space-y-2.5">
              <p className="text-xs text-[#4b5563] dark:text-[#9aa3b2]">
                {status?.available
                  ? "The playit-agent container is not running on this host yet. Start it with your secret key:"
                  : status?.detail || "game-dock agent is unavailable."}
              </p>
              {status?.composeHint ? (
                <div className="flex items-center gap-2 rounded-lg border border-[#e2e5ea] bg-white px-3 py-2 font-mono text-[11px] text-[#0f1115] dark:border-[#252a34] dark:bg-[#0a0b0e] dark:text-[#f0f2f5]">
                  <span className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap">
                    {status.composeHint}
                  </span>
                  <button
                    type="button"
                    onClick={() => void copyText("compose-hint", status.composeHint)}
                    className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md border border-[#e2e5ea] px-2 text-[10px] font-medium leading-none dark:border-[#252a34]"
                  >
                    {copiedKey === "compose-hint" ? (
                      <Check className="h-3 w-3 text-emerald-500" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                    Copy
                  </button>
                </div>
              ) : null}
            </div>
          ) : (
            <div className="mt-3 space-y-3">
              <div className="grid gap-2.5 sm:grid-cols-4">
                <div className="rounded-lg border border-[#e2e5ea] bg-white px-3 py-2 dark:border-[#252a34] dark:bg-[#111318]">
                  <div className="text-[10px] uppercase tracking-wider text-[#6b7280]">Account</div>
                  <div className="mt-0.5 truncate font-mono text-xs font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
                    {status.accountStatus || (status.hasSecretKey ? "Linked" : "Pending")}
                  </div>
                </div>
                <div className="rounded-lg border border-[#e2e5ea] bg-white px-3 py-2 dark:border-[#252a34] dark:bg-[#111318]">
                  <div className="text-[10px] uppercase tracking-wider text-[#6b7280]">Tunnels</div>
                  <div className="mt-0.5 font-mono text-xs font-semibold tabular-nums text-[#0f1115] dark:text-[#f0f2f5]">
                    {status.tunnelCount} active
                    {status.pendingTunnelCount > 0 ? ` · ${status.pendingTunnelCount} pending` : ""}
                  </div>
                </div>
                <div className="rounded-lg border border-[#e2e5ea] bg-white px-3 py-2 dark:border-[#252a34] dark:bg-[#111318]">
                  <div className="text-[10px] uppercase tracking-wider text-[#6b7280]">Network</div>
                  <div className="mt-0.5 truncate font-mono text-xs font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
                    {status.networkMode || "default"}
                  </div>
                </div>
                <div className="rounded-lg border border-[#e2e5ea] bg-white px-3 py-2 dark:border-[#252a34] dark:bg-[#111318]">
                  <div className="text-[10px] uppercase tracking-wider text-[#6b7280]">Restarts</div>
                  <div className="mt-0.5 font-mono text-xs font-semibold tabular-nums text-[#0f1115] dark:text-[#f0f2f5]">
                    {status.restartCount}
                  </div>
                </div>
              </div>

              {status.agentId ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#e2e5ea] bg-white px-3 py-2 text-xs dark:border-[#252a34] dark:bg-[#111318]">
                  <div className="min-w-0">
                    <span className="text-[10px] uppercase tracking-wider text-[#6b7280]">Agent ID: </span>
                    <span className="font-mono text-[11px] font-medium text-[#0f1115] dark:text-[#f0f2f5]">
                      {status.agentId}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {status.claimUrl ? (
                      <a
                        href={status.claimUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-7 items-center gap-1 rounded-lg bg-amber-500 px-2.5 text-[11px] font-semibold leading-none text-white transition hover:bg-amber-600"
                      >
                        <span>Claim Agent</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    ) : null}
                    <a
                      href={status.dashboardUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-7 items-center gap-1 rounded-lg bg-[#3b82f6] px-2.5 text-[11px] font-semibold leading-none text-white transition hover:bg-[#2563eb]"
                    >
                      <span>Open Dashboard</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>
              ) : null}

              {status.lastError ? (
                <div className="flex items-start gap-2 rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-300">
                  <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span className="min-w-0 break-all font-mono">{status.lastError}</span>
                </div>
              ) : null}
            </div>
          )}
        </section>

        {/* Section 2: Per-Server Tunnel Mapping Helper */}
        <section className="space-y-3">
          <div>
            <h3 className="font-display text-xs font-semibold uppercase tracking-wider text-[#6b7280]">
              2. Map Your Servers &amp; Save Public Address
            </h3>
            <p className="mt-0.5 text-xs text-[#6b7280] dark:text-[#9aa3b2]">
              Create the tunnel in your playit.gg dashboard using the local target below, then paste the assigned domain back here to update your server card.
            </p>
          </div>

          {servers.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#cfd5de] px-4 py-6 text-center text-xs text-[#6b7280] dark:border-[#323946]">
              Create a server first to get copy-paste tunnel settings.
            </div>
          ) : (
            <div className="space-y-2.5">
              {servers.map((srv) => {
                const preset = getPlayitTunnelPreset(srv.catalogId);
                const localTarget = `127.0.0.1:${srv.hostPort}`;
                const draft = addrDrafts[srv.id] ?? "";
                const dirty = draft.trim() !== (srv.publicAddr || "").trim();
                const isSaving = savingId === srv.id;

                return (
                  <div
                    key={srv.id}
                    className="space-y-2.5 rounded-xl border border-[#e2e5ea] bg-white p-4 dark:border-[#252a34] dark:bg-[#0d0f13]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="truncate font-display text-sm font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
                          {srv.name}
                        </div>
                        <div className="mt-0.5 text-[11px] text-[#6b7280] dark:text-[#9aa3b2]">
                          {preset.note}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
                        <button
                          type="button"
                          onClick={() => void copyText(`type-${srv.id}`, preset.tunnelType)}
                          className="inline-flex h-6 items-center gap-1 rounded-md border border-[#e2e5ea] bg-[#f8f9fb] px-2 leading-none text-[#0f1115] transition hover:bg-[#f3f4f6] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#f0f2f5]"
                        >
                          <span>Type: {preset.tunnelType}</span>
                          {copiedKey === `type-${srv.id}` ? (
                            <Check className="h-3 w-3 text-emerald-500" />
                          ) : (
                            <Copy className="h-3 w-3 text-[#6b7280]" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => void copyText(`target-${srv.id}`, localTarget)}
                          className="inline-flex h-6 items-center gap-1 rounded-md border border-[#e2e5ea] bg-[#f8f9fb] px-2 leading-none text-[#0f1115] transition hover:bg-[#f3f4f6] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#f0f2f5]"
                        >
                          <span>Local: {localTarget}</span>
                          {copiedKey === `target-${srv.id}` ? (
                            <Check className="h-3 w-3 text-emerald-500" />
                          ) : (
                            <Copy className="h-3 w-3 text-[#6b7280]" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
                      <input
                        type="text"
                        value={draft}
                        onChange={(e) =>
                          setAddrDrafts((prev) => ({ ...prev, [srv.id]: e.target.value }))
                        }
                        placeholder="Paste assigned address (e.g. abc.gl.joinmc.link)"
                        className="h-9 min-w-0 flex-1 rounded-lg border border-[#e2e5ea] bg-[#f8f9fb] px-3 font-mono text-xs text-[#0f1115] placeholder:text-[#6b7280] focus:border-[#3b82f6] focus:outline-none dark:border-[#252a34] dark:bg-[#111318] dark:text-[#f0f2f5]"
                      />
                      <button
                        type="button"
                        disabled={isSaving || !dirty}
                        onClick={() => void handleSavePublicAddr(srv)}
                        className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-[#3b82f6] px-3 text-xs font-semibold leading-none text-white transition hover:bg-[#2563eb] disabled:opacity-45"
                      >
                        {isSaving ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Save className="h-3.5 w-3.5" />
                        )}
                        <span>Save</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Note */}
        <div className="rounded-xl border border-[#e2e5ea] bg-[#f8f9fb] px-4 py-3 text-[11px] leading-relaxed text-[#4b5563] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2]">
          <strong className="text-[#0f1115] dark:text-[#f0f2f5]">Cloudflare tip:</strong> Free Cloudflare Orange Cloud proxies HTTP/HTTPS only and blocks Minecraft TCP <span className="font-mono">25565</span>. If binding a custom domain to playit.gg or a VPS, always use <strong>DNS Only (Grey Cloud)</strong>.
        </div>
      </div>

      {/* Footer */}
      <div className="flex shrink-0 items-center justify-end gap-2 border-t border-[#e2e5ea] bg-[#f8f9fb] px-5 py-3 sm:px-6 dark:border-[#252a34] dark:bg-[#0d0f13]">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex h-9 items-center rounded-lg border border-[#e2e5ea] bg-white px-4 text-xs font-medium leading-none text-[#0f1115] transition hover:bg-[#f3f4f6] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#f0f2f5]"
        >
          Close
        </button>
      </div>
    </SpringModal>
  );
}
