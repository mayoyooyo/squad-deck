"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ChevronDown,
  Code2,
  Cpu,
  Database,
  Download,
  HardDrive,
  Loader2,
  Lock,
  Moon,
  MoreVertical,
  Plus,
  RefreshCw,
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
  NetworkMode,
  OverviewResponse,
} from "./types";

const DEFAULT_BUDGET: HostBudget = {
  hostRamMb: 6144,
  hostRamReserveMb: 1024,
  usableRamMb: 5120,
  allocatedRamMb: 0,
  runningRamMb: 0,
  hostUsedRamMb: 0,
  availableRamMb: 5120,
  swapTotalMb: 2048,
  swapUsedMb: 0,
  freeDiskMb: null,
  runningActualRamMb: 0,
  runningReservedRamMb: 0,
};

function normalizeBudget(raw?: Partial<HostBudget> | null): HostBudget {
  if (!raw) return DEFAULT_BUDGET;
  const hostRamMb = raw.hostRamMb ?? DEFAULT_BUDGET.hostRamMb;
  const hostRamReserveMb = raw.hostRamReserveMb ?? DEFAULT_BUDGET.hostRamReserveMb;
  const usableRamMb = raw.usableRamMb ?? Math.max(0, hostRamMb - hostRamReserveMb);
  const runningActualRamMb = raw.runningActualRamMb ?? raw.runningRamMb ?? 0;
  const runningReservedRamMb = raw.runningReservedRamMb ?? raw.allocatedRamMb ?? 0;
  const availableRamMb =
    raw.availableRamMb ?? Math.max(0, hostRamMb - (raw.hostUsedRamMb ?? runningActualRamMb));
  const hostUsedRamMb = raw.hostUsedRamMb ?? Math.max(0, hostRamMb - availableRamMb);
  return {
    hostRamMb,
    hostRamReserveMb,
    usableRamMb,
    allocatedRamMb: raw.allocatedRamMb ?? 0,
    runningRamMb: raw.runningRamMb ?? runningActualRamMb,
    hostUsedRamMb,
    availableRamMb,
    swapTotalMb: raw.swapTotalMb ?? 0,
    swapUsedMb: raw.swapUsedMb ?? 0,
    freeDiskMb: typeof raw.freeDiskMb === "number" ? raw.freeDiskMb : null,
    runningActualRamMb,
    runningReservedRamMb,
  };
}

function formatGb(mb: number, decimals = 1): string {
  return (mb / 1024).toFixed(decimals);
}

