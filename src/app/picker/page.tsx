"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  CheckCircle2,
  Dices,
  ExternalLink,
  History,
  Play,
  Radio,
  RotateCcw,
  Server,
  Share2,
  Sparkles,
  Search,
  Users,
  X,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { MeshGradientBackdrop } from "@/components/visuals/MeshGradientBackdrop";
import { AnimatedSvgWave } from "@/components/visuals/AnimatedSvgWave";
import { SpinWheel, type WheelGame } from "@/components/SpinWheel";
import { GameHeaderImg } from "@/components/ui/GameHeaderImg";
import { RemotePlayBadge } from "@/components/ui/RemotePlayBadge";
import { cn } from "@/lib/utils";

interface PickerGame {
  appid: number;
  name: string;
  headerImage: string | null;
  remotePlayTogether: boolean;
  onlineCoop: boolean;
  copyCount: number;
  playtimeMinutes: number;
  reviewPct: number | null;
  notes: string;
  hostableServer?: { catalogId: string } | null;
  activeServer?: { id: string; status: string; hostPort: number } | null;
}

interface HistoryEntry {
  id: number;
  appid: number;
  gameName: string;
  playedAt: number;
  players: string[];
  note: string;
}

export default function PickerPage() {
  const router = useRouter();
  const abortRef = useRef<AbortController | null>(null);
  const [preset, setPreset] = useState<"remote" | "four_player" | "unplayed" | "all">("remote");
  const [cooldown, setCooldown] = useState(true);
  const [candidates, setCandidates] = useState<PickerGame[]>([]);
  const [shortlist, setShortlist] = useState<PickerGame[]>([]);
  const [winner, setWinner] = useState<PickerGame | null>(null);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [creatingRoom, setCreatingRoom] = useState(false);
  const { lang } = useI18n();
  const isTh = lang === "th";
  const [searchQuery, setSearchQuery] = useState("");
  const [loggingPlay, setLoggingPlay] = useState(false);

  const loadData = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const params = new URLSearchParams();
    if (preset === "remote") params.set("mode", "remote_play");
    if (preset === "four_player") params.set("squadSize", "4");
    if (preset === "unplayed") params.set("unplayedOnly", "true");
    if (cooldown) params.set("cooldownSessions", "2");
    params.set("sort", "review_desc");

    try {
      const [gamesRes, histRes] = await Promise.all([
        fetch(`/api/games?${params.toString()}`, { signal: controller.signal }),
        fetch("/api/history", { signal: controller.signal }),
      ]);
      const gamesData = await gamesRes.json();
      const histData = await histRes.json();

      const list: PickerGame[] = gamesData.games || [];
      setCandidates(list);
      setShortlist(list.slice(0, 6));
      setHistory(histData.history || []);
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        setCandidates([]);
      }
    }
  }, [preset, cooldown]);

  useEffect(() => {
    loadData();
    return () => {
      abortRef.current?.abort();
    };
  }, [loadData]);

  const toggleShortlist = (game: PickerGame) => {
    setShortlist((prev) =>
      prev.some((g) => g.appid === game.appid)
        ? prev.filter((g) => g.appid !== game.appid)
        : prev.length < 8
          ? [...prev, game]
          : prev
    );
  };

  const handleCreateVoteRoom = async () => {
    if (shortlist.length < 2) return;
    setCreatingRoom(true);
    try {
      const res = await fetch("/api/vote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create",
          title:
            preset === "remote"
              ? "Remote Play Night Vote"
              : preset === "four_player"
                ? "4-Player Co-op Night Vote"
                : "Tonight's Co-op Vote",
          appids: shortlist.map((g) => g.appid),
        }),
      });
      const data = await res.json();
      if (data.code) {
        router.push(`/vote/${data.code}`);
      }
    } finally {
      setCreatingRoom(false);
    }
  };

  const handleLogWinnerPlayed = async () => {
    if (!winner) return;
    setLoggingPlay(true);
    try {
      await fetch("/api/history", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          appid: winner.appid,
          players: ["Squad"],
          note: "Picked via Tonight's Wheel",
        }),
      });
      await loadData();
    } finally {
      setLoggingPlay(false);
    }
  };

  return (
    <div className="min-h-screen pb-24">
      <section className="relative overflow-hidden border-b border-slate-200/60 pt-10 pb-20 dark:border-slate-800/60">
        <MeshGradientBackdrop intensity="subtle" />
        <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="inline-flex items-center gap-2 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-1 font-mono text-xs font-semibold text-indigo-700 dark:text-indigo-300">
            <Dices className="h-3.5 w-3.5" />
            <span>GSAP Roulette · Repeat Cooldown · Squad Vote</span>
          </div>
          <h1 className="mt-3 font-display text-3xl font-bold text-slate-900 dark:text-white sm:text-4xl">
            {isTh ? "สุ่มเกมคืนนี้ (Tonight's Picker)" : "Tonight's Picker"}
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-600 dark:text-slate-300">
            {isTh ? "เลือก preset, ค้นหาและจัดรายชื่อเกม 3–8 เกมลงวงล้อ หมุนสุ่ม หรือเปิดห้องโหวตให้เพื่อน" : "Pick a preset, search and tweak your 3–8 game shortlist, spin the GSAP wheel, or open a shareable Squad Vote Room."}
          </p>

          {/* Presets */}
          <div className="mt-6 flex flex-wrap items-center gap-2.5">
            {[
              { id: "remote", label: "Remote Play Night", icon: Radio },
              { id: "four_player", label: "4-Player Online Co-op", icon: Users },
              { id: "unplayed", label: "Unplayed Gems", icon: Sparkles },
              { id: "all", label: "Full Library", icon: Dices },
            ].map((p) => {
              const Icon = p.icon;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() =>
                    setPreset(p.id as "remote" | "four_player" | "unplayed" | "all")
                  }
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition",
                    preset === p.id
                      ? "border-indigo-500 bg-indigo-600 text-white shadow-sm"
                      : "border-slate-200/90 bg-white/80 text-slate-700 hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-200"
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{p.label}</span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setCooldown((v) => !v)}
              className={cn(
                "ml-auto inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition",
                cooldown
                  ? "border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                  : "border-slate-200 bg-white/70 text-slate-500 dark:border-slate-700 dark:bg-slate-900/60"
              )}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>
                Repeat Cooldown (Last 2 Nights): {cooldown ? "ON" : "OFF"}
              </span>
            </button>
          </div>
        </div>
        <AnimatedSvgWave className="absolute right-0 bottom-0 left-0 z-20" />
      </section>

      <section className="mx-auto mt-6 grid max-w-7xl gap-6 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
        {/* Left: GSAP Spin Wheel + Winner Card */}
        <div className="space-y-6 lg:col-span-6">
          <div className="bento-card rounded-3xl p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Roulette Shortlist ({shortlist.length} games)
              </h2>
              <button
                type="button"
                disabled={shortlist.length < 2 || creatingRoom}
                onClick={handleCreateVoteRoom}
                className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-500/35 bg-indigo-500/10 px-3 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-600 hover:text-white disabled:opacity-50 dark:text-indigo-300"
              >
                <Share2 className="h-3.5 w-3.5" />
                <span>
                  {creatingRoom ? "Creating..." : "Open Squad Vote Room"}
                </span>
              </button>
            </div>

            <SpinWheel
              games={shortlist as WheelGame[]}
              onWinner={(g) => {
                const full = shortlist.find((x) => x.appid === g.appid) || null;
                setWinner(full);
              }}
            />
          </div>

          {/* Winner Banner */}
          {winner ? (
            <div className="bento-card overflow-hidden rounded-3xl border-emerald-500/40 shadow-lg">
              <div className="aspect-[460/215] w-full overflow-hidden bg-slate-900">
                <GameHeaderImg src={winner.headerImage} alt={winner.name} />
              </div>
              <div className="p-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold uppercase tracking-wider text-emerald-500">
                    Tonight&apos;s Winner
                  </span>
                  {winner.remotePlayTogether ? <RemotePlayBadge compact /> : null}
                </div>
                <h3 className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-white">
                  {winner.name}
                </h3>
                {winner.notes ? (
                  <div className="mt-3 rounded-xl bg-slate-100/90 p-3 font-mono text-xs text-slate-700 dark:bg-slate-800/80 dark:text-slate-200">
                    {winner.notes}
                  </div>
                ) : null}
                <div className="mt-4 flex flex-wrap gap-2.5">
                  <a
                    href={`steam://run/${winner.appid}`}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-emerald-400"
                  >
                    <Play className="h-4 w-4" />
                    <span>Launch in Steam</span>
                  </a>
                  {winner.activeServer || winner.hostableServer ? (
                    <Link
                      href={
                        winner.activeServer
                          ? "/servers"
                          : `/servers?create=${winner.hostableServer?.catalogId}`
                      }
                      className="inline-flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/15 px-4 py-2.5 text-sm font-semibold text-amber-800 transition hover:bg-amber-500/25 dark:text-amber-300"
                    >
                      <Server className="h-4 w-4" />
                      <span>
                        {winner.activeServer
                          ? winner.activeServer.status === "online"
                            ? `Server Online :${winner.activeServer.hostPort}`
                            : "Wake Server"
                          : "Host Server"}
                      </span>
                    </Link>
                  ) : null}
                  <button
                    type="button"
                    disabled={loggingPlay}
                    onClick={handleLogWinnerPlayed}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  >
                    <CheckCircle2 className="h-4 w-4 text-indigo-500" />
                    <span>{loggingPlay ? "Logging..." : "Log Tonight's Play"}</span>
                  </button>
                  <Link
                    href={`/games/${winner.appid}`}
                    className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-semibold text-slate-500 hover:text-indigo-500"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>Notes &amp; Details</span>
                  </Link>
                </div>
              </div>
            </div>
          ) : null}
        </div>

        {/* Right: Shortlist Selector + Play History */}
        <div className="space-y-6 lg:col-span-6">
          <div className="bento-card rounded-3xl p-5">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              {isTh
                ? `เลือกเกมใส่วงล้อ (${shortlist.length}/8)`
                : `Select Games for Shortlist (${shortlist.length}/8)`}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {isTh
                ? "ค้นหาหรือคลิกเกมเพื่อเพิ่ม/เอาออกจากวงล้อและห้องโหวตคืนนี้ (สูงสุด 8 เกม)"
                : "Search or click any game to add/remove it from tonight's wheel & vote room (max 8)."}
            </p>
            <div className="relative mt-3">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={isTh ? "ค้นหาชื่อเกม หรือ AppID..." : "Search game name or AppID..."}
                className="w-full rounded-xl border border-slate-200 bg-white/90 py-2 pr-8 pl-9 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900/80 dark:text-white"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Clear search"
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </div>
            <div className="mt-3 grid max-h-80 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
              {candidates
                .filter((g) => {
                  const q = searchQuery.trim().toLowerCase();
                  if (!q) return true;
                  return g.name.toLowerCase().includes(q) || String(g.appid).includes(q);
                })
                .map((g) => {
                const selected = shortlist.some((x) => x.appid === g.appid);
                return (
                  <button
                    key={g.appid}
                    type="button"
                    onClick={() => toggleShortlist(g)}
                    className={cn(
                      "flex items-center justify-between gap-2 rounded-xl border p-2.5 text-left transition",
                      selected
                        ? "border-indigo-500 bg-indigo-500/12 text-slate-900 dark:text-white"
                        : "border-slate-200/80 bg-white/60 text-slate-600 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-300"
                    )}
                  >
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold">
                        {g.name}
                      </div>
                      <div className="mt-0.5 font-mono text-[10px] text-slate-500">
                        {g.copyCount}x {g.remotePlayTogether ? "· Remote Play" : ""}
                      </div>
                    </div>
                    <span
                      className={cn(
                        "h-4 w-4 shrink-0 rounded-full border",
                        selected
                          ? "border-indigo-500 bg-indigo-500"
                          : "border-slate-400"
                      )}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Play History */}
          <div className="bento-card rounded-3xl p-5">
            <div className="flex items-center gap-2 font-display text-base font-bold text-slate-900 dark:text-white">
              <History className="h-4 w-4 text-indigo-500" />
              <span>Recent Co-op Nights</span>
            </div>
            {history.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                No nights logged yet. Spin the wheel and click &quot;Log Tonight&apos;s Play&quot;
                to activate repeat cooldown.
              </p>
            ) : (
              <ul className="mt-3 space-y-2">
                {history.slice(0, 6).map((h) => (
                  <li
                    key={h.id}
                    className="flex items-center justify-between rounded-xl border border-slate-200/70 bg-white/60 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-900/60"
                  >
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {h.gameName}
                    </span>
                    <span className="font-mono text-[11px] text-slate-500">
                      {new Date(h.playedAt).toLocaleDateString()}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
