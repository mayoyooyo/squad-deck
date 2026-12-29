"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  FileUp,
  KeyRound,
  Server,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { MeshGradientBackdrop } from "@/components/visuals/MeshGradientBackdrop";
import { AnimatedSvgWave } from "@/components/visuals/AnimatedSvgWave";

export default function SettingsPage() {
  const router = useRouter();

  // Family Mode
  const [webapiToken, setWebapiToken] = useState("");
  const [familyBusy, setFamilyBusy] = useState(false);

  // Squad Mode
  const [squadIdsText, setSquadIdsText] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [squadBusy, setSquadBusy] = useState(false);

  // Import Mode
  const [importText, setImportText] = useState("");
  const [importBusy, setImportBusy] = useState(false);

  // Demo Mode
  const [demoBusy, setDemoBusy] = useState(false);

  // Runtime Home Server Defaults (Admin PIN gated)
  const [srvDefaults, setSrvDefaults] = useState({
    defaultLanIp: "192.168.1.50",
    defaultTailscaleIp: "100.64.0.10",
    defaultPublicAddr: "",
    hostRamMb: 16384,
    hostRamReserveMb: 2048,
    defaultIdleTimeoutMinutes: 15,
  });
  const [srvSettingsLoaded, setSrvSettingsLoaded] = useState(false);
  const [srvSettingsLocked, setSrvSettingsLocked] = useState(false);
  const [srvSettingsBusy, setSrvSettingsBusy] = useState(false);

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
      setMessage({ type: "success", text: "Saved Home Server default settings to SQLite." });
    } catch (err) {
      setMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to save defaults",
      });
    } finally {
      setSrvSettingsBusy(false);
    }
  };

  const [message, setMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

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
      setWebapiToken(""); // Immediately clear token from client memory
      setMessage({
        type: "success",
        text: `Synced ${data.syncedCount} Steam Family games (${data.memberCount} members). ${data.queuedForEnrichment} queued for enrichment.`,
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
      setMessage({
        type: "success",
        text: `Merged ${data.syncedCount} games across ${data.memberCount} squad accounts!`,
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

  const handleImport = async (e: React.FormEvent) => {
    e.preventDefault();
    setImportBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/steam/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: importText, format: "auto" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Import failed");
      setMessage({
        type: "success",
        text: `Imported ${data.syncedCount} games cleanly into SQLite!`,
      });
    } catch (err) {
      setMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Import failed",
      });
    } finally {
      setImportBusy(false);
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
      setMessage({
        type: "success",
        text: `Loaded ${data.gamesSeeded} curated Steam Family demo games with Remote Play & SteamSpy tags!`,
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
        <div className="relative z-10 mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Memory-Only Token Handling · Local SQLite Storage</span>
          </div>
          <h1 className="mt-3 font-display text-3xl font-bold text-slate-900 dark:text-white sm:text-4xl">
            Steam Connect &amp; Library Sync
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-600 dark:text-slate-300">
            Sync your real Steam Family library, merge friends&apos; public SteamID64s, import
            JSON/CSV exports, or load the demo library to explore right away.
          </p>
        </div>
        <AnimatedSvgWave className="absolute right-0 bottom-0 left-0 z-20" />
      </section>

      <section className="mx-auto mt-6 max-w-5xl space-y-6 px-4 sm:px-6 lg:px-8">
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

        {/* Demo Quick Seed */}
        <div className="bento-card flex flex-wrap items-center justify-between gap-4 rounded-3xl border-indigo-500/30 p-6">
          <div>
            <div className="flex items-center gap-2 font-display text-lg font-bold text-slate-900 dark:text-white">
              <Sparkles className="h-5 w-5 text-indigo-500" />
              <span>Instant Demo Steam Family Library</span>
            </div>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
              Populates 13 realistic owned + family-shared co-op titles with Remote Play Together
              flags, copy counts, weighted tags, and sample server/mod notes.
            </p>
          </div>
          <button
            type="button"
            disabled={demoBusy}
            onClick={handleDemoSeed}
            className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-60"
          >
            {demoBusy ? "Loading Demo..." : "Load Demo Library"}
          </button>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          {/* Family Mode */}
          <form
            onSubmit={handleFamilySync}
            className="bento-card flex flex-col rounded-3xl p-6"
          >
            <div className="flex items-center gap-2 font-display text-lg font-bold text-slate-900 dark:text-white">
              <KeyRound className="h-5 w-5 text-emerald-500" />
              <span>Steam Family Mode (webapi_token)</span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              Pulls both owned and family-shared apps via{" "}
              <code className="font-mono">IFamilyGroupsService</code>. While logged into Steam in
              your browser, open{" "}
              <a
                href="https://store.steampowered.com/pointssummary/ajaxgetasyncconfig"
                target="_blank"
                rel="noreferrer"
                className="font-mono text-indigo-500 underline"
              >
                ajaxgetasyncconfig
              </a>{" "}
              and copy the <code className="font-mono">webapi_token</code> value. Never stored on
              disk or logged.
            </p>

            <textarea
              rows={3}
              value={webapiToken}
              onChange={(e) => setWebapiToken(e.target.value)}
              placeholder="Paste short-lived webapi_token JWT here..."
              className="mt-4 w-full rounded-2xl border border-slate-200 bg-white/90 p-3 font-mono text-xs text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900/80 dark:text-white"
            />

            <button
              type="submit"
              disabled={familyBusy || webapiToken.trim().length < 20}
              className="mt-4 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
            >
              {familyBusy ? "Syncing Steam Family..." : "Sync Steam Family Library"}
            </button>
          </form>

          {/* Squad Mode */}
          <form
            onSubmit={handleSquadSync}
            className="bento-card flex flex-col rounded-3xl p-6"
          >
            <div className="flex items-center gap-2 font-display text-lg font-bold text-slate-900 dark:text-white">
              <Users className="h-5 w-5 text-indigo-500" />
              <span>Squad Mode (Public SteamID64s)</span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              Fallback when a Family token isn&apos;t available. Paste one SteamID64 or vanity URL
              per line to merge public libraries and compute exact copy counts.
            </p>

            <textarea
              rows={3}
              value={squadIdsText}
              onChange={(e) => setSquadIdsText(e.target.value)}
              placeholder={"76561198000000001\n76561198000000002"}
              className="mt-4 w-full rounded-2xl border border-slate-200 bg-white/90 p-3 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900/80 dark:text-white"
            />

            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="Steam Web API Key (optional if STEAM_WEB_API_KEY env is set)"
              className="mt-2.5 w-full rounded-xl border border-slate-200 bg-white/90 px-3 py-2 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900/80 dark:text-white"
            />

            <button
              type="submit"
              disabled={squadBusy || !squadIdsText.trim()}
              className="mt-4 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-50"
            >
              {squadBusy ? "Merging Squad Libraries..." : "Merge Squad Libraries"}
            </button>
          </form>
        </div>

        {/* JSON / CSV Import Fallback */}
        <form onSubmit={handleImport} className="bento-card rounded-3xl p-6">
          <div className="flex items-center gap-2 font-display text-lg font-bold text-slate-900 dark:text-white">
            <FileUp className="h-5 w-5 text-amber-500" />
            <span>Manual JSON / CSV Import Fallback</span>
          </div>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
            Compatible with <code className="font-mono">steam-family-library</code> JSON exports or
            CSV with columns <code className="font-mono">appid,name,copy_count,source</code>.
          </p>
          <textarea
            rows={4}
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            placeholder={'appid,name,copy_count,source\n1243830,"Overcooked! All You Can Eat",1,own'}
            className="mt-3 w-full rounded-2xl border border-slate-200 bg-white/90 p-3 font-mono text-xs text-slate-900 focus:border-amber-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900/80 dark:text-white"
          />
          <button
            type="submit"
            disabled={importBusy || !importText.trim()}
            className="mt-3 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50 dark:bg-white dark:text-slate-950"
          >
            {importBusy ? "Importing..." : "Import JSON / CSV"}
          </button>
        </form>

        {/* Home Server Defaults (stored in SQLite app_settings) */}
        <form onSubmit={handleSaveServerDefaults} className="bento-card rounded-3xl p-6">
          <div className="flex items-center gap-2 font-display text-lg font-bold text-slate-900 dark:text-white">
            <Server className="h-5 w-5 text-indigo-500" />
            <span>Home Server Defaults (SQLite)</span>
          </div>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
            Override default LAN / Tailscale / Public address, host RAM guard, and auto-sleep timer
            without editing <code className="font-mono">.env</code> or restarting the container.
          </p>
          {srvSettingsLocked ? (
            <p className="mt-4 rounded-xl bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-200">
              Unlock Admin PIN in <code className="font-mono">/servers</code> first to edit server defaults.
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
                  onChange={(e) => setSrvDefaults((p) => ({ ...p, hostRamMb: Number(e.target.value) || 16384 }))}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-500">RAM Reserve (MB)</label>
                <input
                  type="number"
                  step={512}
                  min={512}
                  value={srvDefaults.hostRamReserveMb}
                  onChange={(e) => setSrvDefaults((p) => ({ ...p, hostRamReserveMb: Number(e.target.value) || 2048 }))}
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
                  {srvSettingsBusy ? "Saving..." : "Save Server Defaults"}
                </button>
              </div>
            </div>
          )}
        </form>
      </section>
    </div>
  );
}
