"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  Code2,
  Database,
  Download,
  Lock,
  Plus,
  Server,
  ShieldCheck,
  Wifi,
  X,
} from "lucide-react";
import { MeshGradientBackdrop } from "@/components/visuals/MeshGradientBackdrop";
import { cn } from "@/lib/utils";
import { CatalogSection } from "./CatalogSection";
import { ServerCard } from "./ServerCard";
import { ServerFormModal, type ServerFormValues } from "./ServerFormModal";
import {
  BackupsModal,
  ComposeYamlModal,
  ConfirmDialogModal,
  ConsoleModal,
  CustomTemplateModal,
  DeleteConfirmModal,
  type BackupModalState,
  type ComposeModalState,
  type ConfirmDialogState,
  type ConsoleModalState,
} from "./ServerModals";
import type {
  ActivityEntry,
  AgentHealthInfo,
  AuthState,
  CatalogEntry,
  ContainerStatsInfo,
  HostBudget,
  HostedServerItem,
} from "./types";

export function ServersWorkspace() {
  const searchParams = useSearchParams();
  const initialCreateId = searchParams.get("create") || "";

  const [catalog, setCatalog] = useState<CatalogEntry[]>([]);
  const [servers, setServers] = useState<HostedServerItem[]>([]);
  const [statsById, setStatsById] = useState<Record<string, ContainerStatsInfo | null>>({});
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

  const [composeModal, setComposeModal] = useState<ComposeModalState | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<HostedServerItem | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [activityFilter, setActivityFilter] = useState("");
  const [importingConfig, setImportingConfig] = useState(false);
  const [consoleModal, setConsoleModal] = useState<ConsoleModalState | null>(null);
  const [backupModal, setBackupModal] = useState<BackupModalState | null>(null);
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
      const list: HostedServerItem[] = srvData.servers || [];
      setServers(list);
      setActivity(srvData.activity || []);
      setStackCompose(srvData.stackComposeSnippet || "");
      if (srvData.agentMode) setAgentMode(srvData.agentMode);
      if (srvData.agentHealth) setAgentHealth(srvData.agentHealth);
      if (srvData.hostBudget) setHostBudget(srvData.hostBudget);
      if (srvData.agentMode === "live_agent" && srvData.agentHealth?.reachable) {
        const active = list.filter((s) => s.status === "online" || s.status === "booting");
        if (active.length > 0) {
          Promise.all(
            active.map(async (s) => {
              const r = await fetch(`/api/servers/${encodeURIComponent(s.id)}/stats`);
              if (!r.ok) return [s.id, null] as const;
              const d = await r.json().catch(() => ({}));
              return [s.id, (d.stats as ContainerStatsInfo | null) ?? null] as const;
            })
          ).then((entries) => {
            setStatsById((prev) => {
              const next = { ...prev };
              for (const [k, v] of entries) next[k] = v;
              return next;
            });
          });
        }
      }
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
    action: "start" | "stop" | "restart" | "pin" | "unpin" | "update" | "delete"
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

  const promptUpdateImage = (srv: HostedServerItem) => {
    setConfirmDialog({
      title: `Update Docker image for "${srv.name}"?`,
      description:
        "Runs a pre-update backup (if enabled), pulls the latest image, and recreates the container if currently running.",
      confirmLabel: "Pull & Update",
      variant: "warning",
      onConfirm: () => handleAction(srv.id, "update"),
    });
  };

  const refreshConsoleLogs = useCallback(async (serverId: string) => {
    const res = await fetch(`/api/servers/${encodeURIComponent(serverId)}/logs?tail=200`);
    const data = await res.json().catch(() => ({}));
    setConsoleModal((prev) =>
      prev && prev.server.id === serverId
        ? { ...prev, mode: data.mode || prev.mode, lines: data.lines || [], loading: false }
        : prev
    );
  }, []);

  const openConsole = async (srv: HostedServerItem) => {
    setConsoleModal({
      server: srv,
      mode: agentMode,
      lines: [],
      loading: true,
      commandInput: "",
      sending: false,
      autoTail: false,
      filter: "",
    });
    await refreshConsoleLogs(srv.id);
  };

  useEffect(() => {
    if (!consoleModal?.autoTail) return;
    const targetId = consoleModal.server.id;
    let fallbackTimer: ReturnType<typeof setInterval> | null = null;
    let es: EventSource | null = null;

    if (agentMode === "live_agent" && typeof EventSource !== "undefined") {
      es = new EventSource(`/api/servers/${encodeURIComponent(targetId)}/logs/stream`);
      es.onmessage = (ev) => {
        try {
          const data = JSON.parse(ev.data) as { lines?: string[]; mode?: string };
          if (Array.isArray(data.lines)) {
            setConsoleModal((prev) =>
              prev && prev.server.id === targetId
                ? { ...prev, lines: data.lines!, mode: data.mode || prev.mode, loading: false }
                : prev
            );
          }
        } catch {
          // ignore malformed SSE packet
        }
      };
      es.onerror = () => {
        es?.close();
        if (!fallbackTimer) {
          fallbackTimer = setInterval(() => {
            if (document.visibilityState === "visible") refreshConsoleLogs(targetId);
          }, 3000);
        }
      };
    } else {
      fallbackTimer = setInterval(() => {
        if (document.visibilityState === "visible") refreshConsoleLogs(targetId);
      }, 3000);
    }

    return () => {
      es?.close();
      if (fallbackTimer) clearInterval(fallbackTimer);
    };
  }, [consoleModal?.autoTail, consoleModal?.server.id, agentMode, refreshConsoleLogs]);

  const handleExportJson = (srv: HostedServerItem) => {
    window.location.href = `/api/servers/${encodeURIComponent(srv.id)}/export`;
  };

  const handleCloneServer = async (srv: HostedServerItem) => {
    setBusyId(srv.id);
    try {
      const res = await fetch("/api/servers/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          format: "squad-deck-server-v1",
          server: {
            catalogId: srv.catalogId,
            name: `${srv.name} Copy`.slice(0, 60),
            flavor: srv.flavor,
            version: srv.version,
            ramLimitMb: srv.ramLimitMb,
            cpuLimit: srv.cpuLimit,
            idleTimeoutMinutes: srv.idleTimeoutMinutes,
            maxPlayers: srv.maxPlayers,
            mods: srv.mods,
            config: srv.config,
          },
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBanner({ type: "error", text: data.error || "Failed to clone server" });
        return;
      }
      setBanner({ type: "success", text: `Cloned "${srv.name}" onto port ${data.hostPort}.` });
      await loadAll();
    } finally {
      setBusyId(null);
    }
  };

  const handleImportJsonFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setImportingConfig(true);
    try {
      const text = await file.text();
      const res = await fetch("/api/servers/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: text,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBanner({ type: "error", text: data.error || "Invalid server config JSON" });
        return;
      }
      setBanner({ type: "success", text: `Imported server onto port ${data.hostPort}.` });
      await loadAll();
    } catch {
      setBanner({ type: "error", text: "Failed to read JSON file." });
    } finally {
      setImportingConfig(false);
    }
  };

  const downloadConsoleLog = () => {
    if (!consoleModal) return;
    const blob = new Blob([consoleModal.lines.join("\n")], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${consoleModal.server.id}.log`;
    a.click();
    URL.revokeObjectURL(url);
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
    setBackupModal({ server: srv, backups: [], loading: true, creating: false, restoring: null, deleting: null });
    const res = await fetch(`/api/servers/${encodeURIComponent(srv.id)}/backup`);
    const data = await res.json().catch(() => ({}));
    setBackupModal((prev) =>
      prev ? { ...prev, backups: data.backups || [], detail: data.detail, loading: false } : null
    );
  };

  const deleteBackup = (filename: string) => {
    if (!backupModal) return;
    const targetServer = backupModal.server;
    setConfirmDialog({
      title: `Delete backup archive?`,
      description: `Permanently delete ${filename} for "${targetServer.name}"?`,
      confirmLabel: "Delete Backup",
      variant: "danger",
      onConfirm: async () => {
        setBackupModal((prev) => (prev ? { ...prev, deleting: filename } : null));
        const res = await fetch(
          `/api/servers/${encodeURIComponent(targetServer.id)}/backup/${encodeURIComponent(filename)}`,
          { method: "DELETE" }
        );
        const data = await res.json().catch(() => ({}));
        setBackupModal((prev) =>
          prev
            ? {
                ...prev,
                deleting: null,
                detail: res.ok ? data.detail : data.error,
                backups: res.ok ? prev.backups.filter((b) => b.filename !== filename) : prev.backups,
              }
            : null
        );
      },
    });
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
              <span>Dedicated Server Control Plane · v0.9.2</span>
            </div>
            <h1 className="mt-3 font-display text-3xl font-bold text-slate-900 dark:text-white sm:text-4xl">
              Home Server Deck
            </h1>
          </div>

          {!isLocked ? (
            <div className="flex flex-wrap items-center gap-2">
              <a
                href="/api/db/backup"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white/85 px-3.5 py-2.5 text-xs font-semibold text-slate-800 hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-900/80 dark:text-slate-100"
              >
                <Database className="h-3.5 w-3.5" />
                <span>Backup DB</span>
              </a>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-300 bg-white/85 px-3.5 py-2.5 text-xs font-semibold text-slate-800 hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-900/80 dark:text-slate-100">
                <Download className="h-3.5 w-3.5 rotate-180" />
                <span>{importingConfig ? "Importing..." : "Import JSON"}</span>
                <input type="file" accept="application/json" onChange={handleImportJsonFile} className="hidden" />
              </label>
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
                      stats={statsById[srv.id]}
                      networkMode={networkMode}
                      busy={busyId === srv.id}
                      copiedId={copiedId}
                      onCopy={copyText}
                      onCopyGuide={copyFriendGuide}
                      onAction={handleAction}
                      onUpdateImage={promptUpdateImage}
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
                      onExportJson={handleExportJson}
                      onClone={handleCloneServer}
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
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-base font-bold">Recent Activity &amp; Audit Log</h2>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={activityFilter}
                      onChange={(e) => setActivityFilter(e.target.value)}
                      placeholder="Filter server/action..."
                      className="w-44 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-mono text-[11px] dark:border-slate-700 dark:bg-slate-900"
                    />
                    <a
                      href={`/api/servers/activity?format=csv${activityFilter.trim() ? `&q=${encodeURIComponent(activityFilter.trim())}` : ""}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:border-indigo-400 dark:border-slate-700 dark:text-slate-300"
                    >
                      <Download className="h-3 w-3" />
                      <span>CSV</span>
                    </a>
                  </div>
                </div>
                <div className="mt-3 space-y-2">
                  {(activityFilter.trim()
                    ? activity.filter(
                        (a) =>
                          a.serverId.toLowerCase().includes(activityFilter.trim().toLowerCase()) ||
                          a.action.toLowerCase().includes(activityFilter.trim().toLowerCase()) ||
                          a.detail.toLowerCase().includes(activityFilter.trim().toLowerCase())
                      )
                    : activity
                  )
                    .slice(0, 15)
                    .map((act) => (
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
        <DeleteConfirmModal
          target={deleteTarget}
          busy={busyId === deleteTarget.id}
          onClose={() => setDeleteTarget(null)}
          onConfirm={() => handleAction(deleteTarget.id, "delete")}
        />
      ) : null}

      {composeModal ? (
        <ComposeYamlModal
          modal={composeModal}
          copied={copiedId === "compose-modal"}
          onClose={() => setComposeModal(null)}
          onDownload={() => downloadYaml(composeModal.filename, composeModal.yaml)}
          onCopy={() => copyText("compose-modal", composeModal.yaml)}
        />
      ) : null}

      {consoleModal ? (
        <ConsoleModal
          modal={consoleModal}
          copied={copiedId === "console-log"}
          onClose={() => setConsoleModal(null)}
          onToggleAutoTail={() =>
            setConsoleModal((p) => (p ? { ...p, autoTail: !p.autoTail } : null))
          }
          onCopyLogs={() => copyText("console-log", consoleModal.lines.join("\n"))}
          onDownloadLogs={downloadConsoleLog}
          onFilterChange={(filter) =>
            setConsoleModal((p) => (p ? { ...p, filter } : null))
          }
          onCommandInputChange={(commandInput) =>
            setConsoleModal((p) => (p ? { ...p, commandInput } : null))
          }
          onSendCommand={sendCommand}
        />
      ) : null}

      {backupModal ? (
        <BackupsModal
          modal={backupModal}
          onClose={() => setBackupModal(null)}
          onCreate={createBackup}
          onRestore={restoreBackup}
          onDelete={deleteBackup}
        />
      ) : null}

      {confirmDialog ? (
        <ConfirmDialogModal
          dialog={confirmDialog}
          busy={confirmBusy}
          onClose={() => setConfirmDialog(null)}
          onConfirm={async () => {
            setConfirmBusy(true);
            try {
              await confirmDialog.onConfirm();
              setConfirmDialog(null);
            } finally {
              setConfirmBusy(false);
            }
          }}
        />
      ) : null}

      {showCustomTemplate ? (
        <CustomTemplateModal
          tplName={tplName}
          tplAppId={tplAppId}
          tplImage={tplImage}
          tplPort={tplPort}
          tplProtocol={tplProtocol}
          tplRam={tplRam}
          tplCpu={tplCpu}
          tplVersions={tplVersions}
          tplMods={tplMods}
          tplSaving={tplSaving}
          tplError={tplError}
          onChangeName={setTplName}
          onChangeAppId={setTplAppId}
          onChangeImage={setTplImage}
          onChangePort={setTplPort}
          onChangeProtocol={setTplProtocol}
          onChangeRam={setTplRam}
          onChangeCpu={setTplCpu}
          onChangeVersions={setTplVersions}
          onChangeMods={setTplMods}
          onClose={() => setShowCustomTemplate(false)}
          onSubmit={createCustomTemplate}
        />
      ) : null}
    </div>
  );
}