export function ServersWorkspace() {
  const searchParams = useSearchParams();
  const initialCreateId = searchParams.get("create") || "";

  const [catalog, setCatalog] = useState<CatalogEntry[]>([]);
  const [servers, setServers] = useState<HostedServerItem[]>([]);
  const [statsById, setStatsById] = useState<Record<string, ContainerStatsInfo | null>>({});
  const [activity, setActivity] = useState<ActivityEntry[]>([]);
  const [stackCompose, setStackCompose] = useState("");
  const [defaults, setDefaults] = useState<{ lanIp: string; publicAddr: string }>({
    lanIp: "",
    publicAddr: "",
  });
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
  const [hostBudget, setHostBudget] = useState<HostBudget>(DEFAULT_BUDGET);
  const [networkMode, setNetworkMode] = useState<NetworkMode>("public");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<number | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [busyState, setBusyState] = useState<{ id: string; action: string } | null>(null);
  const [banner, setBanner] = useState<{ type: "error" | "success"; text: string } | null>(null);

  const [toolsOpen, setToolsOpen] = useState(false);
  const toolsMenuRef = useRef<HTMLDivElement | null>(null);

  const [pinInput, setPinInput] = useState("");
  const [pinBusy, setPinBusy] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);

  const [showForm, setShowForm] = useState(false);
  const [editingServer, setEditingServer] = useState<HostedServerItem | null>(null);
  const [initialCatalogId, setInitialCatalogId] = useState("core-keeper");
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

  const applyOverview = useCallback((data: OverviewResponse) => {
    const list = data.servers || [];
    setCatalog(data.catalog || []);
    setServers(list);
    setActivity(data.activity || []);
    setStackCompose(data.stackComposeSnippet || "");
    if (data.agentMode) setAgentMode(data.agentMode);
    if (data.agentHealth) setAgentHealth(data.agentHealth);
    if (data.defaults) setDefaults(data.defaults);
    if (data.hostBudget) setHostBudget(normalizeBudget(data.hostBudget));
    if (data.auth) {
      setAuth(data.auth);
    } else {
      setAuth((prev) => ({ ...prev, authRequired: false, authenticated: true }));
    }

    const nextStats: Record<string, ContainerStatsInfo | null> = { ...(data.statsById || {}) };
    for (const srv of list) {
      if (srv.stats !== undefined) {
        nextStats[srv.id] = srv.stats;
      }
    }
    setStatsById(nextStats);
    setLastUpdatedAt(Date.now());
  }, []);

  const loadLegacyFallback = useCallback(async () => {
    const catRes = await fetch("/api/servers/catalog");
    if (catRes.ok) {
      const catData = await catRes.json();
      setCatalog(catData.catalog || []);
      if (catData.agentMode) setAgentMode(catData.agentMode);
      if (catData.auth) setAuth(catData.auth);
      if (catData.hostBudget) setHostBudget(normalizeBudget(catData.hostBudget));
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
    if (srvData.hostBudget) setHostBudget(normalizeBudget(srvData.hostBudget));
    setLastUpdatedAt(Date.now());
  }, []);

  const loadAll = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      else setRefreshing(true);
      try {
        const res = await fetch("/api/servers/overview", { cache: "no-store" });
        if (res.status === 401 || res.status === 503) {
          const err = await res.json().catch(() => ({}));
          setAuth({
            pinConfigured: Boolean(err.pinConfigured),
            authRequired: true,
            authenticated: false,
          });
          setServers([]);
          setActivity([]);
          setStackCompose("");
          return;
        }
        if (!res.ok) {
          await loadLegacyFallback();
          return;
        }
        const data = (await res.json()) as OverviewResponse;
        applyOverview(data);
      } catch {
        // Keep existing snapshot on transient error
      } finally {
        if (!silent) setLoading(false);
        setRefreshing(false);
      }
    },
    [applyOverview, loadLegacyFallback]
  );

  // Initial load + single visibility-aware 20s poller
  useEffect(() => {
    void loadAll(false);
  }, [loadAll]);

  useEffect(() => {
    if (auth.authRequired && !auth.authenticated) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void loadAll(true);
      }
    }, 20_000);
    return () => window.clearInterval(timer);
  }, [auth.authRequired, auth.authenticated, loadAll]);

  // Open wizard automatically via ?create=<id>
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

  // Close menus & modals on Escape / outside click
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setToolsOpen(false);
      setComposeModal(null);
      setDeleteTarget(null);
      setConfirmDialog(null);
      setConsoleModal(null);
      setBackupModal(null);
      setShowForm(false);
    };
    const onMouseDown = (e: MouseEvent) => {
      if (toolsMenuRef.current && !toolsMenuRef.current.contains(e.target as Node)) {
        setToolsOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onMouseDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onMouseDown);
    };
  }, []);

  const copyText = (key: string, value: string) => {
    void navigator.clipboard.writeText(value);
    setCopiedId(key);
    setTimeout(() => setCopiedId((cur) => (cur === key ? null : cur)), 1800);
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
    const host = networkMode === "lan" ? srv.lanIp : srv.publicAddr || srv.lanIp;
    const lines = [
      `${srv.name} (${srv.catalogName})`,
      srv.catalogId === "core-keeper" && srv.gameId ? `Game ID: ${srv.gameId}` : null,
      host ? `Address: ${host.includes(":") ? host : `${host}:${srv.hostPort}`}` : null,
      `Version: ${srv.flavor} ${srv.version}`,
      srv.hasPassword ? "Password: Ask host" : null,
      srv.config.joinPackUrl ? `Mod Pack: ${srv.config.joinPackUrl}` : null,
      srv.mods.length > 0 ? `Mods: ${srv.mods.join(", ")}` : null,
    ].filter(Boolean);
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
      await loadAll(false);
    } finally {
      setPinBusy(false);
    }
  };

  const handleLock = async () => {
    setToolsOpen(false);
    await fetch("/api/auth/admin", { method: "DELETE" });
    setServers([]);
    setActivity([]);
    setShowForm(false);
    await loadAll(false);
  };

  const handleFormSubmit = async (
    values: ServerFormValues
  ): Promise<{ ok: boolean; error?: string; warning?: string; hostPort?: number; serverId?: string }> => {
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
        const msg = data.error || "Failed to save server";
        setFormError(msg);
        return { ok: false, error: msg };
      }

      if (editingServer) {
        setShowForm(false);
      }
      setBanner({
        type: data.warning ? "error" : "success",
        text:
          data.warning ||
          (editingServer
            ? `Updated "${values.name}".`
            : `Created "${values.name}" on port ${data.hostPort}.`),
      });
      await loadAll(true);
      return {
        ok: true,
        warning: data.warning,
        hostPort: data.hostPort,
        serverId: data.id || data.server?.id,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Network error";
      setFormError(msg);
      return { ok: false, error: msg };
    } finally {
      setSubmitting(false);
    }
  };

  const handleAction = async (
    id: string,
    action: "start" | "stop" | "restart" | "pin" | "unpin" | "update" | "delete"
  ) => {
    setBusyState({ id, action });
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
      await loadAll(true);
    } finally {
      setBusyState(null);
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
            if (document.visibilityState === "visible") void refreshConsoleLogs(targetId);
          }, 3000);
        }
      };
    } else {
      fallbackTimer = setInterval(() => {
        if (document.visibilityState === "visible") void refreshConsoleLogs(targetId);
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
    setBusyState({ id: srv.id, action: "clone" });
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
      setBanner({
        type: "success",
        text: `Cloned "${srv.name}" onto port ${data.hostPort}.`,
      });
      await loadAll(true);
    } finally {
      setBusyState(null);
    }
  };

  const handleImportJsonFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    setToolsOpen(false);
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
      setBanner({
        type: "success",
        text: `Imported server onto port ${data.hostPort}.`,
      });
      await loadAll(true);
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
            lines: [
              ...prev.lines,
              `> ${command}`,
              res.ok ? data.output || data.detail : `[error] ${data.error}`,
            ],
          }
        : null
    );
  };

  const openBackups = async (srv: HostedServerItem) => {
    setBackupModal({
      server: srv,
      backups: [],
      loading: true,
      creating: false,
      restoring: null,
      deleting: null,
    });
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
      title: "Delete backup archive?",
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
    const res = await fetch(`/api/servers/${encodeURIComponent(backupModal.server.id)}/backup`, {
      method: "POST",
    });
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
        const res = await fetch(
          `/api/servers/${encodeURIComponent(targetServer.id)}/backup/restore`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ filename }),
          }
        );
        const data = await res.json().catch(() => ({}));
        setBackupModal((prev) =>
          prev ? { ...prev, restoring: null, detail: res.ok ? data.detail : data.error } : null
        );
        await loadAll(true);
      },
    });
  };

  const isLocked = auth.authRequired && !auth.authenticated;

  // Split servers into 2 zones: Active (online/booting) vs Sleeping/Stopped
  const { activeServers, inactiveServers } = useMemo(() => {
    const active: HostedServerItem[] = [];
    const inactive: HostedServerItem[] = [];
    for (const s of servers) {
      if (s.status === "online" || s.status === "booting") active.push(s);
      else inactive.push(s);
    }
    return { activeServers: active, inactiveServers: inactive };
  }, [servers]);

  // Accurate Host Resource Guard math
  const hostRamMb = Math.max(1, hostBudget.hostRamMb);
  const serverActualMb = Math.min(
    hostBudget.hostUsedRamMb,
    Math.max(0, hostBudget.runningActualRamMb)
  );
  const osOtherMb = Math.max(0, hostBudget.hostUsedRamMb - serverActualMb);
  const serverActualPct = Math.min(100, (serverActualMb / hostRamMb) * 100);
  const osOtherPct = Math.min(100 - serverActualPct, (osOtherMb / hostRamMb) * 100);

  const usableRamMb = Math.max(1, hostBudget.usableRamMb);
  const reservedOverUsable = hostBudget.allocatedRamMb > hostBudget.usableRamMb;
  const reservedPct = Math.min(100, Math.round((hostBudget.allocatedRamMb / usableRamMb) * 100));

  const swapTotalMb = hostBudget.swapTotalMb;
  const swapPct =
    swapTotalMb > 0 ? Math.min(100, Math.round((hostBudget.swapUsedMb / swapTotalMb) * 100)) : 0;
  const swapDanger = swapTotalMb > 0 && swapPct > 80;

  const freeDiskGb = hostBudget.freeDiskMb !== null ? hostBudget.freeDiskMb / 1024 : null;
  const diskLow = freeDiskGb !== null && freeDiskGb < 5;
  const diskCritical = freeDiskGb !== null && freeDiskGb < 2;

  const renderServerCard = (srv: HostedServerItem) => (
    <ServerCard
      key={srv.id}
      server={srv}
      stats={statsById[srv.id]}
      networkMode={networkMode}
      busy={busyState?.id === srv.id}
      busyAction={busyState?.id === srv.id ? busyState.action : null}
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
  );

  return (
    <div className="relative min-h-screen pb-24">
      <MeshGradientBackdrop intensity="subtle" />

      <div className="relative z-10 mx-auto max-w-7xl px-4 pt-8 sm:px-6 lg:px-8">
        {/* Crisp Header */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <div className="inline-flex h-7 items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 font-mono text-xs font-semibold leading-none text-amber-700 dark:text-amber-300">
              <Server className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Dedicated Server Control Plane · v2.1.0</span>
            </div>
            <h1 className="mt-3 font-display text-3xl font-bold text-slate-900 dark:text-white sm:text-4xl">
              Home Server Deck
            </h1>
          </div>

          {!isLocked ? (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={refreshing || loading}
                onClick={() => void loadAll(true)}
                title="Refresh snapshot"
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white/85 px-3.5 text-xs font-semibold leading-none text-slate-700 transition hover:border-indigo-400 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900/80 dark:text-slate-200"
              >
                <RefreshCw className={cn("h-3.5 w-3.5 shrink-0", refreshing && "animate-spin")} />
                <span className="hidden sm:inline">Refresh</span>
              </button>

              {/* More Tools Dropdown */}
              <div ref={toolsMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setToolsOpen((v) => !v)}
                  className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white/85 px-3.5 text-xs font-semibold leading-none text-slate-800 transition hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-900/80 dark:text-slate-100"
                >
                  <MoreVertical className="h-3.5 w-3.5 shrink-0" />
                  <span>More Tools</span>
                  <ChevronDown
                    className={cn("h-3.5 w-3.5 shrink-0 transition", toolsOpen && "rotate-180")}
                  />
                </button>

                {toolsOpen ? (
                  <div className="absolute right-0 z-30 mt-2 w-52 overflow-hidden rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                    <a
                      href="/api/db/backup"
                      onClick={() => setToolsOpen(false)}
                      className="flex h-9 w-full items-center gap-2.5 rounded-xl px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <Database className="h-4 w-4 shrink-0 text-indigo-500" />
                      <span className="truncate">Backup DB</span>
                    </a>
                    <label className="flex h-9 w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800">
                      {importingConfig ? (
                        <Loader2 className="h-4 w-4 shrink-0 animate-spin text-indigo-500" />
                      ) : (
                        <Download className="h-4 w-4 shrink-0 rotate-180 text-emerald-500" />
                      )}
                      <span className="truncate">
                        {importingConfig ? "Importing..." : "Import JSON"}
                      </span>
                      <input
                        type="file"
                        accept="application/json"
                        onChange={handleImportJsonFile}
                        className="hidden"
                      />
                    </label>
                    {servers.length > 0 ? (
                      <button
                        type="button"
                        onClick={() => {
                          setToolsOpen(false);
                          setComposeModal({
                            title: "Full Stack Docker Compose",
                            subtitle: `${servers.length} provisioned server(s).`,
                            filename: "squad-deck-servers.compose.yml",
                            yaml: stackCompose,
                          });
                        }}
                        className="flex h-9 w-full items-center gap-2.5 rounded-xl px-3 text-left text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <Code2 className="h-4 w-4 shrink-0 text-sky-500" />
                        <span className="truncate">Export Stack</span>
                      </button>
                    ) : null}
                    {auth.pinConfigured ? (
                      <button
                        type="button"
                        onClick={() => void handleLock()}
                        className="flex h-9 w-full items-center gap-2.5 rounded-xl px-3 text-left text-xs font-semibold text-rose-600 transition hover:bg-rose-500/10 dark:text-rose-400"
                      >
                        <Lock className="h-4 w-4 shrink-0" />
                        <span className="truncate">Lock</span>
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </div>

              <button
                type="button"
                onClick={() => {
                  const preferred =
                    catalog.find((c) => c.id === "core-keeper") ?? catalog[0];
                  if (preferred) {
                    setEditingServer(null);
                    setInitialCatalogId(preferred.id);
                    setFormError(null);
                    setShowForm(true);
                  }
                }}
                disabled={catalog.length === 0}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 text-sm font-semibold leading-none text-white shadow-sm transition hover:bg-indigo-500 disabled:opacity-50"
              >
                <Plus className="h-4 w-4 shrink-0" />
                <span>Create Server</span>
              </button>
            </div>
          ) : null}
        </div>

        {/* Status Banner */}
        {banner ? (
          <div
            className={cn(
              "mt-5 flex min-w-0 items-center justify-between gap-3 overflow-hidden rounded-2xl border px-4 py-3 text-xs font-medium",
              banner.type === "error"
                ? "border-rose-500/40 bg-rose-500/12 text-rose-700 dark:text-rose-300"
                : "border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
            )}
          >
            <span className="min-w-0 flex-1 truncate">{banner.text}</span>
            <button
              type="button"
              onClick={() => setBanner(null)}
              aria-label="Dismiss"
              className="shrink-0"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : null}

        {isLocked ? (
          <div className="bento-card mx-auto mt-10 max-w-md overflow-hidden rounded-3xl p-8 text-center shadow-lg">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-600">
              <Lock className="h-6 w-6" />
            </div>
            <h2 className="mt-4 font-display text-2xl font-bold">
              Sign In or Admin PIN Required
            </h2>
            {auth.pinConfigured ? (
              <form onSubmit={handleUnlockPin} className="mt-5 space-y-3">
                <input
                  autoFocus
                  type="password"
                  inputMode="numeric"
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value)}
                  placeholder="Enter PIN..."
                  className="h-10 w-full rounded-xl border border-slate-300 bg-white px-4 text-center font-mono text-base tracking-[0.25em] focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900"
                />
                {pinError ? (
                  <div className="rounded-xl bg-rose-500/15 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                    {pinError}
                  </div>
                ) : null}
                <button
                  type="submit"
                  disabled={pinBusy || !pinInput.trim()}
                  className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-semibold leading-none text-white hover:bg-indigo-500 disabled:opacity-50"
                >
                  {pinBusy ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ShieldCheck className="h-4 w-4" />
                  )}
                  <span>{pinBusy ? "Verifying..." : "Unlock Server Deck"}</span>
                </button>
              </form>
            ) : (
              <p className="mt-3 rounded-2xl bg-amber-500/10 p-4 text-xs text-amber-800 dark:text-amber-200">
                Please sign in at{" "}
                <a href="/login" className="font-semibold underline">
                  /login
                </a>{" "}
                or configure <code className="font-mono">SQUAD_DECK_ADMIN_PIN</code>.
              </p>
            )}
          </div>
        ) : (
          <>
            {/* Accurate Host Resource Guard */}
            <div className="bento-card mt-6 min-w-0 space-y-4 overflow-hidden rounded-3xl p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 flex-wrap items-center gap-2 text-xs">
                  <span
                    className={cn(
                      "inline-flex h-7 max-w-full items-center gap-1.5 rounded-full border px-3 font-mono font-semibold leading-none",
                      agentMode === "live_agent" && agentHealth.reachable
                        ? "border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                        : "border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300"
                    )}
                  >
                    <span
                      className={cn(
                        "h-2 w-2 shrink-0 rounded-full",
                        agentMode === "live_agent" && agentHealth.reachable
                          ? "bg-emerald-500"
                          : "bg-indigo-500"
                      )}
                    />
                    <span className="truncate">
                      {agentMode === "live_agent" && agentHealth.reachable
                        ? `Live game-dock${agentHealth.dockerVersion ? ` · Docker ${agentHealth.dockerVersion}` : ""}${agentHealth.cpuCores ? ` · ${agentHealth.cpuCores} vCPU` : ""}`
                        : "Local Preview & Compose Mode"}
                    </span>
                  </span>

                  {lastUpdatedAt ? (
                    <span className="font-mono text-[11px] text-slate-400">
                      Updated {new Date(lastUpdatedAt).toLocaleTimeString()}
                    </span>
                  ) : null}
                </div>

                {/* Network Mode Toggle (Public / LAN) */}
                <div className="flex shrink-0 items-center gap-2">
                  <Wifi className="h-3.5 w-3.5 text-slate-400" />
                  <div className="inline-flex h-10 items-center rounded-xl border border-slate-200 bg-slate-100/80 p-1 text-xs font-semibold dark:border-slate-700 dark:bg-slate-900">
                    <button
                      type="button"
                      onClick={() => setNetworkMode("public")}
                      className={cn(
                        "inline-flex h-8 items-center rounded-lg px-3 leading-none transition",
                        networkMode === "public"
                          ? "bg-white text-indigo-600 shadow-xs dark:bg-slate-800 dark:text-indigo-300"
                          : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                      )}
                    >
                      Public (playit.gg / Domain)
                    </button>
                    <button
                      type="button"
                      onClick={() => setNetworkMode("lan")}
                      className={cn(
                        "inline-flex h-8 items-center rounded-lg px-3 leading-none transition",
                        networkMode === "lan"
                          ? "bg-white text-indigo-600 shadow-xs dark:bg-slate-800 dark:text-indigo-300"
                          : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                      )}
                    >
                      LAN
                    </button>
                  </div>
                </div>
              </div>

              {/* 4 Accurate Meters */}
              <div className="grid grid-cols-1 gap-3 border-t border-slate-200/70 pt-4 sm:grid-cols-2 lg:grid-cols-4 dark:border-slate-800/70">
                {/* 1. Real Host RAM (2-segment bar) */}
                <div className="min-w-0 overflow-hidden rounded-2xl border border-slate-200/70 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/50">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                    <span className="truncate">Real Host RAM</span>
                    <span className="shrink-0 font-mono text-emerald-600 dark:text-emerald-400">
                      {formatGb(hostBudget.availableRamMb)} GB free
                    </span>
                  </div>
                  <div className="mt-1 truncate font-mono text-sm font-bold text-slate-900 dark:text-white">
                    {formatGb(hostBudget.hostUsedRamMb)} / {formatGb(hostBudget.hostRamMb)} GB
                  </div>
                  <div className="mt-2 flex h-2.5 w-full overflow-hidden rounded-full bg-slate-200/90 dark:bg-slate-800">
                    <div
                      className="h-full bg-emerald-500 transition-all"
                      style={{ width: `${serverActualPct}%` }}
                      title={`Active servers actual RAM: ${formatGb(serverActualMb, 2)} GB`}
                    />
                    <div
                      className="h-full bg-sky-500/80 transition-all"
                      style={{ width: `${osOtherPct}%` }}
                      title={`OS & other apps: ${formatGb(osOtherMb, 2)} GB`}
                    />
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <span className="h-2 w-2 rounded-full bg-emerald-500" />
                      Servers {formatGb(serverActualMb)}G
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="h-2 w-2 rounded-full bg-sky-500/80" />
                      OS/Apps {formatGb(osOtherMb)}G
                    </span>
                  </div>
                </div>

                {/* 2. Reserved Container Limits */}
                <div
                  className={cn(
                    "min-w-0 overflow-hidden rounded-2xl border p-3.5",
                    reservedOverUsable
                      ? "border-amber-500/45 bg-amber-500/[0.08]"
                      : "border-slate-200/70 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-900/50"
                  )}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                    <span className="truncate">Reserved Limits</span>
                    {reservedOverUsable ? (
                      <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-amber-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-700 dark:text-amber-300">
                        <AlertTriangle className="h-2.5 w-2.5" />
                        Over
                      </span>
                    ) : (
                      <span className="shrink-0 font-mono text-slate-500">{reservedPct}%</span>
                    )}
                  </div>
                  <div className="mt-1 truncate font-mono text-sm font-bold text-slate-900 dark:text-white">
                    {formatGb(hostBudget.allocatedRamMb)} / {formatGb(hostBudget.usableRamMb)} GB
                  </div>
                  <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-200/90 dark:bg-slate-800">
                    <div
                      className={cn(
                        "h-full rounded-full transition-all",
                        reservedOverUsable ? "bg-amber-500" : "bg-indigo-500"
                      )}
                      style={{ width: `${reservedPct}%` }}
                    />
                  </div>
                  <div className="mt-1.5 truncate font-mono text-[10px] text-slate-500 dark:text-slate-400">
                    Active limits {formatGb(hostBudget.runningReservedRamMb)}G · OS reserve{" "}
                    {formatGb(hostBudget.hostRamReserveMb)}G
                  </div>
                </div>

                {/* 3. Swap Meter */}
                <div
                  className={cn(
                    "min-w-0 overflow-hidden rounded-2xl border p-3.5",
                    swapDanger
                      ? "border-rose-500/50 bg-rose-500/[0.08]"
                      : "border-slate-200/70 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-900/50"
                  )}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                    <span className="inline-flex min-w-0 items-center gap-1">
                      <Cpu className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span className="truncate">Swap Memory</span>
                    </span>
                    {swapDanger ? (
                      <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-rose-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-rose-700 dark:text-rose-300">
                        <AlertTriangle className="h-2.5 w-2.5" />
                        {swapPct}%
                      </span>
                    ) : (
                      <span className="shrink-0 font-mono text-slate-500">
                        {swapTotalMb > 0 ? `${swapPct}%` : "—"}
                      </span>
                    )}
                  </div>
                  <div className="mt-1 truncate font-mono text-sm font-bold text-slate-900 dark:text-white">
                    {swapTotalMb > 0
                      ? `${formatGb(hostBudget.swapUsedMb, 2)} / ${formatGb(swapTotalMb)} GB`
                      : "N/A"}
                  </div>
                  <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-200/90 dark:bg-slate-800">
                    <div
                      className={cn(
                        "h-full rounded-full transition-all",
                        swapDanger ? "bg-rose-500" : swapPct >= 50 ? "bg-amber-500" : "bg-emerald-500"
                      )}
                      style={{ width: `${swapPct}%` }}
                    />
                  </div>
                  <div className="mt-1.5 truncate font-mono text-[10px] text-slate-500 dark:text-slate-400">
                    {swapDanger
                      ? "Swap > 80% — stop an idle server"
                      : "Red alert triggers above 80%"}
                  </div>
                </div>

                {/* 4. Disk Meter */}
                <div
                  className={cn(
                    "min-w-0 overflow-hidden rounded-2xl border p-3.5",
                    diskCritical
                      ? "border-rose-500/50 bg-rose-500/[0.08]"
                      : diskLow
                        ? "border-amber-500/45 bg-amber-500/[0.08]"
                        : "border-slate-200/70 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-900/50"
                  )}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                    <span className="inline-flex min-w-0 items-center gap-1">
                      <HardDrive className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span className="truncate">Free Disk</span>
                    </span>
                    {diskCritical || diskLow ? (
                      <span
                        className={cn(
                          "shrink-0 rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold",
                          diskCritical
                            ? "bg-rose-500/20 text-rose-700 dark:text-rose-300"
                            : "bg-amber-500/20 text-amber-700 dark:text-amber-300"
                        )}
                      >
                        Low
                      </span>
                    ) : (
                      <span className="shrink-0 font-mono text-emerald-600 dark:text-emerald-400">
                        Healthy
                      </span>
                    )}
                  </div>
                  <div className="mt-1 truncate font-mono text-sm font-bold text-slate-900 dark:text-white">
                    {freeDiskGb !== null ? `${freeDiskGb.toFixed(1)} GB free` : "—"}
                  </div>
                  <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-200/90 dark:bg-slate-800">
                    <div
                      className={cn(
                        "h-full rounded-full transition-all",
                        diskCritical ? "bg-rose-500" : diskLow ? "bg-amber-500" : "bg-emerald-500"
                      )}
                      style={{
                        width:
                          freeDiskGb !== null
                            ? `${Math.min(100, Math.max(8, (freeDiskGb / 48) * 100))}%`
                            : "0%",
                      }}
                    />
                  </div>
                  <div className="mt-1.5 truncate font-mono text-[10px] text-slate-500 dark:text-slate-400">
                    For world saves, images &amp; backups
                  </div>
                </div>
              </div>
            </div>

            {/* 2-Zone Server Dashboard */}
            {loading ? (
              <div className="mt-6 grid gap-4 lg:grid-cols-2">
                <div className="h-60 animate-pulse rounded-3xl border border-slate-200/60 bg-slate-200/40 dark:border-slate-800/60 dark:bg-slate-800/35" />
                <div className="h-60 animate-pulse rounded-3xl border border-slate-200/60 bg-slate-200/40 dark:border-slate-800/60 dark:bg-slate-800/35" />
              </div>
            ) : servers.length === 0 ? (
              <div className="bento-card mt-6 rounded-3xl p-10 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-500/12 text-indigo-500">
                  <Server className="h-6 w-6" />
                </div>
                <h3 className="mt-3 font-display text-lg font-bold text-slate-900 dark:text-white">
                  No servers provisioned yet
                </h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Click Create Server above or launch Core Keeper below to deploy your first server.
                </p>
              </div>
            ) : (
              <div className="mt-7 space-y-8">
                {/* Zone 1: Active / Online / Booting Servers */}
                <section>
                  <div className="mb-3 flex items-center gap-2.5">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.65)]" />
                    <h2 className="truncate font-display text-lg font-bold text-slate-900 dark:text-white">
                      Active / Online / Booting Servers
                    </h2>
                    <span className="inline-flex h-5 shrink-0 items-center rounded-full bg-emerald-500/15 px-2.5 font-mono text-[11px] font-bold leading-none text-emerald-700 dark:text-emerald-300">
                      {activeServers.length}
                    </span>
                  </div>
                  {activeServers.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-300/80 bg-white/40 px-5 py-6 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900/30 dark:text-slate-400">
                      No servers are currently online — start one from the Sleeping / Stopped zone below.
                    </div>
                  ) : (
                    <div className="grid gap-4 lg:grid-cols-2">
                      {activeServers.map(renderServerCard)}
                    </div>
                  )}
                </section>

                {/* Zone 2: Sleeping / Stopped Servers */}
                <section>
                  <div className="mb-3 flex items-center gap-2.5">
                    <Moon className="h-4 w-4 shrink-0 text-indigo-400" />
                    <h2 className="truncate font-display text-lg font-bold text-slate-900 dark:text-white">
                      Sleeping / Stopped Servers
                    </h2>
                    <span className="inline-flex h-5 shrink-0 items-center rounded-full bg-slate-200/80 px-2.5 font-mono text-[11px] font-bold leading-none text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      {inactiveServers.length}
                    </span>
                  </div>
                  {inactiveServers.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-300/80 bg-white/40 px-5 py-5 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900/30 dark:text-slate-400">
                      All provisioned servers are currently active.
                    </div>
                  ) : (
                    <div className="grid gap-4 lg:grid-cols-2">
                      {inactiveServers.map(renderServerCard)}
                    </div>
                  )}
                </section>
              </div>
            )}

            <CatalogSection
              catalog={catalog}
              loading={loading}
              onConfigure={(entry) => {
                setEditingServer(null);
                setInitialCatalogId(entry.id);
                setFormError(null);
                setShowForm(true);
              }}
            />

            {activity.length > 0 ? (
              <div className="bento-card mt-10 min-w-0 overflow-hidden rounded-3xl p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    Recent Activity &amp; Audit Log
                  </h2>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={activityFilter}
                      onChange={(e) => setActivityFilter(e.target.value)}
                      placeholder="Filter server/action..."
                      className="h-10 w-48 rounded-xl border border-slate-200 bg-white px-3 font-mono text-xs leading-none focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900"
                    />
                    <a
                      href={`/api/servers/activity?format=csv${activityFilter.trim() ? `&q=${encodeURIComponent(activityFilter.trim())}` : ""}`}
                      className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-3.5 text-xs font-semibold leading-none text-slate-600 transition hover:border-indigo-400 dark:border-slate-700 dark:text-slate-300"
                    >
                      <Download className="h-3.5 w-3.5" />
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
                      <div
                        key={act.id}
                        className="flex min-w-0 flex-wrap items-center justify-between gap-2 overflow-hidden rounded-xl bg-slate-50/80 px-3.5 py-2 text-xs dark:bg-slate-900/60"
                      >
                        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                          <span className="shrink-0 rounded-md bg-indigo-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-indigo-700 dark:text-indigo-300">
                            {act.action}
                          </span>
                          <span className="truncate font-mono font-semibold">{act.serverId}</span>
                          <span className="min-w-0 truncate text-slate-500 dark:text-slate-400">
                            {act.detail}
                          </span>
                        </div>
                        <span className="shrink-0 font-mono text-[10px] text-slate-400">
                          {new Date(act.createdAt).toLocaleTimeString()}
                        </span>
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
          hostBudget={hostBudget}
          maxCpuCores={agentHealth.cpuCores || 4}
          defaultLanIp={defaults.lanIp}
          defaultPublicAddr={defaults.publicAddr}
          submitting={submitting}
          error={formError}
          onClose={() => setShowForm(false)}
          onSubmit={handleFormSubmit}
        />
      ) : null}

      {deleteTarget ? (
        <DeleteConfirmModal
          target={deleteTarget}
          busy={busyState?.id === deleteTarget.id && busyState.action === "delete"}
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
    </div>
  );
}
