"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  CheckCircle2,
  Copy,
  Database,
  Pencil,
  RefreshCw,
  X,
  ExternalLink,
  Info,
  KeyRound,
  Server,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { MeshGradientBackdrop } from "@/components/visuals/MeshGradientBackdrop";
import { AnimatedSvgWave } from "@/components/visuals/AnimatedSvgWave";
import { APP_CONFIG } from "@/lib/config";
import { useI18n } from "@/lib/i18n";

type SyncTab = "squad" | "family";

const CONSOLE_SNIPPET =
  "copy(JSON.parse(document.getElementById(\x27application_config\x27).dataset.loyalty_webapi_token))";

const SQUAD_IDS_STORAGE_KEY = "squad-deck-squad-ids";

export default function SettingsPage() {
  const router = useRouter();
  const { lang } = useI18n();
  const isTh = lang === "th";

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
  const [syncedAccounts, setSyncedAccounts] = useState<
    Array<{
      steamId: string;
      displayName: string;
      isPrimary: number;
      familyGroupId: string | null;
      lastSyncedAt: number | null;
    }>
  >([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [fetchingNames, setFetchingNames] = useState(false);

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
      setMessage({ type: "error", text: isTh ? "แก้ไขชื่อไม่สำเร็จ" : "Failed to rename account." });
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
        text: isTh ? `อัปเดตชื่อ Steam แล้ว ${d.updated} บัญชี` : `Updated ${d.updated} Steam display names.`,
      });
    } catch (err) {
      setMessage({
        type: "error",
        text: err instanceof Error ? err.message : isTh ? "กรุณากรอก Steam Web API Key ก่อนดึงชื่อ" : "Enter a Steam Web API Key first.",
      });
    } finally {
      setFetchingNames(false);
    }
  };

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
    loadSyncedAccounts();
  }, []);

  const handleCopyId = async (id: string) => {
    try {
      await navigator.clipboard.writeText(id);
      setCopiedId(id);
      setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1500);
    } catch {
      // ignore
    }
  };

  // Hidden Demo Mode
  const [demoBusy, setDemoBusy] = useState(false);

  // Runtime Home Server Defaults (Admin PIN gated)
  const [srvDefaults, setSrvDefaults] = useState({
    defaultLanIp: "192.168.1.55",
    defaultTailscaleIp: "100.64.0.10",
    defaultPublicAddr: "",
    hostRamMb: 4096,
    hostRamReserveMb: 768,
    defaultIdleTimeoutMinutes: 15,
  });
  const [srvSettingsLoaded, setSrvSettingsLoaded] = useState(false);
  const [srvSettingsLocked, setSrvSettingsLocked] = useState(false);
  const [srvSettingsBusy, setSrvSettingsBusy] = useState(false);

  const [message, setMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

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

  useEffect(() => {
    fetch("/api/app-settings")
      .then(async (r) => {
        if (r.status === 401 || r.status === 503) {
          setSrvSettingsLocked(true);
          return;
        }
        if (!r.ok) return;
        const d = await r.json();
        if (d.settings) {
          setSrvDefaults(d.settings);
          setSrvSettingsLoaded(true);
        }
      })
      .catch(() => {});
  }, []);

  const handleCopySnippet = async () => {
    try {
      await navigator.clipboard.writeText(CONSOLE_SNIPPET);
      setCopiedSnippet(true);
      setTimeout(() => setCopiedSnippet(false), 1800);
    } catch {
      setMessage({
        type: "error",
        text: isTh
          ? "ไม่สามารถคัดลอกอัตโนมัติได้ กรุณาก๊อปปี้คำสั่งเอง"
          : "Could not copy automatically. Please copy the command manually.",
      });
    }
  };

  const handleSaveServerDefaults = async (e: React.FormEvent) => {
    e.preventDefault();
    setSrvSettingsBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/app-settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(srvDefaults),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to save defaults");
      setSrvDefaults(data.settings);
      setMessage({
        type: "success",
        text: isTh
          ? "บันทึกค่าเริ่มต้น Home Server ลง SQLite เรียบร้อยแล้ว"
          : "Saved Home Server default settings to SQLite.",
      });
    } catch (err) {
      setMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to save defaults",
      });
    } finally {
      setSrvSettingsBusy(false);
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
        text: isTh
          ? `ซิงก์สำเร็จ ${data.syncedCount} เกม จาก ${data.memberCount} บัญชี (บันทึกลง SQLite ถาวรแล้ว)`
          : `Merged ${data.syncedCount} games across ${data.memberCount} squad accounts (saved in SQLite).`,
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
        text: isTh
          ? `ซิงก์ Steam Family สำเร็จ ${data.syncedCount} เกม (${data.memberCount} สมาชิก) · บันทึกลง SQLite ถาวรแล้ว`
          : `Synced ${data.syncedCount} Steam Family games (${data.memberCount} members) into SQLite.`,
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
        text: isTh
          ? `โหลดข้อมูลเกมตัวอย่าง ${data.gamesSeeded} เกมเรียบร้อยแล้ว`
          : `Loaded ${data.gamesSeeded} demo Steam Family games.`,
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
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>v{APP_CONFIG.APP_VERSION} · Local SQLite · Memory-Only Tokens</span>
          </div>
          <h1 className="mt-3 font-display text-3xl font-bold text-slate-900 dark:text-white sm:text-4xl">
            {isTh ? "เชื่อมต่อ Steam และซิงก์คลังเกม" : "Steam Connect & Library Sync"}
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-600 dark:text-slate-300">
            {isTh
              ? "เลือกวิธีเชื่อมต่อคลังเกม Steam ได้ทีละแบบ — เกมที่ซิงก์เสร็จแล้วจะถูกเก็บถาวรใน SQLite รีเฟรชหน้าเว็บไม่หาย"
              : "Choose one Steam sync method at a time. Synced games are stored permanently in SQLite and persist across refreshes."}
          </p>
        </div>
        <AnimatedSvgWave className="absolute right-0 bottom-0 left-0 z-20" />
      </section>

      <section className="mx-auto mt-6 max-w-4xl space-y-6 px-4 sm:px-6 lg:px-8">
        {message ? (
          <div
            className={`flex items-center gap-2 rounded-2xl border px-4 py-3 text-sm font-medium ${
              message.type === "success"
                ? "border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                : "border-rose-500/40 bg-rose-500/12 text-rose-700 dark:text-rose-300"
            }`}
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{message.text}</span>
          </div>
        ) : null}

        {/* Persistence Notice */}
        <div className="flex items-start gap-2.5 rounded-2xl border border-slate-200/80 bg-white/70 px-4 py-3 text-xs leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-300">
          <Database className="mt-0.5 h-4 w-4 shrink-0 text-indigo-500" />
          <div>
            {isTh ? (
              <>
                <strong className="text-slate-900 dark:text-white">ข้อมูลอะไรอยู่ถาวรบ้าง?</strong>{" "}
                รายการเกมที่ซิงก์แล้วอยู่ใน SQLite ถาวร (รีเฟรชไม่หาย) · รายชื่อ URL / SteamID64 ในโหมด Squad
                จำไว้ในเบราว์เซอร์ให้อัตโนมัติ · ส่วน <strong>API Key</strong> และ{" "}
                <strong>webapi_token</strong> จะไม่ถูกบันทึกในเบราว์เซอร์เพื่อความปลอดภัย (หากไม่อยากกรอก API Key ซ้ำ
                สามารถตั้งใน <code className="font-mono">.env</code> ชื่อ{" "}
                <code className="font-mono">STEAM_WEB_API_KEY</code> ได้)
              </>
            ) : (
              <>
                <strong className="text-slate-900 dark:text-white">What persists?</strong>{" "}
                Synced games stay permanently in SQLite (survive refresh) · Squad Mode profile URLs /
                SteamID64s are remembered in your browser · <strong>API Key</strong> and{" "}
                <strong>webapi_token</strong> are never stored in the browser for security (set{" "}
                <code className="font-mono">STEAM_WEB_API_KEY</code> in{" "}
                <code className="font-mono">.env</code> to avoid re-entering your key).
              </>
            )}
          </div>
        </div>

        {/* Synced SteamID64 Accounts */}
        {syncedAccounts.length > 0 ? (
          <div className="bento-card rounded-3xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-display text-sm font-bold text-slate-900 dark:text-white">
                <Users className="h-4 w-4 text-emerald-500" />
                <span>
                  {isTh
                    ? `SteamID64 ที่ซิงก์ไว้แล้ว (${syncedAccounts.length})`
                    : `Synced SteamID64 Accounts (${syncedAccounts.length})`}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={fetchingNames}
                  onClick={handleFetchNames}
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 transition hover:bg-emerald-500/20 disabled:opacity-50 dark:text-emerald-300"
                >
                  <RefreshCw className={`h-3 w-3 ${fetchingNames ? "animate-spin" : ""}`} />
                  <span>{isTh ? "ดึงชื่อจาก Steam" : "Fetch Steam Names"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const realIds = syncedAccounts
                      .map((a) => a.steamId)
                      .filter((id) => !id.startsWith("7656119800000000"));
                    const target = realIds.length > 0 ? realIds : syncedAccounts.map((a) => a.steamId);
                    setSquadIdsText(target.join(",\n"));
                    setActiveTab("squad");
                  }}
                  className="rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 transition hover:bg-indigo-500/20 dark:text-indigo-300"
                >
                  {isTh ? "ใส่ลงช่อง Squad Mode" : "Fill into Squad Mode"}
                </button>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {syncedAccounts.map((acc) => {
                const isDemo = acc.steamId.startsWith("7656119800000000");
                return (
                  <div
                    key={acc.steamId}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white/80 px-3 py-1.5 text-left dark:border-slate-700 dark:bg-slate-900/70"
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
                          className="w-28 rounded-md border border-indigo-400 bg-white px-2 py-0.5 text-xs text-slate-900 focus:outline-none dark:bg-slate-950 dark:text-white"
                        />
                        <button type="submit" className="text-emerald-500 hover:text-emerald-400" title="Save">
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
                        <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                          {acc.displayName}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(acc.steamId);
                            setEditingName(acc.displayName);
                          }}
                          title={isTh ? "แก้ไขชื่อ" : "Rename"}
                          className="text-slate-400 hover:text-indigo-500"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => handleCopyId(acc.steamId)}
                      title={isTh ? "คลิกเพื่อคัดลอก SteamID64" : "Click to copy SteamID64"}
                      className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-500 hover:text-indigo-500 dark:text-slate-400"
                    >
                      <span>{acc.steamId}</span>
                      {copiedId === acc.steamId ? (
                        <Check className="h-3 w-3 text-emerald-500" />
                      ) : (
                        <Copy className="h-3 w-3 text-slate-400" />
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}

        {/* Mode Switcher */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => setActiveTab("squad")}
            className={`flex items-start gap-3 rounded-2xl border p-4 text-left transition ${
              activeTab === "squad"
                ? "border-indigo-500 bg-indigo-500/10 ring-1 ring-indigo-500/40"
                : "border-slate-200 bg-white/60 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/40 dark:hover:border-slate-700"
            }`}
          >
            <div className="mt-0.5 rounded-xl bg-indigo-500/15 p-2 text-indigo-600 dark:text-indigo-400">
              <Users className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  Squad Mode (API Key)
                </span>
                <span className="rounded-full bg-indigo-600 px-2 py-0.5 text-[10px] font-bold text-white">
                  {isTh ? "แนะนำ" : "Recommended"}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                {isTh
                  ? "ใช้ง่ายสุด API Key ขอครั้งเดียวไม่หมดอายุ ดึงเกมจากโปรไฟล์ Public ของคุณและเพื่อน"
                  : "Easiest option. One permanent API key merges public Steam libraries for you and your squad."}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("family")}
            className={`flex items-start gap-3 rounded-2xl border p-4 text-left transition ${
              activeTab === "family"
                ? "border-emerald-500 bg-emerald-500/10 ring-1 ring-emerald-500/40"
                : "border-slate-200 bg-white/60 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/40 dark:hover:border-slate-700"
            }`}
          >
            <div className="mt-0.5 rounded-xl bg-emerald-500/15 p-2 text-emerald-600 dark:text-emerald-400">
              <KeyRound className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  Steam Family (token)
                </span>
                <span className="rounded-full border border-slate-300 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:border-slate-700 dark:text-slate-300">
                  {isTh ? "ขั้นสูง" : "Advanced"}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                {isTh
                  ? "ดึงเกมที่แชร์ใน Steam Family ทั้งหมดได้ แม้โปรไฟล์ Private (ต้องหยิบ token ใหม่เวลาหมดอายุ)"
                  : "Pulls all shared Steam Family games even if private. Requires a short-lived browser token."}
              </p>
            </div>
          </button>
        </div>

        {/* Active Sync Panel (Single View) */}
        {activeTab === "squad" ? (
          <form onSubmit={handleSquadSync} className="bento-card rounded-3xl p-6 sm:p-7">
            <div className="flex items-center gap-2 font-display text-xl font-bold text-slate-900 dark:text-white">
              <Users className="h-5 w-5 text-indigo-500" />
              <span>
                {isTh
                  ? "Squad Mode — เชื่อมด้วย SteamID64 / URL โปรไฟล์"
                  : "Squad Mode — Connect via SteamID64 / Profile URL"}
              </span>
            </div>

            <div className="mt-4 rounded-2xl border border-indigo-500/20 bg-indigo-500/5 p-4 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
              <div className="mb-2 flex items-center gap-1.5 font-semibold text-indigo-700 dark:text-indigo-300">
                <Info className="h-3.5 w-3.5" />
                <span>{isTh ? "วิธีใช้งานทีละขั้น" : "Step-by-step instructions"}</span>
              </div>
              {isTh ? (
                <ol className="list-decimal space-y-1.5 pl-5">
                  <li>
                    ขอ <strong>Steam Web API Key</strong> (ทำครั้งเดียว) ที่{" "}
                    <a
                      href="https://steamcommunity.com/dev/apikey"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-0.5 font-semibold text-indigo-600 underline dark:text-indigo-400"
                    >
                      steamcommunity.com/dev/apikey
                      <ExternalLink className="h-3 w-3" />
                    </a>{" "}
                    → ใส่ชื่อโดเมน (เช่น <code className="font-mono">squad.3513100.xyz</code>) → ติ๊กยอมรับเงื่อนไข → กด{" "}
                    <strong>Register</strong> (ยืนยัน Steam Guard หากระบบถาม)
                  </li>
                  <li>
                    ให้คุณและเพื่อนตั้งค่า Steam → <strong>Privacy Settings</strong> →{" "}
                    <strong>Game details = Public</strong> (ไม่งั้น Steam API จะไม่ส่งรายการเกมกลับมา)
                  </li>
                  <li>
                    คัดลอก <strong>URL หน้าโปรไฟล์ Steam</strong> ของทุกคน (รองรับทั้ง{" "}
                    <code className="font-mono">/profiles/7656...</code> และ{" "}
                    <code className="font-mono">/id/ชื่อโปรไฟล์</code>)
                  </li>
                  <li>
                    วางด้านล่างคั่นด้วย <strong>ลูกน้ำ <code className="font-mono">,</code></strong> หรือกด{" "}
                    <strong><code className="font-mono">Shift + Enter</code></strong> เพื่อขึ้นบรรทัดใหม่ แล้วกด{" "}
                    <strong>Merge Squad Libraries</strong>
                  </li>
                </ol>
              ) : (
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
                    → enter any domain (e.g. <code className="font-mono">squad.3513100.xyz</code>) → agree &amp; click{" "}
                    <strong>Register</strong> (approve Steam Guard if prompted).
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
                    Paste them below separated by <strong>commas <code className="font-mono">,</code></strong> or{" "}
                    <strong><code className="font-mono">Shift + Enter</code></strong>, then click{" "}
                    <strong>Merge Squad Libraries</strong>.
                  </li>
                </ol>
              )}
            </div>

            <div className="mt-5 space-y-3">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {isTh ? (
                    <>
                      SteamID64 หรือ URL โปรไฟล์ (คั่นด้วยลูกน้ำ <code className="font-mono">,</code> หรือขึ้นบรรทัดใหม่)
                    </>
                  ) : (
                    <>
                      SteamID64 or Profile URLs (comma <code className="font-mono">,</code> or newline separated)
                    </>
                  )}
                </label>
                <textarea
                  rows={4}
                  value={squadIdsText}
                  onChange={(e) => setSquadIdsText(e.target.value)}
                  placeholder={"https://steamcommunity.com/id/qunnxi,\n76561198000000002"}
                  className="w-full rounded-2xl border border-slate-200 bg-white/90 p-3 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900/80 dark:text-white"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Steam Web API Key{" "}
                  <span className="font-normal text-slate-500">
                    {isTh ? (
                      <>
                        (เว้นว่างได้หากตั้ง <code className="font-mono">STEAM_WEB_API_KEY</code> ใน{" "}
                        <code className="font-mono">.env</code> แล้ว)
                      </>
                    ) : (
                      <>
                        (optional if <code className="font-mono">STEAM_WEB_API_KEY</code> is set in{" "}
                        <code className="font-mono">.env</code>)
                      </>
                    )}
                  </span>
                </label>
                <input
                  type="password"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder="32-character Steam Web API Key"
                  className="w-full rounded-xl border border-slate-200 bg-white/90 px-3 py-2.5 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900/80 dark:text-white"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={squadBusy || !squadIdsText.trim()}
              className="mt-5 w-full rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-50 sm:w-auto sm:px-6"
            >
              {squadBusy
                ? isTh
                  ? "กำลังซิงก์คลังเกม..."
                  : "Merging Squad Libraries..."
                : isTh
                  ? "ซิงก์คลังเกม (Merge Squad Libraries)"
                  : "Merge Squad Libraries"}
            </button>
          </form>
        ) : (
          <form onSubmit={handleFamilySync} className="bento-card rounded-3xl p-6 sm:p-7">
            <div className="flex items-center gap-2 font-display text-xl font-bold text-slate-900 dark:text-white">
              <KeyRound className="h-5 w-5 text-emerald-500" />
              <span>
                {isTh
                  ? "Steam Family Mode — เชื่อมด้วย webapi_token"
                  : "Steam Family Mode — Connect via webapi_token"}
              </span>
            </div>

            <div className="mt-4 rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-4 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
              <div className="mb-2 flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-300">
                <Info className="h-3.5 w-3.5" />
                <span>
                  {isTh
                    ? "วิธีดึง webapi_token จากเบราว์เซอร์ (อัปเดตสำหรับ Steam ปัจจุบัน)"
                    : "How to extract webapi_token from your browser"}
                </span>
              </div>
              <p className="mb-2 text-slate-600 dark:text-slate-400">
                {isTh ? (
                  <>
                    ปัจจุบันลิงก์ <code className="font-mono">ajaxgetasyncconfig</code> เปิดตรง ๆ จะแสดงเป็นหน้า HTML
                    แทน JSON ให้ใช้วิธีใดวิธีหนึ่งด้านล่างขณะที่ล็อกอิน{" "}
                    <a
                      href="https://store.steampowered.com"
                      target="_blank"
                      rel="noreferrer"
                      className="font-semibold text-emerald-600 underline dark:text-emerald-400"
                    >
                      store.steampowered.com
                    </a>{" "}
                    อยู่:
                  </>
                ) : (
                  <>
                    Opening <code className="font-mono">ajaxgetasyncconfig</code> directly now returns an HTML
                    page. While logged in to{" "}
                    <a
                      href="https://store.steampowered.com"
                      target="_blank"
                      rel="noreferrer"
                      className="font-semibold text-emerald-600 underline dark:text-emerald-400"
                    >
                      store.steampowered.com
                    </a>
                    , use either method below:
                  </>
                )}
              </p>
              <ol className="list-decimal space-y-2 pl-5">
                <li>
                  {isTh ? (
                    <>
                      <strong>วิธีง่าย (Cookie):</strong> กด <code className="font-mono">Option + Cmd + I</code>{" "}
                      (macOS) หรือ <code className="font-mono">F12</code> → แท็บ <strong>Application</strong> →{" "}
                      <strong>Cookies</strong> → <code className="font-mono">https://store.steampowered.com</code> →
                      หา <code className="font-mono">steamLoginSecure</code> แล้วก๊อปปี้เฉพาะ{" "}
                      <strong>ข้อความหลัง <code className="font-mono">%7C%7C</code></strong>
                    </>
                  ) : (
                    <>
                      <strong>Cookie method (easy):</strong> Open DevTools (<code className="font-mono">Option + Cmd + I</code>{" "}
                      or <code className="font-mono">F12</code>) → <strong>Application</strong> →{" "}
                      <strong>Cookies</strong> → <code className="font-mono">https://store.steampowered.com</code> →
                      find <code className="font-mono">steamLoginSecure</code> and copy only the text{" "}
                      <strong>after <code className="font-mono">%7C%7C</code></strong>.
                    </>
                  )}
                </li>
                <li>
                  {isTh ? (
                    <>
                      <strong>วิธีเร็ว (Console):</strong> เปิดแท็บ <strong>Console</strong> ใน DevTools แล้ววางคำสั่งนี้เพื่อคัดลอกเข้า Clipboard ทันที:
                    </>
                  ) : (
                    <>
                      <strong>Console method (fast):</strong> Run this snippet in DevTools <strong>Console</strong> to copy the JWT to your clipboard:
                    </>
                  )}
                  <div className="mt-1.5 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-950 px-3 py-2 text-[11px] text-emerald-300 dark:border-slate-700">
                    <code className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap font-mono">
                      {CONSOLE_SNIPPET}
                    </code>
                    <button
                      type="button"
                      onClick={handleCopySnippet}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-slate-800 px-2 py-1 text-[10px] font-semibold text-white hover:bg-slate-700"
                    >
                      {copiedSnippet ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                      {copiedSnippet ? "Copied" : "Copy"}
                    </button>
                  </div>
                </li>
                <li>
                  {isTh
                    ? "นำ JWT ที่ได้มาวางด้านล่างแล้วกด Sync Steam Family Library (token ใช้ในหน่วยความจำเท่านั้น ไม่บันทึกลงดิสก์หรือ log)"
                    : "Paste the JWT below and click Sync Steam Family Library. The token stays strictly in memory and is never persisted or logged."}
                </li>
              </ol>
            </div>

            <div className="mt-5">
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
              className="mt-5 w-full rounded-xl bg-emerald-500 px-4 py-3 text-sm font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50 sm:w-auto sm:px-6"
            >
              {familyBusy
                ? isTh
                  ? "กำลังซิงก์ Steam Family..."
                  : "Syncing Steam Family..."
                : isTh
                  ? "ซิงก์ Steam Family Library"
                  : "Sync Steam Family Library"}
            </button>
          </form>
        )}

        {/* Runtime Home Server Defaults (Admin PIN gated) */}
        <form onSubmit={handleSaveServerDefaults} className="bento-card rounded-3xl p-6">
          <div className="flex items-center gap-2 font-display text-lg font-bold text-slate-900 dark:text-white">
            <Server className="h-5 w-5 text-indigo-500" />
            <span>{isTh ? "ค่าเริ่มต้น Home Server (SQLite)" : "Home Server Defaults (SQLite)"}</span>
          </div>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
            {isTh ? (
              <>
                ปรับค่า default LAN / Tailscale / Public address, Host RAM Guard และ Auto-Sleep โดยไม่ต้องแก้{" "}
                <code className="font-mono">.env</code> หรือรีสตาร์ท container
              </>
            ) : (
              <>
                Override default LAN / Tailscale / Public address, host RAM guard, and auto-sleep timer
                without editing <code className="font-mono">.env</code> or restarting the container.
              </>
            )}
          </p>
          {srvSettingsLocked ? (
            <p className="mt-4 rounded-xl bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-200">
              {isTh ? (
                <>
                  ปลดล็อก Admin PIN ในหน้า <code className="font-mono">/servers</code> ก่อนเพื่อแก้ไขค่าเริ่มต้นของเครื่อง
                </>
              ) : (
                <>
                  Unlock Admin PIN in <code className="font-mono">/servers</code> first to edit server defaults.
                </>
              )}
            </p>
          ) : (
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-500">LAN IP</label>
                <input
                  type="text"
                  value={srvDefaults.defaultLanIp}
                  onChange={(e) => setSrvDefaults((p) => ({ ...p, defaultLanIp: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-500">Tailscale IP</label>
                <input
                  type="text"
                  value={srvDefaults.defaultTailscaleIp}
                  onChange={(e) => setSrvDefaults((p) => ({ ...p, defaultTailscaleIp: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-500">Public / playit.gg</label>
                <input
                  type="text"
                  value={srvDefaults.defaultPublicAddr}
                  onChange={(e) => setSrvDefaults((p) => ({ ...p, defaultPublicAddr: e.target.value }))}
                  placeholder="play.example.com"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-500">Host RAM (MB)</label>
                <input
                  type="number"
                  step={1024}
                  min={2048}
                  value={srvDefaults.hostRamMb}
                  onChange={(e) => setSrvDefaults((p) => ({ ...p, hostRamMb: Number(e.target.value) || 4096 }))}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-500">RAM Reserve (MB)</label>
                <input
                  type="number"
                  step={256}
                  min={512}
                  value={srvDefaults.hostRamReserveMb}
                  onChange={(e) => setSrvDefaults((p) => ({ ...p, hostRamReserveMb: Number(e.target.value) || 768 }))}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-500">Default Auto-Sleep (min)</label>
                <input
                  type="number"
                  min={5}
                  max={1440}
                  value={srvDefaults.defaultIdleTimeoutMinutes}
                  onChange={(e) =>
                    setSrvDefaults((p) => ({
                      ...p,
                      defaultIdleTimeoutMinutes: Number(e.target.value) || 15,
                    }))
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
              <div className="sm:col-span-3">
                <button
                  type="submit"
                  disabled={srvSettingsBusy || !srvSettingsLoaded}
                  className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-50"
                >
                  {srvSettingsBusy
                    ? isTh
                      ? "กำลังบันทึก..."
                      : "Saving..."
                    : isTh
                      ? "บันทึกค่าเริ่มต้น"
                      : "Save Server Defaults"}
                </button>
              </div>
            </div>
          )}
        </form>

        {/* Discreet hidden Mock/Demo section */}
        <details className="rounded-2xl border border-dashed border-slate-300/60 px-4 py-2.5 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-500">
          <summary className="cursor-pointer select-none font-medium hover:text-slate-700 dark:hover:text-slate-300">
            {isTh ? "Advanced · ข้อมูลทดสอบ (Mock Data)" : "Advanced · Demo / Mock Data"}
          </summary>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 pb-1">
            <span>
              {isTh
                ? "เติมเกมตัวอย่าง 13 เกมสำหรับทดลองใช้งานหน้าเว็บ (ไม่มีผลกับเซิร์ฟเวอร์เกมจริง)"
                : "Load 13 sample Steam Family games to test the UI (does not affect live game servers)."}
            </span>
            <button
              type="button"
              disabled={demoBusy}
              onClick={handleDemoSeed}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {demoBusy ? (isTh ? "กำลังโหลด..." : "Loading...") : "Load Demo Library"}
            </button>
          </div>
        </details>
      </section>
    </div>
  );
}
