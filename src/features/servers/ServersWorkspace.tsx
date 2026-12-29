"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  Archive,
  Check,
  Code2,
  Copy,
  Download,
  Lock,
  Plus,
  RotateCcw,
  Send,
  Server,
  ShieldCheck,
  Trash2,
  Wifi,
  X,
} from "lucide-react";
import { MeshGradientBackdrop } from "@/components/visuals/MeshGradientBackdrop";
import { CustomSelect } from "@/components/ui/CustomSelect";
import { cn } from "@/lib/utils";
import { CatalogSection } from "./CatalogSection";
import { ServerCard } from "./ServerCard";
import { ServerFormModal, type ServerFormValues } from "./ServerFormModal";
import type {
  ActivityEntry,
  AgentHealthInfo,
  AuthState,
  BackupEntry,
  CatalogEntry,
  HostBudget,
  HostedServerItem,
} from "./types";

export function ServersWorkspace() {
  const searchParams = useSearchParams();
  const initialCreateId = searchParams.get("create") || "";

  const [catalog, setCatalog] = useState<CatalogEntry[]>([]);
  const [servers, setServers] = useState<HostedServerItem[]>([]);
  const [activity, setActivity] = useState<ActivityEntry[]>([]);
  const [stackCompose, setStackCompose] = useState("");
  const [agentMode, setAgentMode] = useState<"live_agent" | "local_preview">("local_preview");
  const [agentHealth, setAgentHealth] = useState<AgentHealthInfo>({
    mode: "local_preview",
    reachable: false,
  });
  const [auth, setAuth] = useState<AuthState>({
    pinConfigured: false,
    authRequired: false,
    authenticated: true,
  });
  const [hostBudget, setHostBudget] = useState<HostBudget>({
    hostRamMb: 16384,
    hostRamReserveMb: 2048,
    usableRamMb: 14336,
    allocatedRamMb: 0,
    runningRamMb: 0,
  });
  const [networkMode, setNetworkMode] = useState<"tailscale" | "lan" | "public">("tailscale");
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: "error" | "success"; text: string } | null>(null);

  const [pinInput, setPinInput] = useState("");
  const [pinBusy, setPinBusy] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);

  const [showForm, setShowForm] = useState(false);
  const [editingServer, setEditingServer] = useState<HostedServerItem | null>(null);
  const [initialCatalogId, setInitialCatalogId] = useState("minecraft");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [composeModal, setComposeModal] = useState<{
    title: string;
    subtitle: string;
    filename: string;
    yaml: string;
  } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<HostedServerItem | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    variant: "warning" | "danger";
    onConfirm: () => Promise<void>;
  } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [consoleModal, setConsoleModal] = useState<{
    server: HostedServerItem;
    mode: string;
    lines: string[];
    loading: boolean;
    commandInput: string;
    sending: boolean;
  } | null>(null);
  const [backupModal, setBackupModal] = useState<{
    server: HostedServerItem;
    backups: BackupEntry[];
    loading: boolean;
    creating: boolean;
    restoring: string | null;
    detail?: string;
  } | null>(null);
  const [showCustomTemplate, setShowCustomTemplate] = useState(false);
  const [tplName, setTplName] = useState("");
  const [tplAppId, setTplAppId] = useState("");
  const [tplImage, setTplImage] = useState("");
  const [tplPort, setTplPort] = useState("27015");
  const [tplProtocol, setTplProtocol] = useState<"tcp" | "udp" | "both">("udp");
  const [tplRam, setTplRam] = useState("4096");
  const [tplCpu, setTplCpu] = useState("2");
  const [tplVersions, setTplVersions] = useState("latest");
  const [tplMods, setTplMods] = useState(false);
  const [tplSaving, setTplSaving] = useState(false);
  const [tplError, setTplError] = useState<string | null>(null);

  const loadAll = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const catRes = await fetch("/api/servers/catalog");
      if (catRes.ok) {
        const catData = await catRes.json();
        setCatalog(catData.catalog || []);
        if (catData.agentMode) setAgentMode(catData.agentMode);
        if (catData.auth) setAuth(catData.auth);
        if (catData.hostBudget) setHostBudget(catData.hostBudget);
        if (catData.auth?.authRequired && !catData.auth?.authenticated) {
          setServers([]);
          setActivity([]);
          setStackCompose("");
          return;
        }
      }

      const srvRes = await fetch("/api/servers");
      if (srvRes.status === 401 || srvRes.status === 503) {
        const err = await srvRes.json().catch(() => ({}));
        setAuth({
          pinConfigured: Boolean(err.pinConfigured),
          authRequired: true,
          authenticated: false,
        });
        setServers([]);
        return;
      }
      if (!srvRes.ok) return;
      const srvData = await srvRes.json();
      setServers(srvData.servers || []);
      setActivity(srvData.activity || []);
      setStackCompose(srvData.stackComposeSnippet || "");
      if (srvData.agentMode) setAgentMode(srvData.agentMode);
      if (srvData.agentHealth) setAgentHealth(srvData.agentHealth);
      if (srvData.hostBudget) setHostBudget(srvData.hostBudget);
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (auth.authRequired && !auth.authenticated) return;
    const id = setInterval(() => {
      if (document.visibilityState === "visible") loadAll(true);
    }, 15000);
    return () => clearInterval(id);
  }, [auth.authRequired, auth.authenticated, loadAll]);

  useEffect(() => {
    if (!initialCreateId || catalog.length === 0) return;
    if (auth.authRequired && !auth.authenticated) return;
    const match = catalog.find((c) => c.id === initialCreateId);
    if (match) {
      setEditingServer(null);
      setInitialCatalogId(match.id);
      setShowForm(true);
    }
  }, [initialCreateId, catalog, auth.authRequired, auth.authenticated]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setComposeModal(null);
      setDeleteTarget(null);
      setConfirmDialog(null);
      setConsoleModal(null);
      setBackupModal(null);
      setShowCustomTemplate(false);
      setShowForm(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const copyText = (key: string, value: string) => {
    navigator.clipboard.writeText(value);
    setCopiedId(key);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const downloadYaml = (filename: string, content: string) => {
    const blob = new Blob([content], { type: "text/yaml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const copyFriendGuide = (srv: HostedServerItem) => {
    const host =
      networkMode === "lan" ? srv.lanIp : networkMode === "public" ? srv.publicAddr || srv.tailscaleIp : srv.tailscaleIp;
    const lines = [
      `🎮 ${srv.name} (${srv.catalogName})`,
      `Address: ${host.includes(":") ? host : `${host}:${srv.hostPort}`}`,
      `Version: ${srv.flavor} ${srv.version}`,
    ];
    if (srv.hasPassword) lines.push("Password: Ask host");
    if (srv.config.joinPackUrl) lines.push(`Mod Pack: ${srv.config.joinPackUrl}`);
    if (srv.mods.length > 0) lines.push(`Mods: ${srv.mods.join(", ")}`);
    copyText(`guide-${srv.id}`, lines.join("\n"));
  };

  const handleUnlockPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinBusy(true);
    setPinError(null);
    try {
      const res = await fetch("/api/auth/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin: pinInput }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setPinError(data.error || "Invalid PIN");
        return;
      }
      setPinInput("");
      await loadAll();
    } finally {
      setPinBusy(false);
    }
  };

  const handleLock = async () => {
    await fetch("/api/auth/admin", { method: "DELETE" });
    setServers([]);
    setActivity([]);
    setShowForm(false);
    await loadAll();
  };

  const handleFormSubmit = async (values: ServerFormValues) => {
    setSubmitting(true);
    setFormError(null);
    try {
      const url = editingServer
        ? `/api/servers/${encodeURIComponent(editingServer.id)}`
        : "/api/servers";
      const res = await fetch(url, {
        method: editingServer ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...values,
          password: values.password || undefined,
          publicAddr: editingServer ? values.publicAddr : values.publicAddr || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFormError(data.error || "Failed to save server");
        return;
      }
      setShowForm(false);
      setBanner({
        type: data.warning ? "error" : "success",
        text: data.warning || (editingServer ? `Updated "${values.name}".` : `Created "${values.name}" on port ${data.hostPort}.`),
      });
      await loadAll();
    } finally {
      setSubmitting(false);
    }
  };

  const handleAction = async (
    id: string,
    action: "start" | "stop" | "restart" | "pin" | "unpin" | "delete"
  ) => {
    setBusyId(id);
    setBanner(null);
    try {
      const res = await fetch(`/api/servers/${encodeURIComponent(id)}/action`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBanner({ type: "error", text: data.error || `Failed to run ${action}` });
        return;
      }
      setDeleteTarget(null);
      setBanner({ type: "success", text: data.detail || `Executed ${action}.` });
      await loadAll();
    } finally {
      setBusyId(null);
    }
  };

  const openConsole = async (srv: HostedServerItem) => {
    setConsoleModal({ server: srv, mode: agentMode, lines: [], loading: true, commandInput: "", sending: false });
    const res = await fetch(`/api/servers/${encodeURIComponent(srv.id)}/logs?tail=150`);
    const data = await res.json().catch(() => ({}));
    setConsoleModal((prev) =>
      prev ? { ...prev, mode: data.mode || agentMode, lines: data.lines || [], loading: false } : null
    );
  };

  const sendCommand = async (cmdOverride?: string) => {
    if (!consoleModal) return;
    const command = (cmdOverride ?? consoleModal.commandInput).trim();
    if (!command) return;
    setConsoleModal((prev) => (prev ? { ...prev, sending: true } : null));
    const res = await fetch(`/api/servers/${encodeURIComponent(consoleModal.server.id)}/command`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ command }),
    });
    const data = await res.json().catch(() => ({}));
    setConsoleModal((prev) =>
      prev
        ? {
            ...prev,
            sending: false,
            commandInput: cmdOverride ? prev.commandInput : "",
            lines: [...prev.lines, `> ${command}`, res.ok ? data.output || data.detail : `[error] ${data.error}`],
          }
        : null
    );
  };

  const openBackups = async (srv: HostedServerItem) => {
    setBackupModal({ server: srv, backups: [], loading: true, creating: false, restoring: null });
    const res = await fetch(`/api/servers/${encodeURIComponent(srv.id)}/backup`);
    const data = await res.json().catch(() => ({}));
    setBackupModal((prev) =>
      prev ? { ...prev, backups: data.backups || [], detail: data.detail, loading: false } : null
    );
  };

  const createBackup = async () => {
    if (!backupModal) return;
    setBackupModal((prev) => (prev ? { ...prev, creating: true } : null));
    const res = await fetch(`/api/servers/${encodeURIComponent(backupModal.server.id)}/backup`, { method: "POST" });
    const data = await res.json().catch(() => ({}));
    setBackupModal((prev) =>
      prev
        ? {
            ...prev,
            creating: false,
            detail: res.ok ? data.detail : data.error,
            backups: res.ok && data.backup ? [data.backup, ...prev.backups] : prev.backups,
          }
        : null
    );
    await loadAll(true);
  };

  const restoreBackup = (filename: string) => {
    if (!backupModal) return;
    const targetServer = backupModal.server;
    setConfirmDialog({
      title: `Restore "${targetServer.name}"?`,
      description: `A pre-restore safety snapshot will be created before extracting ${filename}.`,
      confirmLabel: "Confirm Restore",
      variant: "warning",
      onConfirm: async () => {
        setBackupModal((prev) => (prev ? { ...prev, restoring: filename } : null));
        const res = await fetch(`/api/servers/${encodeURIComponent(targetServer.id)}/backup/restore`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ filename }),
        });
        const data = await res.json().catch(() => ({}));
        setBackupModal((prev) =>
          prev ? { ...prev, restoring: null, detail: res.ok ? data.detail : data.error } : null
        );
        await loadAll(true);
      },
    });
  };

  const createCustomTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    setTplSaving(true);
    setTplError(null);
    try {
      const res = await fetch("/api/servers/templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: tplName.trim(),
          appid: tplAppId.trim() ? Number(tplAppId) : null,
          image: tplImage.trim(),
          defaultPort: Number(tplPort),
          protocol: tplProtocol,
          recommendedRamMb: Number(tplRam),
          defaultCpu: Number(tplCpu),
          versionPresets: tplVersions.split(/[\n,]+/).map((v) => v.trim()).filter(Boolean),
          supportsMods: tplMods,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setTplError(data.error || "Failed to add template");
        return;
      }
      setShowCustomTemplate(false);
      setTplName("");
      setTplAppId("");
      setTplImage("");
      setBanner({ type: "success", text: `Added "${tplName.trim()}".` });
      await loadAll();
    } finally {
      setTplSaving(false);
    }
  };

  const deleteCustomTemplate = (id: string, name: string) => {
    setConfirmDialog({
      title: `Remove "${name}"?`,
      description: "This removes the custom Docker template from the catalog. Existing containers are not deleted.",
      confirmLabel: "Remove Template",
      variant: "danger",
      onConfirm: async () => {
        const res = await fetch(`/api/servers/templates/${encodeURIComponent(id)}`, { method: "DELETE" });
        if (res.ok) await loadAll();
      },
    });
  };

  const isLocked = auth.authRequired && !auth.authenticated;
  const ramPct =
    hostBudget.usableRamMb > 0
      ? Math.min(100, Math.round((hostBudget.runningRamMb / hostBudget.usableRamMb) * 100))
      : 0;

  return (
    <div className="relative min-h-screen pb-24">
      <MeshGradientBackdrop intensity="subtle" />

      <div className="relative z-10 mx-auto max-w-7xl px-4 pt-8 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 font-mono text-xs font-semibold text-amber-700 dark:text-amber-300">
              <Server className="h-3.5 w-3.5" />
              <span>Dedicated Server Control Plane · v0.5.0</span>
            </div>
            <h1 className="mt-3 font-display text-3xl font-bold text-slate-900 dark:text-white sm:text-4xl">
              Home Server Deck
            </h1>
          </div>

          {!isLocked ? (
            <div className="flex flex-wrap items-center gap-2">
              {servers.length > 0 ? (
                <button
                  type="button"
                  onClick={() =>
                    setComposeModal({
                      title: "Full Stack Docker Compose",
                      subtitle: `${servers.length} provisioned server(s).`,
                      filename: "squad-deck-servers.compose.yml",
                      yaml: stackCompose,
                    })
                  }
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white/85 px-4 py-2.5 text-sm font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-900/80 dark:text-slate-100"
                >
                  <Code2 className="h-4 w-4" />
                  <span>Export Stack</span>
                </button>
              ) : null}
              {auth.pinConfigured ? (
                <button type="button" onClick={handleLock} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white/85 px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:text-rose-600 dark:border-slate-700 dark:bg-slate-900/80 dark:text-slate-200">
                  <Lock className="h-3.5 w-3.5" />
                  <span>Lock</span>
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => {
                  if (catalog[0]) {
                    setEditingServer(null);
                    setInitialCatalogId(catalog[0].id);
                    setFormError(null);
                    setShowForm(true);
                  }
                }}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-500"
              >
                <Plus className="h-4 w-4" />
                <span>Create Server</span>
              </button>
            </div>
          ) : null}
        </div>

        {banner ? (
          <div className={cn("mt-5 flex items-center justify-between rounded-2xl border px-4 py-3 text-xs font-medium", banner.type === "error" ? "border-rose-500/40 bg-rose-500/12 text-rose-700 dark:text-rose-300" : "border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300")}>
            <span>{banner.text}</span>
            <button type="button" onClick={() => setBanner(null)}><X className="h-3.5 w-3.5" /></button>
          </div>
        ) : null}

        {isLocked ? (
          <div className="bento-card mx-auto mt-10 max-w-md rounded-3xl p-8 text-center shadow-lg">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-600">
              <Lock className="h-6 w-6" />
            </div>
            <h2 className="mt-4 font-display text-2xl font-bold">Admin PIN Required</h2>
            {auth.pinConfigured ? (
              <form onSubmit={handleUnlockPin} className="mt-5 space-y-3">
                <input autoFocus type="password" inputMode="numeric" value={pinInput} onChange={(e) => setPinInput(e.target.value)} placeholder="Enter PIN..." className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-center font-mono text-lg tracking-[0.25em] dark:border-slate-700 dark:bg-slate-900" />
                {pinError ? <div className="rounded-xl bg-rose-500/15 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">{pinError}</div> : null}
                <button type="submit" disabled={pinBusy || !pinInput.trim()} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50">
                  <ShieldCheck className="h-4 w-4" />
                  <span>{pinBusy ? "Verifying..." : "Unlock Server Deck"}</span>
                </button>
              </form>
            ) : (
              <p className="mt-3 rounded-2xl bg-amber-500/10 p-4 text-xs text-amber-800 dark:text-amber-200">
                Set <code className="font-mono">SQUAD_DECK_ADMIN_PIN</code> in <code className="font-mono">.env</code> and restart.
              </p>
            )}
          </div>
        ) : (
          <>
            <div className="bento-card mt-6 space-y-3 rounded-2xl px-5 py-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-2.5 text-xs">
                  <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono font-semibold", agentMode === "live_agent" && agentHealth.reachable ? "border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300" : "border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300")}>
                    <span className={cn("h-2 w-2 rounded-full", agentMode === "live_agent" && agentHealth.reachable ? "bg-emerald-500" : "bg-indigo-500")} />
                    {agentMode === "live_agent" && agentHealth.reachable ? `Live game-dock${agentHealth.dockerVersion ? ` · Docker ${agentHealth.dockerVersion}` : ""}` : "Local Preview & Compose Mode"}
                  </span>
                  {!auth.pinConfigured ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/10 px-2.5 py-1 font-mono text-[11px] text-amber-700 dark:text-amber-300">
                      <AlertTriangle className="h-3 w-3" />
                      Set SQUAD_DECK_ADMIN_PIN
                    </span>
                  ) : null}
                </div>
                <div className="flex items-center gap-2">
                  <Wifi className="h-3.5 w-3.5 text-slate-400" />
                  <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100/80 p-0.5 text-xs font-semibold dark:border-slate-700 dark:bg-slate-900">
                    {(["tailscale", "lan", "public"] as const).map((m) => (
                      <button key={m} type="button" onClick={() => setNetworkMode(m)} className={cn("rounded-lg px-2.5 py-1 capitalize", networkMode === m ? "bg-white text-indigo-600 shadow-xs dark:bg-slate-800 dark:text-indigo-300" : "text-slate-500")}>
                        {m}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              <div className="border-t border-slate-200/70 pt-3 dark:border-slate-800/70">
                <div className="flex flex-wrap justify-between font-mono text-[11px] text-slate-500">
                  <span>Host RAM Guard: <strong>{(hostBudget.runningRamMb / 1024).toFixed(1)} GB</strong> / {(hostBudget.usableRamMb / 1024).toFixed(1)} GB usable</span>
                  <span>{(hostBudget.allocatedRamMb / 1024).toFixed(1)} GB allocated</span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-800">
                  <div className={cn("h-full rounded-full transition-all", ramPct >= 85 ? "bg-rose-500" : ramPct >= 65 ? "bg-amber-500" : "bg-emerald-500")} style={{ width: `${ramPct}%` }} />
                </div>
              </div>
            </div>

            <div className="mt-6">
              <h2 className="font-display text-lg font-bold">Provisioned Servers</h2>
              {loading ? (
                <div className="mt-3 grid gap-4 md:grid-cols-2">
                  <div className="h-52 animate-pulse rounded-2xl bg-slate-200/50 dark:bg-slate-800/40" />
                  <div className="h-52 animate-pulse rounded-2xl bg-slate-200/50 dark:bg-slate-800/40" />
                </div>
              ) : servers.length === 0 ? (
                <div className="bento-card mt-3 rounded-3xl p-8 text-center text-sm text-slate-500">
                  No servers provisioned yet. Pick a game below to start.
                </div>
              ) : (
                <div className="mt-3 grid gap-4 lg:grid-cols-2">
                  {servers.map((srv) => (
                    <ServerCard
                      key={srv.id}
                      server={srv}
                      networkMode={networkMode}
                      busy={busyId === srv.id}
                      copiedId={copiedId}
                      onCopy={copyText}
                      onCopyGuide={copyFriendGuide}
                      onAction={handleAction}
                      onEdit={(s) => {
                        setEditingServer(s);
                        setFormError(null);
                        setShowForm(true);
                      }}
                      onBackups={openBackups}
                      onConsole={openConsole}
                      onCompose={(s) =>
                        setComposeModal({
                          title: `Docker Compose — ${s.name}`,
                          subtitle: "YAML-safe Compose file for Debian / game-dock.",
                          filename: `${s.id}.compose.yml`,
                          yaml: s.composeSnippet,
                        })
                      }
                      onDelete={setDeleteTarget}
                    />
                  ))}
                </div>
              )}
            </div>

            <CatalogSection
              catalog={catalog}
              onConfigure={(entry) => {
                setEditingServer(null);
                setInitialCatalogId(entry.id);
                setFormError(null);
                setShowForm(true);
              }}
              onAddCustom={() => {
                setTplError(null);
                setShowCustomTemplate(true);
              }}
              onDeleteCustom={deleteCustomTemplate}
            />

            {activity.length > 0 ? (
              <div className="bento-card mt-10 rounded-3xl p-5">
                <h2 className="font-display text-base font-bold">Recent Activity</h2>
                <div className="mt-3 space-y-2">
                  {activity.slice(0, 10).map((act) => (
                    <div key={act.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50/80 px-3.5 py-2 text-xs dark:bg-slate-900/60">
                      <div className="flex items-center gap-2">
                        <span className="rounded-md bg-indigo-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-indigo-700 dark:text-indigo-300">{act.action}</span>
                        <span className="font-mono font-semibold">{act.serverId}</span>
                        <span className="text-slate-500">{act.detail}</span>
                      </div>
                      <span className="font-mono text-[10px] text-slate-400">{new Date(act.createdAt).toLocaleTimeString()}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </>
        )}
      </div>

      {showForm && catalog.length > 0 ? (
        <ServerFormModal
          catalog={catalog}
          editingServer={editingServer}
          initialCatalogId={initialCatalogId}
          submitting={submitting}
          error={formError}
          onClose={() => setShowForm(false)}
          onSubmit={handleFormSubmit}
        />
      ) : null}

      {deleteTarget ? (
        <div role="dialog" aria-modal="true" onClick={() => setDeleteTarget(null)} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm">
          <div onClick={(e) => e.stopPropagation()} className="bento-card w-full max-w-md rounded-3xl p-6 shadow-2xl">
            <h2 className="font-display text-lg font-bold">Delete &quot;{deleteTarget.name}&quot;?</h2>
            <p className="mt-2 text-xs text-slate-500">World saves on disk are preserved by default.</p>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setDeleteTarget(null)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold dark:border-slate-700">Cancel</button>
              <button type="button" disabled={busyId === deleteTarget.id} onClick={() => handleAction(deleteTarget.id, "delete")} className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white">
                <Trash2 className="h-3.5 w-3.5" />
                <span>Confirm Delete</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {composeModal ? (
        <div role="dialog" aria-modal="true" onClick={() => setComposeModal(null)} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm">
          <div onClick={(e) => e.stopPropagation()} className="bento-card w-full max-w-2xl rounded-3xl p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-lg font-bold">{composeModal.title}</h2>
                <p className="text-xs text-slate-500">{composeModal.subtitle}</p>
              </div>
              <button type="button" onClick={() => setComposeModal(null)}><X className="h-5 w-5" /></button>
            </div>
            <pre className="mt-4 max-h-96 overflow-auto rounded-2xl bg-slate-950 p-4 font-mono text-xs text-emerald-300">{composeModal.yaml}</pre>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => downloadYaml(composeModal.filename, composeModal.yaml)} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold dark:border-slate-700">
                <Download className="h-3.5 w-3.5" />
                <span>Download .yml</span>
              </button>
              <button type="button" onClick={() => copyText("compose-modal", composeModal.yaml)} className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white">
                {copiedId === "compose-modal" ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedId === "compose-modal" ? "Copied" : "Copy YAML"}</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {consoleModal ? (
        <div role="dialog" aria-modal="true" onClick={() => setConsoleModal(null)} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm">
          <div onClick={(e) => e.stopPropagation()} className="bento-card w-full max-w-3xl rounded-3xl p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold">Console &amp; Logs — {consoleModal.server.name}</h2>
              <button type="button" onClick={() => setConsoleModal(null)}><X className="h-5 w-5" /></button>
            </div>
            <pre className="mt-4 max-h-72 overflow-auto rounded-2xl bg-slate-950 p-4 font-mono text-xs text-slate-200">
              {consoleModal.loading ? "Loading..." : consoleModal.lines.join("\n") || "(empty)"}
            </pre>
            {consoleModal.server.quickCommands.length > 0 ? (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {consoleModal.server.quickCommands.map((qc) => (
                  <button key={qc.command} type="button" disabled={consoleModal.sending} onClick={() => sendCommand(qc.command)} className="rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-1 font-mono text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
                    {qc.label}
                  </button>
                ))}
              </div>
            ) : null}
            <form onSubmit={(e) => { e.preventDefault(); sendCommand(); }} className="mt-3 flex gap-2">
              <input type="text" value={consoleModal.commandInput} onChange={(e) => setConsoleModal((p) => (p ? { ...p, commandInput: e.target.value } : null))} placeholder="Send RCON command..." className="flex-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-900" />
              <button type="submit" disabled={consoleModal.sending || !consoleModal.commandInput.trim()} className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white">
                <Send className="h-3.5 w-3.5" />
                <span>Send</span>
              </button>
            </form>
          </div>
        </div>
      ) : null}

      {backupModal ? (
        <div role="dialog" aria-modal="true" onClick={() => setBackupModal(null)} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm">
          <div onClick={(e) => e.stopPropagation()} className="bento-card w-full max-w-xl rounded-3xl p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold">Backups — {backupModal.server.name}</h2>
              <button type="button" onClick={() => setBackupModal(null)}><X className="h-5 w-5" /></button>
            </div>
            <div className="mt-4 flex items-center justify-between gap-2">
              <span className="text-xs text-slate-500">{backupModal.detail || "Daily auto-backup + manual snapshots."}</span>
              <button type="button" disabled={backupModal.creating} onClick={createBackup} className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-slate-950">
                <Archive className="h-3.5 w-3.5" />
                <span>{backupModal.creating ? "Backing up..." : "Create Backup"}</span>
              </button>
            </div>
            <div className="mt-4 max-h-64 space-y-2 overflow-y-auto">
              {backupModal.loading ? (
                <p className="text-xs text-slate-500">Loading...</p>
              ) : backupModal.backups.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500 dark:border-slate-700">No backups yet.</p>
              ) : (
                backupModal.backups.map((b) => (
                  <div key={b.filename} className="flex items-center justify-between gap-2 rounded-xl bg-slate-50/90 px-3.5 py-2 font-mono text-xs dark:bg-slate-900/70">
                    <span className="truncate">{b.filename}</span>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="text-[11px] text-slate-500">{Math.round(b.sizeBytes / 1024)} KB</span>
                      <button type="button" disabled={backupModal.restoring === b.filename} onClick={() => restoreBackup(b.filename)} className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/12 px-2 py-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                        <RotateCcw className="h-3 w-3" />
                        <span>Restore</span>
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      ) : null}

      {confirmDialog ? (
        <div role="dialog" aria-modal="true" onClick={() => !confirmBusy && setConfirmDialog(null)} className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm">
          <div onClick={(e) => e.stopPropagation()} className="bento-card w-full max-w-md rounded-3xl p-6 shadow-2xl">
            <h2 className="font-display text-lg font-bold">{confirmDialog.title}</h2>
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-300">{confirmDialog.description}</p>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" disabled={confirmBusy} onClick={() => setConfirmDialog(null)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold dark:border-slate-700">Cancel</button>
              <button
                type="button"
                disabled={confirmBusy}
                onClick={async () => {
                  setConfirmBusy(true);
                  try {
                    await confirmDialog.onConfirm();
                    setConfirmDialog(null);
                  } finally {
                    setConfirmBusy(false);
                  }
                }}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white disabled:opacity-50",
                  confirmDialog.variant === "danger" ? "bg-rose-600 hover:bg-rose-500" : "bg-amber-600 hover:bg-amber-500"
                )}
              >
                {confirmDialog.variant === "danger" ? <Trash2 className="h-3.5 w-3.5" /> : <RotateCcw className="h-3.5 w-3.5" />}
                <span>{confirmBusy ? "Working..." : confirmDialog.confirmLabel}</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {showCustomTemplate ? (
        <div role="dialog" aria-modal="true" onClick={() => setShowCustomTemplate(false)} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm">
          <div onClick={(e) => e.stopPropagation()} className="bento-card w-full max-w-lg rounded-3xl p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold">Add Custom Game Template</h2>
              <button type="button" onClick={() => setShowCustomTemplate(false)}><X className="h-5 w-5" /></button>
            </div>
            <form onSubmit={createCustomTemplate} className="mt-4 space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <input required type="text" value={tplName} onChange={(e) => setTplName(e.target.value)} placeholder="Game Name" className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" />
                <input type="number" value={tplAppId} onChange={(e) => setTplAppId(e.target.value)} placeholder="Steam AppID (optional)" className="rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-900" />
              </div>
              <input required type="text" value={tplImage} onChange={(e) => setTplImage(e.target.value)} placeholder="Docker Image (e.g. owner/game-server:latest)" className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-900" />
              <div className="grid gap-3 sm:grid-cols-4">
                <input required type="number" min={1024} max={65535} value={tplPort} onChange={(e) => setTplPort(e.target.value)} placeholder="Port" className="rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-900" />
                <CustomSelect value={tplProtocol} onChange={(v) => setTplProtocol(v as "tcp" | "udp" | "both")} options={[{ value: "udp", label: "UDP" }, { value: "tcp", label: "TCP" }, { value: "both", label: "Both" }]} />
                <input type="number" step={512} min={512} max={32768} value={tplRam} onChange={(e) => setTplRam(e.target.value)} placeholder="RAM MB" className="rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-900" />
                <input type="number" step={0.5} min={0.5} max={16} value={tplCpu} onChange={(e) => setTplCpu(e.target.value)} placeholder="vCPU" className="rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-900" />
              </div>
              <input type="text" value={tplVersions} onChange={(e) => setTplVersions(e.target.value)} placeholder="Version presets (comma-separated)" className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-900" />
              <label className="inline-flex items-center gap-2 text-xs font-semibold"><input type="checkbox" checked={tplMods} onChange={(e) => setTplMods(e.target.checked)} /><span>Supports Mods</span></label>
              {tplError ? <div className="rounded-xl bg-rose-500/15 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">{tplError}</div> : null}
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowCustomTemplate(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold dark:border-slate-700">Cancel</button>
                <button type="submit" disabled={tplSaving} className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white">{tplSaving ? "Saving..." : "Save Template"}</button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
