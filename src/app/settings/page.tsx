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
import { useAuth } from "@/components/AuthProvider";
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
  const { user, loading: authLoading } = useAuth();
  const isHost = user?.familyRole === "head";

  const [activeTab, setActiveTab] = useState<SyncTab>("squad");
  const [copiedSnippet, setCopiedSnippet] = useState(false);

  const [squadIdsText, setSquadIdsText] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [squadBusy, setSquadBusy] = useState(false);

  const [webapiToken, setWebapiToken] = useState("");
  const [familyBusy, setFamilyBusy] = useState(false);

  const [syncedAccounts, setSyncedAccounts] = useState<SyncedAccount[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [fetchingNames, setFetchingNames] = useState(false);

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
        text: err instanceof Error ? err.message : "Enter a Steam Web API Key first.",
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
    <div className="relative min-h-[calc(100dvh-4rem)] pb-24">
      <MeshGradientBackdrop intensity="subtle" />

      <div className="relative z-10 mx-auto max-w-4xl px-4 pt-10 sm:px-6 lg:px-8">
        <div className="inline-flex h-6 items-center gap-2 rounded-full border border-[#e2e5ea] bg-white px-2.5 font-mono text-[11px] font-medium leading-none text-[#4b5563] dark:border-[#252a34] dark:bg-[#111318] dark:text-[#9aa3b2]">
          <ShieldCheck className="h-3 w-3 shrink-0" />
          <span className="truncate">v{APP_CONFIG.APP_VERSION} · Local SQLite · Memory-Only Tokens</span>
        </div>
        <h1 className="mt-3 font-display text-3xl font-semibold tracking-tight text-[#0f1115] dark:text-[#f0f2f5]">
          Settings &amp; Library Sync
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm text-[#6b7280] dark:text-[#9aa3b2]">
          Manage Steam Web API syncing for your group library. Synced games are stored permanently in SQLite and persist across refreshes.
        </p>

        <div className="mt-8 space-y-6">
          {!authLoading && !isHost ? (
            <div className="flex min-w-0 items-start gap-2.5 overflow-hidden rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs leading-relaxed text-amber-800 dark:text-amber-300">
              <Info className="mt-0.5 h-4 w-4 shrink-0" />
              <div className="min-w-0">
                <strong className="font-semibold">Host Access Recommended.</strong> This page is
                for the Family Host to manage the Steam Web API Key and group library sync.{" "}
                <Link href="/profile" className="font-semibold underline">
                  Go to Profile
                </Link>{" "}
                to view your account status.
              </div>
            </div>
          ) : null}

          {message ? (
            <div
              className={`flex min-w-0 items-center gap-2 overflow-hidden rounded-xl border px-4 py-3 text-sm font-medium ${
                message.type === "success"
                  ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                  : "border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-400"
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
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-4 overflow-hidden rounded-2xl border border-[#e2e5ea] bg-white p-5 dark:border-[#252a34] dark:bg-[#111318]">
            <div className="flex min-w-0 flex-1 items-start gap-3">
              <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#e2e5ea] bg-[#f3f4f6] text-[#0f1115] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#f0f2f5]">
                <Link2 className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <h2 className="font-display text-base font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
                  Link with Steam (OpenID 2.0) &amp; Family Management
                </h2>
                <p className="mt-0.5 max-w-xl text-xs text-[#6b7280] dark:text-[#9aa3b2]">
                  Verify your Steam account, sync your personal library, create a Family, and add registered friends directly from your Profile page.
                </p>
              </div>
            </div>
            <Link
              href="/profile"
              className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#3b82f6] px-4 text-xs font-semibold leading-none text-white shadow-sm shadow-blue-500/20 transition hover:bg-[#2563eb]"
            >
              <span>Open Profile</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {/* Persistence Notice */}
          <div className="flex min-w-0 items-start gap-2.5 overflow-hidden rounded-xl border border-[#e2e5ea] bg-[#f3f4f6] px-4 py-3 text-xs leading-relaxed text-[#4b5563] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2]">
            <Database className="mt-0.5 h-4 w-4 shrink-0 text-[#6b7280]" />
            <div className="min-w-0">
              <strong className="text-[#0f1115] dark:text-[#f0f2f5]">What persists?</strong> Synced games stay permanently in SQLite across refreshes. Squad Mode profile URLs and SteamID64s are saved locally in your browser. Your <strong>API Key</strong> and <strong>webapi_token</strong> are never stored in browser storage for security — set <code className="font-mono">STEAM_WEB_API_KEY</code> in <code className="font-mono">.env</code> to avoid re-entering your key.
            </div>
          </div>

          {/* Synced SteamID64 Accounts */}
          {syncedAccounts.length > 0 ? (
            <div className="min-w-0 overflow-hidden rounded-2xl border border-[#e2e5ea] bg-white p-5 dark:border-[#252a34] dark:bg-[#111318]">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2 font-display text-sm font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
                  <Users className="h-4 w-4 shrink-0 text-[#6b7280]" />
                  <span className="truncate">
                    Synced SteamID64 Accounts ({syncedAccounts.length})
                  </span>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={fetchingNames}
                    onClick={handleFetchNames}
                    className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-[#e2e5ea] bg-white px-3 text-xs font-medium leading-none text-[#0f1115] transition hover:bg-[#f3f4f6] disabled:opacity-50 dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#f0f2f5]"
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
                    className="inline-flex h-9 items-center justify-center rounded-lg border border-[#e2e5ea] bg-white px-3 text-xs font-medium leading-none text-[#0f1115] transition hover:bg-[#f3f4f6] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#f0f2f5]"
                  >
                    Fill into Squad Mode
                  </button>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {syncedAccounts.map((acc) => (
                  <div
                    key={acc.steamId}
                    className="inline-flex max-w-full items-center gap-1.5 overflow-hidden rounded-lg border border-[#e2e5ea] bg-[#f8f9fb] px-3 py-1.5 text-left dark:border-[#252a34] dark:bg-[#171a21]"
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
                          className="h-7 w-28 rounded-md border border-[#3b82f6] bg-white px-2 text-xs text-[#0f1115] focus:outline-none dark:bg-[#0a0b0e] dark:text-[#f0f2f5]"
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
                          className="text-[#6b7280]"
                          title="Cancel"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </form>
                    ) : (
                      <>
                        <span className="truncate text-xs font-medium text-[#0f1115] dark:text-[#f0f2f5]">
                          {acc.displayName}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(acc.steamId);
                            setEditingName(acc.displayName);
                          }}
                          title="Rename"
                          className="shrink-0 text-[#6b7280] hover:text-[#0f1115] dark:hover:text-[#f0f2f5]"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => handleCopyId(acc.steamId)}
                      title="Click to copy SteamID64"
                      className="inline-flex shrink-0 items-center gap-1 font-mono text-[11px] text-[#6b7280] hover:text-[#0f1115] dark:hover:text-[#f0f2f5]"
                    >
                      <span>{acc.steamId}</span>
                      {copiedId === acc.steamId ? (
                        <Check className="h-3 w-3 text-emerald-500" />
                      ) : (
                        <Copy className="h-3 w-3" />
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
                  ? "border-[#0f1115] bg-white dark:border-[#f0f2f5] dark:bg-[#111318]"
                  : "border-[#e2e5ea] bg-[#f8f9fb] hover:border-[#cfd5de] dark:border-[#252a34] dark:bg-[#111318]/60 dark:hover:border-[#323946]"
              }`}
            >
              <div className="mt-0.5 shrink-0 rounded-lg border border-[#e2e5ea] bg-[#f3f4f6] p-2 text-[#0f1115] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#f0f2f5]">
                <Users className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-display text-sm font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
                    Squad Mode (API Key)
                  </span>
                  <span className="inline-flex h-5 items-center justify-center rounded-full bg-[#0f1115] px-2 text-[10px] font-medium leading-none text-white dark:bg-[#f0f2f5] dark:text-[#0a0b0e]">
                    Recommended
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#6b7280] dark:text-[#9aa3b2]">
                  Easiest option. One permanent API key merges public Steam libraries for you and your squad.
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("family")}
              className={`flex min-w-0 items-start gap-3 overflow-hidden rounded-2xl border p-4 text-left transition ${
                activeTab === "family"
                  ? "border-[#0f1115] bg-white dark:border-[#f0f2f5] dark:bg-[#111318]"
                  : "border-[#e2e5ea] bg-[#f8f9fb] hover:border-[#cfd5de] dark:border-[#252a34] dark:bg-[#111318]/60 dark:hover:border-[#323946]"
              }`}
            >
              <div className="mt-0.5 shrink-0 rounded-lg border border-[#e2e5ea] bg-[#f3f4f6] p-2 text-[#0f1115] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#f0f2f5]">
                <KeyRound className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-display text-sm font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
                    Steam Family (token)
                  </span>
                  <span className="inline-flex h-5 items-center justify-center rounded-full border border-[#e2e5ea] px-2 text-[10px] font-medium leading-none text-[#6b7280] dark:border-[#252a34] dark:text-[#9aa3b2]">
                    Advanced
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#6b7280] dark:text-[#9aa3b2]">
                  Pulls all shared Steam Family games even if private. Requires a short-lived browser token.
                </p>
              </div>
            </button>
          </div>

          {/* Active Sync Panel */}
          {activeTab === "squad" ? (
            <form
              onSubmit={handleSquadSync}
              className="min-w-0 overflow-hidden rounded-2xl border border-[#e2e5ea] bg-white p-6 sm:p-7 dark:border-[#252a34] dark:bg-[#111318]"
            >
              <div className="flex items-center gap-2 font-display text-lg font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
                <Users className="h-4 w-4 shrink-0 text-[#6b7280]" />
                <span className="truncate">Squad Mode — Connect via SteamID64 / Profile URL</span>
              </div>

              <div className="mt-4 overflow-hidden rounded-xl border border-[#e2e5ea] bg-[#f8f9fb] p-4 text-xs leading-relaxed text-[#4b5563] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2]">
                <div className="mb-2 flex items-center gap-1.5 font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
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
                      className="inline-flex items-center gap-0.5 font-semibold text-[#0f1115] underline dark:text-[#f0f2f5]"
                    >
                      steamcommunity.com/dev/apikey
                      <ExternalLink className="h-3 w-3" />
                    </a>{" "}
                    → enter any domain (e.g. <code className="font-mono">ggame.3513100.xyz</code>) →
                    agree &amp; click <strong>Register</strong>.
                  </li>
                  <li>
                    Ask everyone to set Steam → <strong>Privacy Settings</strong> →{" "}
                    <strong>Game details = Public</strong>.
                  </li>
                  <li>
                    Copy each player&apos;s <strong>Steam Profile URL</strong> (supports{" "}
                    <code className="font-mono">/profiles/7656...</code> and{" "}
                    <code className="font-mono">/id/vanity</code>).
                  </li>
                  <li>
                    Paste them below separated by <strong>commas</strong> or{" "}
                    <strong>newlines</strong>, then click <strong>Merge Squad Libraries</strong>.
                  </li>
                </ol>
              </div>

              <div className="mt-5 space-y-4">
                <div className="min-w-0">
                  <label className="mb-1.5 block text-xs font-medium text-[#4b5563] dark:text-[#9aa3b2]">
                    SteamID64 or Profile URLs (comma or newline separated)
                  </label>
                  <textarea
                    rows={4}
                    value={squadIdsText}
                    onChange={(e) => setSquadIdsText(e.target.value)}
                    placeholder={"https://steamcommunity.com/id/username,\n76561198000000002"}
                    className="w-full rounded-xl border border-[#e2e5ea] bg-white p-3 font-mono text-xs text-[#0f1115] placeholder:text-[#6b7280] focus:border-[#3b82f6] focus:outline-none dark:border-[#252a34] dark:bg-[#0a0b0e] dark:text-[#f0f2f5]"
                  />
                </div>

                <div className="min-w-0">
                  <label className="mb-1.5 block text-xs font-medium text-[#4b5563] dark:text-[#9aa3b2]">
                    Steam Web API Key{" "}
                    <span className="font-normal text-[#6b7280]">
                      (optional if <code className="font-mono">STEAM_WEB_API_KEY</code> is set in{" "}
                      <code className="font-mono">.env</code>)
                    </span>
                  </label>
                  <input
                    type="password"
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    placeholder="32-character Steam Web API Key"
                    className="h-10 w-full rounded-lg border border-[#e2e5ea] bg-white px-3.5 font-mono text-xs leading-none text-[#0f1115] placeholder:text-[#6b7280] focus:border-[#3b82f6] focus:outline-none dark:border-[#252a34] dark:bg-[#0a0b0e] dark:text-[#f0f2f5]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={squadBusy || !squadIdsText.trim()}
                className="mt-5 inline-flex h-10 w-full items-center justify-center rounded-lg bg-[#3b82f6] px-6 text-sm font-semibold leading-none text-white shadow-sm shadow-blue-500/20 transition hover:bg-[#2563eb] disabled:opacity-50 sm:w-auto"
              >
                {squadBusy ? "Merging Squad Libraries..." : "Merge Squad Libraries"}
              </button>
            </form>
          ) : (
            <form
              onSubmit={handleFamilySync}
              className="min-w-0 overflow-hidden rounded-2xl border border-[#e2e5ea] bg-white p-6 sm:p-7 dark:border-[#252a34] dark:bg-[#111318]"
            >
              <div className="flex items-center gap-2 font-display text-lg font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
                <KeyRound className="h-4 w-4 shrink-0 text-[#6b7280]" />
                <span className="truncate">Steam Family Mode — Connect via webapi_token</span>
              </div>

              <div className="mt-4 overflow-hidden rounded-xl border border-[#e2e5ea] bg-[#f8f9fb] p-4 text-xs leading-relaxed text-[#4b5563] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2]">
                <div className="mb-2 flex items-center gap-1.5 font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
                  <Info className="h-3.5 w-3.5 shrink-0" />
                  <span>How to extract webapi_token from your browser</span>
                </div>
                <p className="mb-2">
                  While logged in to{" "}
                  <a
                    href="https://store.steampowered.com"
                    target="_blank"
                    rel="noreferrer"
                    className="font-semibold text-[#0f1115] underline dark:text-[#f0f2f5]"
                  >
                    store.steampowered.com
                  </a>
                  , use either method below:
                </p>
                <ol className="list-decimal space-y-2 pl-5">
                  <li>
                    <strong>Cookie method:</strong> DevTools → <strong>Application</strong> →{" "}
                    <strong>Cookies</strong> →{" "}
                    <code className="font-mono">https://store.steampowered.com</code> → copy only
                    the text after <code className="font-mono">%7C%7C</code> in{" "}
                    <code className="font-mono">steamLoginSecure</code>.
                  </li>
                  <li>
                    <strong>Console method:</strong> Run this snippet in DevTools{" "}
                    <strong>Console</strong>:
                    <div className="mt-1.5 flex min-w-0 items-center gap-2 overflow-hidden rounded-lg border border-[#252a34] bg-[#0a0b0e] px-3 py-2 text-[11px] text-[#f0f2f5]">
                      <code className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap font-mono">
                        {CONSOLE_SNIPPET}
                      </code>
                      <button
                        type="button"
                        onClick={handleCopySnippet}
                        className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md bg-[#171a21] px-2.5 text-[10px] font-medium leading-none text-[#f0f2f5] hover:bg-[#252a34]"
                      >
                        {copiedSnippet ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                        {copiedSnippet ? "Copied" : "Copy"}
                      </button>
                    </div>
                  </li>
                  <li>
                    Paste the JWT below. The token stays strictly in memory and is never persisted or logged.
                  </li>
                </ol>
              </div>

              <div className="mt-5 min-w-0">
                <label className="mb-1.5 block text-xs font-medium text-[#4b5563] dark:text-[#9aa3b2]">
                  webapi_token (JWT)
                </label>
                <textarea
                  rows={4}
                  value={webapiToken}
                  onChange={(e) => setWebapiToken(e.target.value)}
                  placeholder="eyAidHlwIjogIkpXVCIs ..."
                  className="w-full rounded-xl border border-[#e2e5ea] bg-white p-3 font-mono text-xs text-[#0f1115] placeholder:text-[#6b7280] focus:border-[#3b82f6] focus:outline-none dark:border-[#252a34] dark:bg-[#0a0b0e] dark:text-[#f0f2f5]"
                />
              </div>

              <button
                type="submit"
                disabled={familyBusy || webapiToken.trim().length < 20}
                className="mt-5 inline-flex h-10 w-full items-center justify-center rounded-lg bg-[#3b82f6] px-6 text-sm font-semibold leading-none text-white shadow-sm shadow-blue-500/20 transition hover:bg-[#2563eb] disabled:opacity-50 sm:w-auto"
              >
                {familyBusy ? "Syncing Steam Family..." : "Sync Steam Family Library"}
              </button>
            </form>
          )}

          {/* Discreet Demo Section */}
          <details className="overflow-hidden rounded-xl border border-dashed border-[#cfd5de] px-4 py-2.5 text-xs text-[#6b7280] dark:border-[#252a34]">
            <summary className="cursor-pointer select-none font-medium hover:text-[#0f1115] dark:hover:text-[#f0f2f5]">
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
                className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[#e2e5ea] bg-white px-3.5 text-xs font-medium leading-none text-[#0f1115] transition hover:bg-[#f3f4f6] disabled:opacity-50 dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#f0f2f5]"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {demoBusy ? "Loading..." : "Load Demo Library"}
              </button>
            </div>
          </details>
        </div>
      </div>
    </div>
  );
}
