"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Database,
  ExternalLink,
  Info,
  KeyRound,
  Link2,
  Pencil,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { MeshGradientBackdrop } from "@/components/visuals/MeshGradientBackdrop";
import { AnimatedSvgWave } from "@/components/visuals/AnimatedSvgWave";
import { APP_CONFIG } from "@/lib/config";

type SyncTab = "squad" | "family";

const CONSOLE_SNIPPET =
  "copy(JSON.parse(document.getElementById('application_config').dataset.loyalty_webapi_token))";

const SQUAD_IDS_STORAGE_KEY = "squad-deck-squad-ids";

interface SyncedAccount {
  steamId: string;
  displayName: string;
  isPrimary: number | boolean;
  gameCount?: number;
  familyGroupId: string | null;
  lastSyncedAt: number | null;
}

export default function SettingsPage() {
  const router = useRouter();

  const [activeTab, setActiveTab] = useState<SyncTab>("squad");
  const [copiedSnippet, setCopiedSnippet] = useState(false);

  // Squad Mode (non-secret Steam IDs remembered in localStorage)
  const [squadIdsText, setSquadIdsText] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [squadBusy, setSquadBusy] = useState(false);

  // Family Mode (strictly memory-only)
  const [webapiToken, setWebapiToken] = useState("");
  const [familyBusy, setFamilyBusy] = useState(false);

  // Synced Steam Accounts (from SQLite)
  const [syncedAccounts, setSyncedAccounts] = useState<SyncedAccount[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [fetchingNames, setFetchingNames] = useState(false);

  // Hidden Demo Mode
  const [demoBusy, setDemoBusy] = useState(false);

  const [message, setMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const loadSyncedAccounts = async () => {
    try {
      const r = await fetch("/api/steam/accounts");
      if (!r.ok) return;
      const d = await r.json();
      if (Array.isArray(d.accounts)) setSyncedAccounts(d.accounts);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    void loadSyncedAccounts();
  }, []);

  useEffect(() => {
    try {
      const savedIds = localStorage.getItem(SQUAD_IDS_STORAGE_KEY);
      if (savedIds) setSquadIdsText(savedIds);
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    try {
      if (squadIdsText.trim()) {
        localStorage.setItem(SQUAD_IDS_STORAGE_KEY, squadIdsText);
      } else {
        localStorage.removeItem(SQUAD_IDS_STORAGE_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }, [squadIdsText]);

  const handleRenameAccount = async (steamId: string) => {
    const trimmed = editingName.trim();
    if (!trimmed) return;
    try {
      const r = await fetch("/api/steam/accounts", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ steamId, displayName: trimmed }),
      });
      if (!r.ok) throw new Error("Rename failed");
      setEditingId(null);
      await loadSyncedAccounts();
    } catch {
      setMessage({ type: "error", text: "Failed to rename account." });
    }
  };

  const handleFetchNames = async () => {
    setFetchingNames(true);
    setMessage(null);
    try {
      const r = await fetch("/api/steam/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ apiKey: apiKey || undefined }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "Failed");
      await loadSyncedAccounts();
      setMessage({
        type: "success",
        text: `Updated ${d.updated} Steam display names.`,
      });
    } catch (err) {
      setMessage({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Enter a Steam Web API Key first.",
      });
    } finally {
      setFetchingNames(false);
    }
  };

  const handleCopyId = async (id: string) => {
    try {
      await navigator.clipboard.writeText(id);
      setCopiedId(id);
      setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1500);
    } catch {
      // ignore
    }
  };

  const handleCopySnippet = async () => {
    try {
      await navigator.clipboard.writeText(CONSOLE_SNIPPET);
      setCopiedSnippet(true);
      setTimeout(() => setCopiedSnippet(false), 1800);
    } catch {
      setMessage({
        type: "error",
        text: "Could not copy automatically. Please copy the command manually.",
      });
    }
  };

  const handleSquadSync = async (e: React.FormEvent) => {
    e.preventDefault();
    setSquadBusy(true);
    setMessage(null);
    try {
      const steamIds = squadIdsText
        .split(/[\n,]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await fetch("/api/steam/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "squad", steamIds, apiKey: apiKey || undefined }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Squad sync failed");
      await loadSyncedAccounts();
      setMessage({
        type: "success",
        text: `Merged ${data.syncedCount} games across ${data.memberCount} squad accounts (saved in SQLite).`,
      });
    } catch (err) {
      setMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Squad sync failed",
      });
    } finally {
      setSquadBusy(false);
    }
  };

  const handleFamilySync = async (e: React.FormEvent) => {
    e.preventDefault();
    setFamilyBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/steam/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "family", webapiToken }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Family sync failed");
      setWebapiToken("");
      await loadSyncedAccounts();
      setMessage({
        type: "success",
        text: `Synced ${data.syncedCount} Steam Family games (${data.memberCount} members) into SQLite.`,
      });
    } catch (err) {
      setMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Family sync failed",
      });
    } finally {
      setFamilyBusy(false);
    }
  };

  const handleDemoSeed = async () => {
    setDemoBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/steam/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "demo" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Demo seed failed");
      await loadSyncedAccounts();
      setMessage({
        type: "success",
        text: `Loaded ${data.gamesSeeded} demo Steam Family games.`,
      });
      setTimeout(() => router.push("/"), 900);
    } catch (err) {
      setMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Demo seed failed",
      });
    } finally {
      setDemoBusy(false);
    }
  };

  return (
    <div className="min-h-screen pb-24">
      <section className="relative overflow-hidden border-b border-slate-200/60 pt-10 pb-20 dark:border-slate-800/60">
        <MeshGradientBackdrop intensity="subtle" />
        <div className="relative z-10 mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <div className="inline-flex h-7 items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 font-mono text-xs font-semibold leading-none text-emerald-700 dark:text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">
              v{APP_CONFIG.APP_VERSION} · Local SQLite · Memory-Only Tokens
            </span>
          </div>
          <h1 className="mt-3 font-display text-3xl font-bold text-slate-900 dark:text-white sm:text-4xl">
            Settings &amp; Library Sync
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-600 dark:text-slate-300">
            Manage Steam Web API syncing for your group library. Synced games are stored permanently in SQLite and persist across refreshes.
          </p>
        </div>
        <AnimatedSvgWave className="absolute right-0 bottom-0 left-0 z-20" />
      </section>

      <section className="mx-auto mt-6 max-w-4xl space-y-6 px-4 sm:px-6 lg:px-8">
        {message ? (
          <div
            className={`flex min-w-0 items-center gap-2 overflow-hidden rounded-2xl border px-4 py-3 text-sm font-medium ${
              message.type === "success"
                ? "border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                : "border-rose-500/40 bg-rose-500/12 text-rose-700 dark:text-rose-300"
            }`}
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span className="min-w-0 flex-1 break-words">{message.text}</span>
            <button
              type="button"
              onClick={() => setMessage(null)}
              aria-label="Dismiss"
              className="shrink-0 opacity-70 hover:opacity-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ) : null}

        {/* Link with Steam (OpenID 2.0) & Family Management Shortcut */}
        <div className="bento-card flex min-w-0 flex-wrap items-center justify-between gap-4 overflow-hidden rounded-3xl border-indigo-500/35 bg-gradient-to-br from-indigo-500/[0.08] via-transparent to-emerald-500/[0.06] p-5">
          <div className="flex min-w-0 flex-1 items-start gap-3">
            <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-300">
              <Link2 className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Link with Steam (OpenID 2.0) &amp; Family Management
              </h2>
              <p className="mt-0.5 max-w-xl text-xs text-slate-600 dark:text-slate-300">
                Verify your Steam account, sync your personal library, create a Family, and add registered friends directly from your Profile page.
              </p>
            </div>
          </div>
          <Link
            href="/profile"
            className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 text-xs font-semibold leading-none text-white transition hover:bg-indigo-500"
          >
            <span>Open Profile</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {/* Persistence Notice */}
        <div className="flex min-w-0 items-start gap-2.5 overflow-hidden rounded-2xl border border-slate-200/80 bg-white/70 px-4 py-3 text-xs leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-300">
          <Database className="mt-0.5 h-4 w-4 shrink-0 text-indigo-500" />
          <div className="min-w-0">
            <strong className="text-slate-900 dark:text-white">What persists?</strong> Synced games stay permanently in SQLite across refreshes. Squad Mode profile URLs and SteamID64s are saved locally in your browser. Your <strong>API Key</strong> and <strong>webapi_token</strong> are never stored in browser storage for security — set <code className="font-mono">STEAM_WEB_API_KEY</code> in <code className="font-mono">.env</code> to avoid re-entering your key.
          </div>
        </div>

        {/* Synced SteamID64 Accounts */}
        {syncedAccounts.length > 0 ? (
          <div className="bento-card min-w-0 overflow-hidden rounded-3xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2 font-display text-sm font-bold text-slate-900 dark:text-white">
                <Users className="h-4 w-4 shrink-0 text-emerald-500" />
                <span className="truncate">
                  Synced SteamID64 Accounts ({syncedAccounts.length})
                </span>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={fetchingNames}
                  onClick={handleFetchNames}
                  className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 text-xs font-semibold leading-none text-emerald-700 transition hover:bg-emerald-500/20 disabled:opacity-50 dark:text-emerald-300"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${fetchingNames ? "animate-spin" : ""}`} />
                  <span>Fetch Steam Names</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const realIds = syncedAccounts
                      .map((a) => a.steamId)
                      .filter((id) => !id.startsWith("7656119800000000"));
                    const target =
                      realIds.length > 0 ? realIds : syncedAccounts.map((a) => a.steamId);
                    setSquadIdsText(target.join(",\n"));
                    setActiveTab("squad");
                  }}
                  className="inline-flex h-10 items-center justify-center rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-3 text-xs font-semibold leading-none text-indigo-700 transition hover:bg-indigo-500/20 dark:text-indigo-300"
                >
                  Fill into Squad Mode
                </button>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {syncedAccounts.map((acc) => (
                <div
                  key={acc.steamId}
                  className={`inline-flex max-w-full items-center gap-1.5 overflow-hidden rounded-xl border px-3 py-1.5 text-left ${
                    acc.isPrimary
                      ? "border-amber-500/40 bg-amber-500/10 dark:border-amber-500/35"
                      : "border-slate-200/90 bg-white/80 dark:border-slate-700 dark:bg-slate-900/70"
                  }`}
                >
                  {editingId === acc.steamId ? (
                    <form
                      className="inline-flex items-center gap-1"
                      onSubmit={(e) => {
                        e.preventDefault();
                        void handleRenameAccount(acc.steamId);
                      }}
                    >
                      <input
                        type="text"
                        autoFocus
                        value={editingName}
                        onChange={(e) => setEditingName(e.target.value)}
                        className="h-7 w-28 rounded-md border border-indigo-400 bg-white px-2 text-xs text-slate-900 focus:outline-none dark:bg-slate-950 dark:text-white"
                      />
                      <button
                        type="submit"
                        className="text-emerald-500 hover:text-emerald-400"
                        title="Save"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="text-slate-400 hover:text-slate-600"
                        title="Cancel"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </form>
                  ) : (
                    <>
                      <span className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
                        {acc.displayName}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(acc.steamId);
                          setEditingName(acc.displayName);
                        }}
                        title="Rename"
                        className="shrink-0 text-slate-400 hover:text-indigo-500"
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => handleCopyId(acc.steamId)}
                    title="Click to copy SteamID64"
                    className="inline-flex shrink-0 items-center gap-1 font-mono text-[11px] text-slate-500 hover:text-indigo-500 dark:text-slate-400"
                  >
                    <span>{acc.steamId}</span>
                    {copiedId === acc.steamId ? (
                      <Check className="h-3 w-3 text-emerald-500" />
                    ) : (
                      <Copy className="h-3 w-3 text-slate-400" />
                    )}
                  </button>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {/* Mode Switcher */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => setActiveTab("squad")}
            className={`flex min-w-0 items-start gap-3 overflow-hidden rounded-2xl border p-4 text-left transition ${
              activeTab === "squad"
                ? "border-indigo-500 bg-indigo-500/10 ring-1 ring-indigo-500/40"
                : "border-slate-200 bg-white/60 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/40 dark:hover:border-slate-700"
            }`}
          >
            <div className="mt-0.5 shrink-0 rounded-xl bg-indigo-500/15 p-2 text-indigo-600 dark:text-indigo-400">
              <Users className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  Squad Mode (API Key)
                </span>
                <span className="rounded-full bg-indigo-600 px-2 py-0.5 text-[10px] font-bold text-white">
                  Recommended
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                Easiest option. One permanent API key merges public Steam libraries for you and your squad.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("family")}
            className={`flex min-w-0 items-start gap-3 overflow-hidden rounded-2xl border p-4 text-left transition ${
              activeTab === "family"
                ? "border-emerald-500 bg-emerald-500/10 ring-1 ring-emerald-500/40"
                : "border-slate-200 bg-white/60 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/40 dark:hover:border-slate-700"
            }`}
          >
            <div className="mt-0.5 shrink-0 rounded-xl bg-emerald-500/15 p-2 text-emerald-600 dark:text-emerald-400">
              <KeyRound className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  Steam Family (token)
                </span>
                <span className="rounded-full border border-slate-300 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:border-slate-700 dark:text-slate-300">
                  Advanced
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                Pulls all shared Steam Family games even if private. Requires a short-lived browser token.
              </p>
            </div>
          </button>
        </div>

        {/* Active Sync Panel */}
        {activeTab === "squad" ? (
          <form
            onSubmit={handleSquadSync}
            className="bento-card min-w-0 overflow-hidden rounded-3xl p-6 sm:p-7"
          >
            <div className="flex items-center gap-2 font-display text-xl font-bold text-slate-900 dark:text-white">
              <Users className="h-5 w-5 shrink-0 text-indigo-500" />
              <span className="truncate">
                Squad Mode — Connect via SteamID64 / Profile URL
              </span>
            </div>

            <div className="mt-4 overflow-hidden rounded-2xl border border-indigo-500/20 bg-indigo-500/5 p-4 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
              <div className="mb-2 flex items-center gap-1.5 font-semibold text-indigo-700 dark:text-indigo-300">
                <Info className="h-3.5 w-3.5 shrink-0" />
                <span>Step-by-step instructions</span>
              </div>
              <ol className="list-decimal space-y-1.5 pl-5">
                <li>
                  Register once for a <strong>Steam Web API Key</strong> at{" "}
                  <a
                    href="https://steamcommunity.com/dev/apikey"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-0.5 font-semibold text-indigo-600 underline dark:text-indigo-400"
                  >
                    steamcommunity.com/dev/apikey
                    <ExternalLink className="h-3 w-3" />
                  </a>{" "}
                  → enter any domain (e.g. <code className="font-mono">ggame.3513100.xyz</code>) →
                  agree &amp; click <strong>Register</strong> (approve Steam Guard if prompted).
                </li>
                <li>
                  Ask everyone to set Steam → <strong>Privacy Settings</strong> →{" "}
                  <strong>Game details = Public</strong>.
                </li>
                <li>
                  Copy each player&apos;s <strong>Steam Profile URL</strong> (supports both{" "}
                  <code className="font-mono">/profiles/7656...</code> and{" "}
                  <code className="font-mono">/id/vanity</code>).
                </li>
                <li>
                  Paste them below separated by <strong>commas</strong> or <strong>newlines</strong>,
                  then click <strong>Merge Squad Libraries</strong>.
                </li>
              </ol>
            </div>

            <div className="mt-5 space-y-4">
              <div className="min-w-0">
                <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  SteamID64 or Profile URLs (comma or newline separated)
                </label>
                <textarea
                  rows={4}
                  value={squadIdsText}
                  onChange={(e) => setSquadIdsText(e.target.value)}
                  placeholder={"https://steamcommunity.com/id/username,\n76561198000000002"}
                  className="w-full rounded-2xl border border-slate-200 bg-white/90 p-3 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900/80 dark:text-white"
                />
              </div>

              <div className="min-w-0">
                <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Steam Web API Key{" "}
                  <span className="font-normal text-slate-500">
                    (optional if <code className="font-mono">STEAM_WEB_API_KEY</code> is set in{" "}
                    <code className="font-mono">.env</code>)
                  </span>
                </label>
                <input
                  type="password"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder="32-character Steam Web API Key"
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white/90 px-3.5 font-mono text-xs leading-none text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900/80 dark:text-white"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={squadBusy || !squadIdsText.trim()}
              className="mt-5 inline-flex h-10 w-full items-center justify-center rounded-xl bg-indigo-600 px-6 text-sm font-semibold leading-none text-white transition hover:bg-indigo-500 disabled:opacity-50 sm:w-auto"
            >
              {squadBusy ? "Merging Squad Libraries..." : "Merge Squad Libraries"}
            </button>
          </form>
        ) : (
          <form
            onSubmit={handleFamilySync}
            className="bento-card min-w-0 overflow-hidden rounded-3xl p-6 sm:p-7"
          >
            <div className="flex items-center gap-2 font-display text-xl font-bold text-slate-900 dark:text-white">
              <KeyRound className="h-5 w-5 shrink-0 text-emerald-500" />
              <span className="truncate">Steam Family Mode — Connect via webapi_token</span>
            </div>

            <div className="mt-4 overflow-hidden rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-4 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
              <div className="mb-2 flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-300">
                <Info className="h-3.5 w-3.5 shrink-0" />
                <span>How to extract webapi_token from your browser</span>
              </div>
              <p className="mb-2 text-slate-600 dark:text-slate-400">
                Opening <code className="font-mono">ajaxgetasyncconfig</code> directly now returns
                an HTML page. While logged in to{" "}
                <a
                  href="https://store.steampowered.com"
                  target="_blank"
                  rel="noreferrer"
                  className="font-semibold text-emerald-600 underline dark:text-emerald-400"
                >
                  store.steampowered.com
                </a>
                , use either method below:
              </p>
              <ol className="list-decimal space-y-2 pl-5">
                <li>
                  <strong>Cookie method (easy):</strong> Open DevTools (
                  <code className="font-mono">Option + Cmd + I</code> or{" "}
                  <code className="font-mono">F12</code>) → <strong>Application</strong> →{" "}
                  <strong>Cookies</strong> →{" "}
                  <code className="font-mono">https://store.steampowered.com</code> → find{" "}
                  <code className="font-mono">steamLoginSecure</code> and copy only the text{" "}
                  <strong>after <code className="font-mono">%7C%7C</code></strong>.
                </li>
                <li>
                  <strong>Console method (fast):</strong> Run this snippet in DevTools{" "}
                  <strong>Console</strong> to copy the JWT to your clipboard:
                  <div className="mt-1.5 flex min-w-0 items-center gap-2 overflow-hidden rounded-xl border border-slate-200 bg-slate-950 px-3 py-2 text-[11px] text-emerald-300 dark:border-slate-700">
                    <code className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap font-mono">
                      {CONSOLE_SNIPPET}
                    </code>
                    <button
                      type="button"
                      onClick={handleCopySnippet}
                      className="inline-flex h-7 shrink-0 items-center gap-1 rounded-lg bg-slate-800 px-2.5 text-[10px] font-semibold leading-none text-white hover:bg-slate-700"
                    >
                      {copiedSnippet ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                      {copiedSnippet ? "Copied" : "Copy"}
                    </button>
                  </div>
                </li>
                <li>
                  Paste the JWT below and click Sync Steam Family Library. The token stays strictly in memory and is never persisted or logged.
                </li>
              </ol>
            </div>

            <div className="mt-5 min-w-0">
              <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                webapi_token (JWT)
              </label>
              <textarea
                rows={4}
                value={webapiToken}
                onChange={(e) => setWebapiToken(e.target.value)}
                placeholder="eyAidHlwIjogIkpXVCIs ..."
                className="w-full rounded-2xl border border-slate-200 bg-white/90 p-3 font-mono text-xs text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900/80 dark:text-white"
              />
            </div>

            <button
              type="submit"
              disabled={familyBusy || webapiToken.trim().length < 20}
              className="mt-5 inline-flex h-10 w-full items-center justify-center rounded-xl bg-emerald-500 px-6 text-sm font-bold leading-none text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50 sm:w-auto"
            >
              {familyBusy ? "Syncing Steam Family..." : "Sync Steam Family Library"}
            </button>
          </form>
        )}

        {/* Discreet hidden Mock/Demo section */}
        <details className="overflow-hidden rounded-2xl border border-dashed border-slate-300/60 px-4 py-2.5 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-500">
          <summary className="cursor-pointer select-none font-medium hover:text-slate-700 dark:hover:text-slate-300">
            Advanced · Demo / Mock Data
          </summary>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 pb-1">
            <span>
              Load 13 sample Steam Family games to test the UI (does not affect live game servers).
            </span>
            <button
              type="button"
              disabled={demoBusy}
              onClick={handleDemoSeed}
              className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-slate-300 px-3.5 text-xs font-semibold leading-none text-slate-700 transition hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {demoBusy ? "Loading..." : "Load Demo Library"}
            </button>
          </div>
        </details>
      </section>
    </div>
  );
}
