"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { AnimatePresence, motion } from "framer-motion";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ChevronDown,
  Code2,
  Cpu,
  Database,
  Download,
  Globe,
  HardDrive,
  Loader2,
  Lock,
  Moon,
  MoreVertical,
  Plus,
  RefreshCw,
  Server,
  ShieldCheck,
  X,
} from "lucide-react";
import { MeshGradientBackdrop } from "@/components/visuals/MeshGradientBackdrop";
import { ColorSwipeHeading } from "@/components/motion/ColorSwipeHeading";
import { DecryptedText } from "@/components/motion/DecryptedText";
import { APP_CONFIG } from "@/lib/config";
import { cn, isPublicAddress } from "@/lib/utils";
import { CatalogSection } from "./CatalogSection";
import { ServerCard } from "./ServerCard";
import type { PlayitStatus } from "@/lib/servers/playit";
import type { ServerFormValues } from "./ServerFormModal";
import type {
  BackupModalState,
  ComposeModalState,
  ConfirmDialogState,
  ConsoleModalState,
} from "./ServerModals";

const ServerFormModal = dynamic(
  () => import("./ServerFormModal").then((m) => m.ServerFormModal),
  { ssr: false }
);
const PlayitSetupModal = dynamic(
  () => import("./PlayitSetupModal").then((m) => m.PlayitSetupModal),
  { ssr: false }
);
const DeleteConfirmModal = dynamic(
  () => import("./ServerModals").then((m) => m.DeleteConfirmModal),
  { ssr: false }
);
const ComposeYamlModal = dynamic(
  () => import("./ServerModals").then((m) => m.ComposeYamlModal),
  { ssr: false }
);
const ConsoleModal = dynamic(
  () => import("./ServerModals").then((m) => m.ConsoleModal),
  { ssr: false }
);
const BackupsModal = dynamic(
  () => import("./ServerModals").then((m) => m.BackupsModal),
  { ssr: false }
);
const ConfirmDialogModal = dynamic(
  () => import("./ServerModals").then((m) => m.ConfirmDialogModal),
  { ssr: false }
);
import type {
  ActivityEntry,
  AgentHealthInfo,
  AuthState,
  CatalogEntry,
  ContainerStatsInfo,
  HostBudget,
  HostedServerItem,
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

function formatVersionLabel(flavor: string, version: string): string {
  const f = (flavor || "").trim();
  const v = (version || "").trim();
  if (!f) return v || "latest";
  if (!v) return f;
  if (f.toLowerCase() === v.toLowerCase()) return v;
  return `${f} · ${v}`;
}

export function ServersWorkspace() {
  const searchParams = useSearchParams();
  const initialCreateId = searchParams.get("create") || "";

  const [catalog, setCatalog] = useState<CatalogEntry[]>([]);
  const [servers, setServers] = useState<HostedServerItem[]>([]);
  const [statsById, setStatsById] = useState<Record<string, ContainerStatsInfo | null>>({});
  const [activity, setActivity] = useState<ActivityEntry[]>([]);
  const [stackCompose, setStackCompose] = useState("");
  const [defaultPublicAddr, setDefaultPublicAddr] = useState("");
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
  const [showPlayit, setShowPlayit] = useState(false);
  const [playitStatus, setPlayitStatus] = useState<PlayitStatus | null>(null);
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
    if (data.defaults?.publicAddr) setDefaultPublicAddr(data.defaults.publicAddr);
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

  useEffect(() => {
    if (auth.authRequired && !auth.authenticated) return;
    let cancelled = false;
    fetch("/api/servers/playit", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: PlayitStatus | null) => {
        if (!cancelled && d) setPlayitStatus(d);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [auth.authRequired, auth.authenticated]);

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
      setShowPlayit(false);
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
    const publicHost = isPublicAddress(srv.publicAddr || "") ? (srv.publicAddr || "").trim() : "";
    const lines = [
      `${srv.name} (${srv.catalogName})`,
      srv.catalogId === "core-keeper" && srv.gameId ? `Game ID: ${srv.gameId}` : null,
      publicHost
        ? `Address: ${publicHost.includes(":") ? publicHost : `${publicHost}:${srv.hostPort}`}`
        : srv.catalogId === "core-keeper"
          ? "Join: Direct via Session Game ID (no IP required)"
          : null,
      `Version: ${formatVersionLabel(srv.flavor, srv.version)}`,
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
    setShowPlayit(false);
    setPlayitStatus(null);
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
      const sanitizedPublic = isPublicAddress(values.publicAddr) ? values.publicAddr.trim() : "";
      const res = await fetch(url, {
        method: editingServer ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...values,
          password: values.password || undefined,
          publicAddr: editingServer ? sanitizedPublic : sanitizedPublic || undefined,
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
    <div className="relative min-h-[calc(100dvh-4rem)] pb-24">
      <MeshGradientBackdrop intensity="subtle" />

      <div className="relative z-10 mx-auto max-w-7xl px-4 pt-8 sm:px-6 lg:px-8">
        {/* Crisp Header */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <div className="inline-flex h-6 items-center gap-2 rounded-full border border-[#e2e5ea] bg-white px-2.5 font-mono text-[11px] font-medium leading-none text-[#4b5563] dark:border-[#252a34] dark:bg-[#111318] dark:text-[#9aa3b2]">
              <Server className="h-3 w-3 shrink-0" />
              <DecryptedText text={`Control Plane · v${APP_CONFIG.APP_VERSION}`} trigger="both" intervalMs={35} className="truncate" />
            </div>
            <ColorSwipeHeading
              as="h1"
              accent="amber"
              className="mt-2.5 font-display text-3xl font-semibold tracking-tight text-[#0f1115] dark:text-[#f0f2f5]"
            >
              Home Server Deck
            </ColorSwipeHeading>
          </div>

          {!isLocked ? (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={refreshing || loading}
                onClick={() => void loadAll(true)}
                title="Refresh snapshot"
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-[#e2e5ea] bg-white px-3.5 text-xs font-medium leading-none text-[#0f1115] transition hover:bg-[#f3f4f6] disabled:opacity-50 dark:border-[#252a34] dark:bg-[#111318] dark:text-[#f0f2f5] dark:hover:bg-[#171a21]"
              >
                <RefreshCw className={cn("h-3.5 w-3.5 shrink-0", refreshing && "animate-spin")} />
                <span className="hidden sm:inline">Refresh</span>
              </button>

              <button
                type="button"
                onClick={() => setShowPlayit(true)}
                title="Public tunnel setup (playit.gg)"
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-[#e2e5ea] bg-white px-3.5 text-xs font-medium leading-none text-[#0f1115] transition hover:bg-[#f3f4f6] dark:border-[#252a34] dark:bg-[#111318] dark:text-[#f0f2f5] dark:hover:bg-[#171a21]"
              >
                <Globe className="h-3.5 w-3.5 shrink-0 text-blue-500" />
                <span className="hidden sm:inline">Tunnel</span>
                <span
                  className={cn(
                    "h-2 w-2 shrink-0 rounded-full",
                    playitStatus?.connected
                      ? "bg-emerald-500"
                      : playitStatus?.running
                        ? "bg-amber-400"
                        : "bg-zinc-400"
                  )}
                />
              </button>

              {/* More Tools Dropdown */}
              <div ref={toolsMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setToolsOpen((v) => !v)}
                  className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-[#e2e5ea] bg-white px-3.5 text-xs font-medium leading-none text-[#0f1115] transition hover:bg-[#f3f4f6] dark:border-[#252a34] dark:bg-[#111318] dark:text-[#f0f2f5] dark:hover:bg-[#171a21]"
                >
                  <MoreVertical className="h-3.5 w-3.5 shrink-0" />
                  <span>More Tools</span>
                  <ChevronDown
                    className={cn("h-3.5 w-3.5 shrink-0 transition", toolsOpen && "rotate-180")}
                  />
                </button>

                <AnimatePresence>
                {toolsOpen ? (
                  <motion.div
                    initial={{ opacity: 0, y: -6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.98 }}
                    transition={{ duration: 0.14 }}
                    className="absolute right-0 z-30 mt-2 w-52 overflow-hidden rounded-xl border border-[#e2e5ea] bg-white p-1 shadow-lg dark:border-[#252a34] dark:bg-[#111318]"
                  >
                    <a
                      href="/api/db/backup"
                      onClick={() => setToolsOpen(false)}
                      className="flex h-9 w-full items-center gap-2.5 rounded-lg px-3 text-xs font-medium text-[#0f1115] transition hover:bg-[#f3f4f6] dark:text-[#f0f2f5] dark:hover:bg-[#171a21]"
                    >
                      <Database className="h-3.5 w-3.5 shrink-0 text-[#6b7280]" />
                      <span className="truncate">Backup DB</span>
                    </a>
                    <label className="flex h-9 w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 text-xs font-medium text-[#0f1115] transition hover:bg-[#f3f4f6] dark:text-[#f0f2f5] dark:hover:bg-[#171a21]">
                      {importingConfig ? (
                        <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#6b7280]" />
                      ) : (
                        <Download className="h-3.5 w-3.5 shrink-0 rotate-180 text-[#6b7280]" />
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
                        className="flex h-9 w-full items-center gap-2.5 rounded-lg px-3 text-left text-xs font-medium text-[#0f1115] transition hover:bg-[#f3f4f6] dark:text-[#f0f2f5] dark:hover:bg-[#171a21]"
                      >
                        <Code2 className="h-3.5 w-3.5 shrink-0 text-[#6b7280]" />
                        <span className="truncate">Export Stack</span>
                      </button>
                    ) : null}
                    {auth.pinConfigured ? (
                      <button
                        type="button"
                        onClick={() => void handleLock()}
                        className="flex h-9 w-full items-center gap-2.5 rounded-lg px-3 text-left text-xs font-medium text-rose-600 transition hover:bg-rose-500/10 dark:text-rose-400"
                      >
                        <Lock className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">Lock</span>
                      </button>
                    ) : null}
                  </motion.div>
                ) : null}
                </AnimatePresence>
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
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#3b82f6] px-4 text-xs font-semibold leading-none text-white shadow-sm shadow-blue-500/20 transition hover:bg-[#2563eb] disabled:opacity-50"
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
              "mt-5 flex min-w-0 items-center justify-between gap-3 overflow-hidden rounded-xl border px-4 py-3 text-xs font-medium",
              banner.type === "error"
                ? "border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-400"
                : "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
            )}
          >
            <span className="min-w-0 flex-1 truncate">{banner.text}</span>
            <button
              type="button"
              onClick={() => setBanner(null)}
              aria-label="Dismiss"
              className="shrink-0 opacity-75 hover:opacity-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : null}

        {isLocked ? (
          <div className="mx-auto mt-10 max-w-md overflow-hidden rounded-2xl border border-[#e2e5ea] bg-white p-8 text-center dark:border-[#252a34] dark:bg-[#111318]">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-[#e2e5ea] bg-[#f3f4f6] text-[#0f1115] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#f0f2f5]">
              <Lock className="h-5 w-5" />
            </div>
            <h2 className="mt-4 font-display text-xl font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
              Server Deck PIN Required
            </h2>
            <p className="mt-1.5 text-xs text-[#6b7280] dark:text-[#9aa3b2]">
              Server management is protected separately from Steam sign-in. Enter your Server PIN to unlock.
            </p>
            {auth.pinConfigured ? (
              <form onSubmit={handleUnlockPin} className="mt-5 space-y-3">
                <input
                  autoFocus
                  type="password"
                  inputMode="numeric"
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value)}
                  placeholder="Enter Server PIN..."
                  className="h-10 w-full rounded-lg border border-[#e2e5ea] bg-white px-4 text-center font-mono text-base tracking-[0.25em] text-[#0f1115] focus:border-[#3b82f6] focus:outline-none dark:border-[#252a34] dark:bg-[#0a0b0e] dark:text-[#f0f2f5]"
                />
                {pinError ? (
                  <div className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-400">
                    {pinError}
                  </div>
                ) : null}
                <button
                  type="submit"
                  disabled={pinBusy || !pinInput.trim()}
                  className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#0f1115] px-4 text-sm font-semibold leading-none text-white hover:bg-zinc-800 disabled:opacity-50 dark:bg-[#f0f2f5] dark:text-[#0a0b0e] dark:hover:bg-white"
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
              <p className="mt-4 rounded-xl border border-amber-500/35 bg-amber-500/10 p-4 text-xs text-amber-700 dark:text-amber-400">
                Set <code className="font-mono">SQUAD_DECK_ADMIN_PIN</code> in{" "}
                <code className="font-mono">.env</code> and restart to unlock Server Deck.
              </p>
            )}
          </div>
        ) : (
          <>
            {/* Accurate Host Resource Guard */}
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22 }}
              className="mt-6 min-w-0 space-y-4 overflow-hidden rounded-2xl border border-[#e2e5ea] bg-white p-5 dark:border-[#252a34] dark:bg-[#111318]"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 flex-wrap items-center gap-2.5 text-xs">
                  <span
                    className={cn(
                      "inline-flex h-6 max-w-full items-center gap-1.5 rounded-full border px-2.5 font-mono text-[11px] font-medium leading-none",
                      agentMode === "live_agent" && agentHealth.reachable
                        ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                        : "border-[#e2e5ea] bg-[#f3f4f6] text-[#4b5563] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2]"
                    )}
                  >
                    <span
                      className={cn(
                        "h-1.5 w-1.5 shrink-0 rounded-full",
                        agentMode === "live_agent" && agentHealth.reachable
                          ? "bg-emerald-500"
                          : "bg-[#6b7280]"
                      )}
                    />
                    <span className="truncate">
                      {agentMode === "live_agent" && agentHealth.reachable
                        ? `game-dock live${agentHealth.dockerVersion ? ` · Docker ${agentHealth.dockerVersion}` : ""}${agentHealth.cpuCores ? ` · ${agentHealth.cpuCores} vCPU` : ""}`
                        : "Local Preview Mode"}
                    </span>
                  </span>

                  {lastUpdatedAt ? (
                    <span className="font-mono text-[11px] text-[#6b7280]">
                      Updated {new Date(lastUpdatedAt).toLocaleTimeString()}
                    </span>
                  ) : null}
                </div>
              </div>

              {/* 4 Accurate Meters */}
              <div className="grid grid-cols-1 gap-3 border-t border-[#e2e5ea] pt-4 sm:grid-cols-2 lg:grid-cols-4 dark:border-[#252a34]">
                {/* 1. Real Host RAM (2-segment bar) */}
                <div className="min-w-0 overflow-hidden rounded-xl border border-[#e2e5ea] bg-[#f8f9fb] p-3.5 dark:border-[#252a34] dark:bg-[#171a21]">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-[#4b5563] dark:text-[#9aa3b2]">
                    <span className="truncate">Real Host RAM</span>
                    <span className="shrink-0 font-mono text-emerald-700 dark:text-emerald-400">
                      {formatGb(hostBudget.availableRamMb)} GB free
                    </span>
                  </div>
                  <div className="mt-1 truncate font-mono text-sm font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
                    {formatGb(hostBudget.hostUsedRamMb)} / {formatGb(hostBudget.hostRamMb)} GB
                  </div>
                  <div className="mt-2 flex h-2 w-full overflow-hidden rounded-full bg-[#e2e5ea] dark:bg-[#252a34]">
                    <div
                      className="h-full bg-gradient-to-r from-blue-500 to-cyan-400 transition-all"
                      style={{ width: `${serverActualPct}%` }}
                      title={`Active servers actual RAM: ${formatGb(serverActualMb, 2)} GB`}
                    />
                    <div
                      className="h-full bg-[#6b7280] transition-all dark:bg-[#9aa3b2]"
                      style={{ width: `${osOtherPct}%` }}
                      title={`OS & other apps: ${formatGb(osOtherMb, 2)} GB`}
                    />
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono text-[10px] text-[#6b7280]">
                    <span className="inline-flex items-center gap-1">
                      <span className="h-1.5 w-1.5 rounded-full bg-gradient-to-r from-blue-500 to-cyan-400" />
                      Servers {formatGb(serverActualMb)}G
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#6b7280] dark:bg-[#9aa3b2]" />
                      OS/Apps {formatGb(osOtherMb)}G
                    </span>
                  </div>
                </div>

                {/* 2. Reserved Container Limits */}
                <div
                  className={cn(
                    "min-w-0 overflow-hidden rounded-xl border p-3.5",
                    reservedOverUsable
                      ? "border-amber-500/40 bg-amber-500/[0.06]"
                      : "border-[#e2e5ea] bg-[#f8f9fb] dark:border-[#252a34] dark:bg-[#171a21]"
                  )}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-[#4b5563] dark:text-[#9aa3b2]">
                    <span className="truncate">Reserved Limits</span>
                    {reservedOverUsable ? (
                      <span className="inline-flex h-5 shrink-0 items-center justify-center gap-0.5 rounded-full bg-amber-500/15 px-1.5 font-mono text-[10px] font-semibold leading-none text-amber-700 dark:text-amber-400">
                        <AlertTriangle className="h-2.5 w-2.5" />
                        Over
                      </span>
                    ) : (
                      <span className="shrink-0 font-mono text-[#6b7280]">{reservedPct}%</span>
                    )}
                  </div>
                  <div className="mt-1 truncate font-mono text-sm font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
                    {formatGb(hostBudget.allocatedRamMb)} / {formatGb(hostBudget.usableRamMb)} GB
                  </div>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#e2e5ea] dark:bg-[#252a34]">
                    <div
                      className={cn(
                        "h-full rounded-full transition-all",
                        reservedOverUsable ? "bg-amber-500" : "bg-[#4b5563] dark:bg-[#9aa3b2]"
                      )}
                      style={{ width: `${reservedPct}%` }}
                    />
                  </div>
                  <div className="mt-1.5 truncate font-mono text-[10px] text-[#6b7280]">
                    Active limits {formatGb(hostBudget.runningReservedRamMb)}G · OS reserve{" "}
                    {formatGb(hostBudget.hostRamReserveMb)}G
                  </div>
                </div>

                {/* 3. Swap Meter */}
                <div
                  className={cn(
                    "min-w-0 overflow-hidden rounded-xl border p-3.5",
                    swapDanger
                      ? "border-rose-500/45 bg-rose-500/[0.06]"
                      : "border-[#e2e5ea] bg-[#f8f9fb] dark:border-[#252a34] dark:bg-[#171a21]"
                  )}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-[#4b5563] dark:text-[#9aa3b2]">
                    <span className="inline-flex min-w-0 items-center gap-1">
                      <Cpu className="h-3.5 w-3.5 shrink-0 text-[#6b7280]" />
                      <span className="truncate">Swap Memory</span>
                    </span>
                    {swapDanger ? (
                      <span className="inline-flex h-5 shrink-0 items-center justify-center gap-0.5 rounded-full bg-rose-500/15 px-1.5 font-mono text-[10px] font-semibold leading-none text-rose-700 dark:text-rose-400">
                        <AlertTriangle className="h-2.5 w-2.5" />
                        {swapPct}%
                      </span>
                    ) : (
                      <span className="shrink-0 font-mono text-[#6b7280]">
                        {swapTotalMb > 0 ? `${swapPct}%` : "—"}
                      </span>
                    )}
                  </div>
                  <div className="mt-1 truncate font-mono text-sm font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
                    {swapTotalMb > 0
                      ? `${formatGb(hostBudget.swapUsedMb, 2)} / ${formatGb(swapTotalMb)} GB`
                      : "N/A"}
                  </div>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#e2e5ea] dark:bg-[#252a34]">
                    <div
                      className={cn(
                        "h-full rounded-full transition-all",
                        swapDanger
                          ? "bg-rose-500"
                          : swapPct >= 50
                            ? "bg-amber-500"
                            : "bg-[#4b5563] dark:bg-[#9aa3b2]"
                      )}
                      style={{ width: `${swapPct}%` }}
                    />
                  </div>
                  <div className="mt-1.5 truncate font-mono text-[10px] text-[#6b7280]">
                    {swapDanger
                      ? "Swap > 80% — stop an idle server"
                      : "Red alert triggers above 80%"}
                  </div>
                </div>

                {/* 4. Disk Meter */}
                <div
                  className={cn(
                    "min-w-0 overflow-hidden rounded-xl border p-3.5",
                    diskCritical
                      ? "border-rose-500/45 bg-rose-500/[0.06]"
                      : diskLow
                        ? "border-amber-500/40 bg-amber-500/[0.06]"
                        : "border-[#e2e5ea] bg-[#f8f9fb] dark:border-[#252a34] dark:bg-[#171a21]"
                  )}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-[#4b5563] dark:text-[#9aa3b2]">
                    <span className="inline-flex min-w-0 items-center gap-1">
                      <HardDrive className="h-3.5 w-3.5 shrink-0 text-[#6b7280]" />
                      <span className="truncate">Free Disk</span>
                    </span>
                    {diskCritical || diskLow ? (
                      <span
                        className={cn(
                          "inline-flex h-5 shrink-0 items-center justify-center rounded-full px-1.5 font-mono text-[10px] font-semibold leading-none",
                          diskCritical
                            ? "bg-rose-500/15 text-rose-700 dark:text-rose-400"
                            : "bg-amber-500/15 text-amber-700 dark:text-amber-400"
                        )}
                      >
                        Low
                      </span>
                    ) : (
                      <span className="shrink-0 font-mono text-emerald-700 dark:text-emerald-400">
                        Healthy
                      </span>
                    )}
                  </div>
                  <div className="mt-1 truncate font-mono text-sm font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
                    {freeDiskGb !== null ? `${freeDiskGb.toFixed(1)} GB free` : "—"}
                  </div>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#e2e5ea] dark:bg-[#252a34]">
                    <div
                      className={cn(
                        "h-full rounded-full transition-all",
                        diskCritical
                          ? "bg-rose-500"
                          : diskLow
                            ? "bg-amber-500"
                            : "bg-[#4b5563] dark:bg-[#9aa3b2]"
                      )}
                      style={{
                        width:
                          freeDiskGb !== null
                            ? `${Math.min(100, Math.max(8, (freeDiskGb / 48) * 100))}%`
                            : "0%",
                      }}
                    />
                  </div>
                  <div className="mt-1.5 truncate font-mono text-[10px] text-[#6b7280]">
                    For world saves, images &amp; backups
                  </div>
                </div>
              </div>
            </motion.div>

            {/* 2-Zone Server Dashboard */}
            {loading ? (
              <div className="mt-6 grid gap-4 lg:grid-cols-2">
                <div className="shimmer h-56 rounded-2xl border border-[#e2e5ea] bg-[#f3f4f6] dark:border-[#252a34] dark:bg-[#171a21]" />
                <div className="shimmer h-56 rounded-2xl border border-[#e2e5ea] bg-[#f3f4f6] dark:border-[#252a34] dark:bg-[#171a21]" />
              </div>
            ) : servers.length === 0 ? (
              <div className="mt-6 rounded-2xl border border-[#e2e5ea] bg-white p-10 text-center dark:border-[#252a34] dark:bg-[#111318]">
                <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-[#e2e5ea] bg-[#f3f4f6] text-[#6b7280] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2]">
                  <Server className="h-5 w-5" />
                </div>
                <h3 className="mt-3 font-display text-base font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
                  No servers provisioned yet
                </h3>
                <p className="mt-1 text-xs text-[#6b7280]">
                  Click Create Server above or launch Core Keeper below.
                </p>
              </div>
            ) : (
              <div className="mt-7 space-y-8">
                {/* Zone 1: Active / Online / Booting Servers */}
                <section>
                  <div className="mb-3 flex items-center gap-2.5">
                    <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500" />
                    <h2 className="truncate font-display text-base font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
                      Active Servers
                    </h2>
                    <span className="inline-flex h-5 shrink-0 items-center rounded-full border border-[#e2e5ea] bg-[#f3f4f6] px-2 font-mono text-[11px] font-medium leading-none text-[#4b5563] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2]">
                      {activeServers.length}
                    </span>
                  </div>
                  {activeServers.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-[#cfd5de] bg-white/50 px-5 py-6 text-center text-xs text-[#6b7280] dark:border-[#252a34] dark:bg-[#111318]/50">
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
                    <Moon className="h-3.5 w-3.5 shrink-0 text-[#6b7280]" />
                    <h2 className="truncate font-display text-base font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
                      Sleeping / Stopped
                    </h2>
                    <span className="inline-flex h-5 shrink-0 items-center rounded-full border border-[#e2e5ea] bg-[#f3f4f6] px-2 font-mono text-[11px] font-medium leading-none text-[#4b5563] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2]">
                      {inactiveServers.length}
                    </span>
                  </div>
                  {inactiveServers.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-[#cfd5de] bg-white/50 px-5 py-5 text-center text-xs text-[#6b7280] dark:border-[#252a34] dark:bg-[#111318]/50">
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
              <div className="mt-10 min-w-0 overflow-hidden rounded-2xl border border-[#e2e5ea] bg-white p-5 dark:border-[#252a34] dark:bg-[#111318]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-sm font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
                    Recent Activity &amp; Audit Log
                  </h2>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={activityFilter}
                      onChange={(e) => setActivityFilter(e.target.value)}
                      placeholder="Filter server/action..."
                      className="h-9 w-48 rounded-lg border border-[#e2e5ea] bg-white px-3 font-mono text-xs leading-none text-[#0f1115] placeholder:text-[#6b7280] focus:border-[#3b82f6] focus:outline-none dark:border-[#252a34] dark:bg-[#0a0b0e] dark:text-[#f0f2f5]"
                    />
                    <a
                      href={`/api/servers/activity?format=csv${activityFilter.trim() ? `&q=${encodeURIComponent(activityFilter.trim())}` : ""}`}
                      className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[#e2e5ea] bg-white px-3 text-xs font-medium leading-none text-[#4b5563] transition hover:bg-[#f3f4f6] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2] dark:hover:text-[#f0f2f5]"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>CSV</span>
                    </a>
                  </div>
                </div>
                <div className="mt-3 space-y-1.5">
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
                        className="flex min-w-0 flex-wrap items-center justify-between gap-2 overflow-hidden rounded-lg border border-[#e2e5ea] bg-[#f8f9fb] px-3 py-2 text-xs dark:border-[#252a34] dark:bg-[#171a21]"
                      >
                        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                          <span className="inline-flex h-5 shrink-0 items-center justify-center rounded border border-[#e2e5ea] bg-white px-1.5 font-mono text-[10px] font-medium leading-none uppercase text-[#4b5563] dark:border-[#323946] dark:bg-[#111318] dark:text-[#9aa3b2]">
                            {act.action}
                          </span>
                          <span className="truncate font-mono font-medium text-[#0f1115] dark:text-[#f0f2f5]">
                            {act.serverId}
                          </span>
                          <span className="min-w-0 truncate text-[#6b7280] dark:text-[#9aa3b2]">
                            {act.detail}
                          </span>
                        </div>
                        <span className="shrink-0 font-mono text-[10px] text-[#6b7280]">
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
          defaultPublicAddr={defaultPublicAddr}
          submitting={submitting}
          error={formError}
          onOpenPlayit={() => setShowPlayit(true)}
          onClose={() => setShowForm(false)}
          onSubmit={handleFormSubmit}
        />
      ) : null}

      {showPlayit ? (
        <PlayitSetupModal
          servers={servers}
          onClose={() => setShowPlayit(false)}
          onStatusChange={setPlayitStatus}
          onServerAddressSaved={() => loadAll(true)}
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
