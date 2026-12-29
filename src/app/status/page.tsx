"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  Check,
  Clock,
  Copy,
  Download,
  Loader2,
  Lock,
  Package,
  Play,
  ShieldCheck,
  Users,
  Wifi,
} from "lucide-react";
import { MeshGradientBackdrop } from "@/components/visuals/MeshGradientBackdrop";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

interface StatusServerItem {
  id: string;
  name: string;
  catalogId: string;
  catalogName: string;
  flavor: string;
  version: string;
  status: "online" | "booting" | "sleeping" | "stopped";
  playerCount: number;
  maxPlayers: number;
  idleTimeoutMinutes: number;
  pinAwake: boolean;
  gameId: string | null;
  autoSleepRemainingSec: number | null;
  hostPort: number;
  protocol: string;
  lanIp: string;
  publicAddr: string;
  companionPort: number | null;
  companionLabel: string | null;
  steamConnectUrls?: {
    lan: string | null;
    public: string | null;
  };
  mods: string[];
  joinPackUrl: string;
  motd: string;
  hasPassword: boolean;
}

function formatCountdown(sec: number, th: boolean): string {
  const clamped = Math.max(0, Math.floor(sec));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  if (m > 0) {
    return th ? `${m} นาที ${s} วิ` : `${m}m ${s}s`;
  }
  return th ? `${s} วินาที` : `${s}s`;
}

export default function StatusPage() {
  const { t, lang } = useI18n();
  const th = lang === "th";
  const [servers, setServers] = useState<StatusServerItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [networkMode, setNetworkMode] = useState<"public" | "lan">("public");
  const [canWake, setCanWake] = useState(false);
  const [friendPinConfigured, setFriendPinConfigured] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [pinInput, setPinInput] = useState("");
  const [pinBusy, setPinBusy] = useState(false);
  const [wakingId, setWakingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: "error" | "success"; text: string } | null>(null);
  const [lastSyncAt, setLastSyncAt] = useState<number>(() => Date.now());
  const [nowTs, setNowTs] = useState<number>(() => Date.now());

  const loadStatus = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await fetch("/api/status");
      if (!res.ok) return;
      const data = await res.json();
      setServers(data.servers || []);
      setCanWake(Boolean(data.canWake));
      setFriendPinConfigured(Boolean(data.friendPinConfigured));
      setIsAdmin(Boolean(data.isAdmin));
      const now = Date.now();
      setLastSyncAt(now);
      setNowTs(now);
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  const hasBooting = servers.some((s) => s.status === "booting");
  const hasCountdown = servers.some(
    (s) =>
      s.status === "online" &&
      !s.pinAwake &&
      s.playerCount === 0 &&
      typeof s.autoSleepRemainingSec === "number"
  );

  useEffect(() => {
    loadStatus();
    const interval = setInterval(
      () => {
        if (document.visibilityState === "visible") loadStatus(true);
      },
      hasBooting ? 5000 : 20000
    );
    return () => clearInterval(interval);
  }, [loadStatus, hasBooting]);

  useEffect(() => {
    if (!hasCountdown) return;
    const tick = setInterval(() => setNowTs(Date.now()), 1000);
    return () => clearInterval(tick);
  }, [hasCountdown]);

  const elapsedSec = Math.max(0, Math.floor((nowTs - lastSyncAt) / 1000));

  const getAddress = (s: StatusServerItem) => {
    const host =
      networkMode === "lan" ? s.lanIp : s.publicAddr || s.lanIp;
    if (!host) return `:${s.hostPort}`;
    return host.includes(":") ? host : `${host}:${s.hostPort}`;
  };

  const copyText = (key: string, value: string) => {
    navigator.clipboard.writeText(value);
    setCopiedId(key);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const buildJoinGuide = (s: StatusServerItem) => {
    const lines = [
      `🎮 ${s.name} (${s.catalogName})`,
      s.gameId ? `Game ID: ${s.gameId}` : `Address: ${getAddress(s)}`,
      `Version: ${s.flavor} ${s.version}`,
    ];
    if (s.hasPassword) lines.push(th ? "รหัสผ่าน: ถามหัวหน้าบ้าน" : "Password: Ask host");
    if (s.joinPackUrl) lines.push(`Mod Pack / Join Pack: ${s.joinPackUrl}`);
    if (s.mods.length > 0) lines.push(`Mods: ${s.mods.join(", ")}`);
    return lines.join("\n");
  };

  const handleUnlockFriendPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/auth/friend", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin: pinInput }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessage({
          type: "error",
          text: data.error || (th ? "Friend PIN ไม่ถูกต้อง" : "Incorrect Friend PIN."),
        });
        return;
      }
      setPinInput("");
      setMessage({
        type: "success",
        text: th
          ? "ปลดล็อกสิทธิ์ปลุกเซิร์ฟแล้ว! กดปลุกเซิร์ฟที่หลับอยู่ได้เลย"
          : "Wake access unlocked! You can now wake offline servers.",
      });
      await loadStatus(true);
    } finally {
      setPinBusy(false);
    }
  };

  const handleWake = async (s: StatusServerItem) => {
    setWakingId(s.id);
    setMessage(null);
    try {
      const res = await fetch(`/api/status/${encodeURIComponent(s.id)}/wake`, {
        method: "POST",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessage({
          type: "error",
          text: data.error || (th ? "ไม่สามารถปลุกเซิร์ฟเวอร์ได้" : "Could not wake server."),
        });
        return;
      }
      setMessage({
        type: "success",
        text: data.detail || (th ? `สั่งปลุก ${s.name} แล้ว!` : `Woke ${s.name}!`),
      });
      await loadStatus(true);
    } finally {
      setWakingId(null);
    }
  };

  return (
    <div className="relative min-h-screen pb-24">
      <MeshGradientBackdrop intensity="subtle" />

      <div className="relative z-10 mx-auto max-w-5xl px-4 pt-8 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              <Activity className="h-3.5 w-3.5" />
              <span>{th ? "สถานะสำหรับเพื่อน & ปลุกเซิร์ฟ" : "Friend Status & Wake"}</span>
            </div>
            <h1 className="mt-3 font-display text-3xl font-bold text-slate-900 dark:text-white sm:text-4xl">
              {t("status.title")}
            </h1>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
              {t("status.subtitle")}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Wifi className="h-3.5 w-3.5 text-slate-400" />
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100/80 p-0.5 text-xs font-semibold dark:border-slate-700 dark:bg-slate-900">
              {(["public", "lan"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setNetworkMode(m)}
                  className={cn(
                    "rounded-lg px-3 py-1.5 transition",
                    networkMode === m
                      ? "bg-white text-indigo-600 shadow-xs dark:bg-slate-800 dark:text-indigo-300"
                      : "text-slate-500 hover:text-slate-800 dark:text-slate-400"
                  )}
                >
                  {m === "public" ? (th ? "สาธารณะ (playit.gg)" : "Public") : "LAN"}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Friend Wake PIN Bar */}
        {!canWake && friendPinConfigured ? (
          <form
            onSubmit={handleUnlockFriendPin}
            className="bento-card mt-6 flex flex-wrap items-center gap-3 rounded-2xl p-4"
          >
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
              <Lock className="h-4 w-4 text-amber-500" />
              <span>{t("status.friend_pin_prompt")}</span>
            </div>
            <input
              type="password"
              inputMode="numeric"
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              placeholder={th ? "กรอก Friend PIN" : "Enter Friend PIN"}
              className="w-44 rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-900"
            />
            <button
              type="submit"
              disabled={pinBusy || !pinInput.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              {pinBusy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <ShieldCheck className="h-3.5 w-3.5" />
              )}
              <span>
                {pinBusy
                  ? th ? "กำลังตรวจสอบ..." : "Checking..."
                  : t("status.unlock_btn")}
              </span>
            </button>
          </form>
        ) : canWake ? (
          <div className="mt-5 inline-flex items-center gap-2 rounded-full border border-emerald-500/35 bg-emerald-500/12 px-3.5 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>
              {isAdmin
                ? th ? "เข้าสู่ระบบแล้ว — ปลุกเซิร์ฟได้ทันที" : "Signed in — Wake enabled"
                : th ? "ปลดล็อกสิทธิ์ปลุกเซิร์ฟแล้ว" : "Friend Wake unlocked"}
            </span>
          </div>
        ) : null}

        {message ? (
          <div
            className={cn(
              "mt-4 rounded-2xl border px-4 py-3 text-xs font-medium",
              message.type === "error"
                ? "border-rose-500/40 bg-rose-500/12 text-rose-700 dark:text-rose-300"
                : "border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
            )}
          >
            {message.text}
          </div>
        ) : null}

        {/* Server Cards */}
        {loading ? (
          <div className="mt-6 grid gap-4 md:grid-cols-2">
            <div className="h-56 animate-pulse rounded-3xl bg-slate-200/50 dark:bg-slate-800/40" />
            <div className="h-56 animate-pulse rounded-3xl bg-slate-200/50 dark:bg-slate-800/40" />
          </div>
        ) : servers.length === 0 ? (
          <div className="bento-card mt-6 rounded-3xl p-10 text-center">
            <p className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              {t("status.empty")}
            </p>
            <p className="mt-1 text-sm text-slate-500">
              {th
                ? "ให้หัวหน้าบ้านสร้างเซิร์ฟเวอร์เกมในหน้า /servers"
                : "Ask the host to set up a game server in /servers."}
            </p>
          </div>
        ) : (
          <div className="mt-6 grid gap-4 md:grid-cols-2">
            {servers.map((s) => {
              const online = s.status === "online";
              const booting = s.status === "booting";
              const addr = getAddress(s);
              const steamConnectUrl = s.steamConnectUrls?.[networkMode] ?? null;
              const isCoreKeeper =
                s.catalogId === "core-keeper" ||
                s.catalogName.toLowerCase().includes("core keeper");
              const remainingSec =
                typeof s.autoSleepRemainingSec === "number"
                  ? Math.max(0, s.autoSleepRemainingSec - elapsedSec)
                  : null;

              return (
                <article key={s.id} className="bento-card flex flex-col rounded-3xl p-5 shadow-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase",
                          online
                            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                            : booting
                              ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                              : "bg-slate-200/80 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                        )}
                      >
                        <span
                          className={cn(
                            "h-2 w-2 rounded-full",
                            online ? "bg-emerald-500" : booting ? "animate-pulse bg-amber-500" : "bg-slate-400"
                          )}
                        />
                        {online ? t("status.online") : booting ? t("status.booting") : t("status.offline")}
                      </span>
                      <h2 className="mt-2 font-display text-2xl font-bold text-slate-900 dark:text-white">
                        {s.name}
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {s.catalogName} · {s.flavor} {s.version}
                      </p>
                    </div>

                    <div className="flex items-center gap-1 rounded-xl bg-slate-100/90 px-2.5 py-1.5 font-mono text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                      <Users className="h-3.5 w-3.5" />
                      <span>
                        {s.playerCount}/{s.maxPlayers}
                      </span>
                    </div>
                  </div>

                  {s.motd ? (
                    <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">{s.motd}</p>
                  ) : null}

                  {/* Live Core Keeper Session / Game ID (direct from game-dock overview cache!) */}
                  {(isCoreKeeper || s.gameId) && (online || booting) ? (
                    <div className="mt-4 flex items-center justify-between gap-2 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3">
                      <div className="min-w-0">
                        <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                          {t("status.game_id")}
                        </div>
                        {s.gameId ? (
                          <div className="truncate font-mono text-base font-bold text-slate-900 dark:text-white">
                            {s.gameId}
                          </div>
                        ) : (
                          <div className="mt-1 text-xs font-mono text-emerald-700/80 dark:text-emerald-300/80">
                            {th ? "กำลังรอ Game ID จาก log..." : "Waiting for Game ID from logs..."}
                          </div>
                        )}
                      </div>
                      {s.gameId ? (
                        <button
                          type="button"
                          onClick={() => copyText(`gid-${s.id}`, s.gameId!)}
                          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950 transition hover:bg-emerald-400"
                        >
                          {copiedId === `gid-${s.id}` ? (
                            <>
                              <Check className="h-3.5 w-3.5" />
                              <span>{t("status.copied")}</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" />
                              <span>{t("status.copy_id")}</span>
                            </>
                          )}
                        </button>
                      ) : null}
                    </div>
                  ) : null}

                  {/* Copyable Address */}
                  <div className="mt-4 flex items-center justify-between gap-2 rounded-2xl border border-slate-200/80 bg-slate-50/90 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/70">
                    <div className="min-w-0 truncate font-mono text-sm font-bold text-slate-900 dark:text-white">
                      {addr}
                    </div>
                    <button
                      type="button"
                      onClick={() => copyText(s.id, addr)}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-xs hover:text-indigo-600 dark:bg-slate-800 dark:text-slate-200"
                    >
                      {copiedId === s.id ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-500" />
                          <span>{t("status.copied")}</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          <span>{t("status.copy_ip")}</span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Mod Sync / Join Pack */}
                  {(s.joinPackUrl || s.mods.length > 0) ? (
                    <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                      {s.joinPackUrl ? (
                        <a
                          href={s.joinPackUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-500/35 bg-indigo-500/10 px-3 py-1.5 font-semibold text-indigo-700 hover:bg-indigo-500/20 dark:text-indigo-300"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>{th ? "ดาวน์โหลดม็อด" : "Get Mod Pack"}</span>
                        </a>
                      ) : null}
                      {s.mods.length > 0 ? (
                        <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                          <Package className="h-3.5 w-3.5" />
                          {th ? `${s.mods.length} ม็อด` : `${s.mods.length} mod(s)`}
                        </span>
                      ) : null}
                    </div>
                  ) : null}

                  {/* Primary Action Row */}
                  <div className="mt-auto flex flex-wrap items-center gap-2 pt-4">
                    {!online && !booting ? (
                      <button
                        type="button"
                        disabled={!canWake || wakingId === s.id}
                        onClick={() => handleWake(s)}
                        className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {wakingId === s.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Play className="h-4 w-4" />
                        )}
                        <span>
                          {wakingId === s.id
                            ? t("status.waking")
                            : canWake
                              ? t("status.wake")
                              : t("status.unlock_to_wake")}
                        </span>
                      </button>
                    ) : online && steamConnectUrl ? (
                      <a
                        href={steamConnectUrl}
                        className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-emerald-400"
                      >
                        <Play className="h-4 w-4" />
                        <span>{t("status.join_steam")}</span>
                      </a>
                    ) : booting ? (
                      <div className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/12 px-4 py-2.5 text-xs font-semibold text-amber-700 dark:text-amber-300">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>
                          {th ? "กำลังรอพอร์ตเกม (รีเฟรชทุก 5 วิ)..." : "Waiting for game port (auto-refresh 5s)..."}
                        </span>
                      </div>
                    ) : null}

                    <button
                      type="button"
                      onClick={() => copyText(`guide-${s.id}`, buildJoinGuide(s))}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white/80 px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-200"
                    >
                      {copiedId === `guide-${s.id}` ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-500" />
                          <span>{t("status.copied_guide")}</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          <span>{t("status.copy_guide")}</span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Auto-sleep status & countdown */}
                  <div className="mt-2.5 flex items-center gap-1.5 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                    <Clock className="h-3 w-3 shrink-0" />
                    {s.pinAwake ? (
                      <span className="text-indigo-500 dark:text-indigo-300">
                        {t("status.pinned_awake")}
                      </span>
                    ) : online && s.playerCount === 0 && remainingSec !== null ? (
                      <span className="text-amber-600 dark:text-amber-300">
                        {th
                          ? `จะหลับอัตโนมัติใน ${formatCountdown(remainingSec, true)}`
                          : `Auto-sleep in ${formatCountdown(remainingSec, false)}`}
                      </span>
                    ) : (
                      <span>
                        {th
                          ? `หลับอัตโนมัติเมื่อไม่มีคนเล่น ${s.idleTimeoutMinutes} นาที`
                          : `Auto-sleeps after ${s.idleTimeoutMinutes}m empty`}
                      </span>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
