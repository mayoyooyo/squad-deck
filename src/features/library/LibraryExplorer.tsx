"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  Filter,
  LayoutGrid,
  List,
  Radio,
  RefreshCw,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { MeshGradientBackdrop } from "@/components/visuals/MeshGradientBackdrop";
import { MouseParallaxLayer } from "@/components/visuals/MouseParallaxLayer";
import { AnimatedSvgWave } from "@/components/visuals/AnimatedSvgWave";
import { CustomSelect } from "@/components/ui/CustomSelect";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { LibraryCard } from "./LibraryCard";
import { LibraryTable } from "./LibraryTable";
import { TagFinderBar } from "./TagFinderBar";
import type {
  EnrichProgress,
  LibraryAccountSummary,
  LibraryGameItem,
  LibraryStats,
  TagCloudItem,
} from "./types";

const HeroThreeCanvas = dynamic(
  () =>
    import("@/components/visuals/HeroThreeCanvas").then((mod) => mod.HeroThreeCanvas),
  { ssr: false }
);

const PAGE_SIZE = 48;

export function LibraryExplorer() {
  const { lang } = useI18n();
  const isTh = lang === "th";

  const abortRef = useRef<AbortController | null>(null);
  const loadMoreAbortRef = useRef<AbortController | null>(null);
  const requestSeqRef = useRef(0);
  const autoEnrichStopRef = useRef(false);

  const [games, setGames] = useState<LibraryGameItem[]>([]);
  const [stats, setStats] = useState<LibraryStats>({
    totalLibrary: 0,
    remotePlayCount: 0,
    onlineCoopCount: 0,
    familySharedCount: 0,
    filteredCount: 0,
  });
  const [enrichProgress, setEnrichProgress] = useState<EnrichProgress>({
    done: 0,
    pending: 0,
    failed: 0,
    total: 0,
  });
  const [tagCloud, setTagCloud] = useState<TagCloudItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [seedingDemo, setSeedingDemo] = useState(false);
  const [enriching, setEnriching] = useState(false);
  const [autoEnriching, setAutoEnriching] = useState(false);

  const [q, setQ] = useState("");
  const [source, setSource] = useState("all");
  const [ownerFilter, setOwnerFilter] = useState("all");
  const [accounts, setAccounts] = useState<LibraryAccountSummary[]>([]);
  const [mode, setMode] = useState("all");
  const [squadSize, setSquadSize] = useState("0");
  const [platform, setPlatform] = useState("all");
  const [sessionLength, setSessionLength] = useState("all");
  const [sort, setSort] = useState("review_desc");
  const [unplayedOnly, setUnplayedOnly] = useState(false);
  const [hideFree, setHideFree] = useState(false);
  const [hostableOnly, setHostableOnly] = useState(false);
  const [includeTags, setIncludeTags] = useState<string[]>([]);
  const [excludeTags, setExcludeTags] = useState<string[]>([]);
  const [tagMode, setTagMode] = useState<"and" | "or">("and");
  const [viewMode, setViewMode] = useState<"grid" | "table">("table");

  const fetchTags = useCallback(async () => {
    try {
      const res = await fetch("/api/tags");
      if (!res.ok) return;
      const data = await res.json();
      setTagCloud(data.tags || []);
    } catch {
      // ignore transient errors
    }
  }, []);

  useEffect(() => {
    fetchTags();
    if (typeof window !== "undefined") {
      const sp = new URLSearchParams(window.location.search);
      const o = sp.get("owner");
      if (o) setOwnerFilter(o);
    }
  }, [fetchTags]);

  const buildFilterParams = useCallback(
    (offset: number) => {
      const params = new URLSearchParams();
      if (q.trim()) params.set("q", q.trim());
      if (source !== "all") params.set("source", source);
      if (ownerFilter !== "all") params.set("owner", ownerFilter);
      if (mode !== "all") params.set("mode", mode);
      if (Number(squadSize) > 0) params.set("squadSize", squadSize);
      if (platform !== "all") params.set("platform", platform);
      if (sessionLength !== "all") params.set("sessionLength", sessionLength);
      if (unplayedOnly) params.set("unplayedOnly", "true");
      if (hideFree) params.set("hideFree", "true");
      if (hostableOnly) params.set("hostableOnly", "true");
      if (includeTags.length > 0) {
        params.set("includeTags", includeTags.join(","));
        params.set("tagMode", tagMode);
      }
      if (excludeTags.length > 0) params.set("excludeTags", excludeTags.join(","));
      params.set("sort", sort);
      params.set("limit", String(PAGE_SIZE));
      params.set("offset", String(offset));
      return params;
    },
    [q, source, ownerFilter, mode, squadSize, platform, sessionLength, unplayedOnly, hideFree, hostableOnly, includeTags, excludeTags, tagMode, sort]
  );

  const fetchLibrary = useCallback(async () => {
    abortRef.current?.abort();
    loadMoreAbortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const seq = ++requestSeqRef.current;
    setLoading(true);
    setLoadingMore(false);
    try {
      const res = await fetch(`/api/games?${buildFilterParams(0).toString()}`, {
        signal: controller.signal,
        cache: "no-store",
      });
      if (!res.ok || seq !== requestSeqRef.current) return;
      const data = await res.json();
      if (seq !== requestSeqRef.current) return;
      setGames(data.games || []);
      setHasMore(Boolean(data.pagination?.hasMore));
      if (data.stats) setStats(data.stats);
      if (Array.isArray(data.accounts)) setAccounts(data.accounts);
      if (data.enrichProgress) setEnrichProgress(data.enrichProgress);
    } catch (err) {
      if ((err as Error).name !== "AbortError" && seq === requestSeqRef.current) {
        setGames([]);
        setHasMore(false);
      }
    } finally {
      if (seq === requestSeqRef.current) setLoading(false);
    }
  }, [buildFilterParams]);

  const loadMoreRef = useRef<HTMLDivElement | null>(null);

  const handleLoadMore = async () => {
    if (loadingMore || !hasMore || loading) return;
    loadMoreAbortRef.current?.abort();
    const controller = new AbortController();
    loadMoreAbortRef.current = controller;
    const seq = requestSeqRef.current;
    setLoadingMore(true);
    try {
      const res = await fetch(`/api/games?${buildFilterParams(games.length).toString()}`, {
        signal: controller.signal,
        cache: "no-store",
      });
      if (!res.ok || seq !== requestSeqRef.current) return;
      const data = await res.json();
      if (seq !== requestSeqRef.current) return;
      setGames((prev) => {
        const seen = new Set(prev.map((g) => g.appid));
        const fresh = (data.games || []).filter((g: LibraryGameItem) => !seen.has(g.appid));
        return [...prev, ...fresh];
      });
      setHasMore(Boolean(data.pagination?.hasMore));
      if (data.stats) setStats(data.stats);
      if (Array.isArray(data.accounts)) setAccounts(data.accounts);
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        // ignore transient error
      }
    } finally {
      if (seq === requestSeqRef.current) setLoadingMore(false);
    }
  };

  useEffect(() => {
    const el = loadMoreRef.current;
    if (!el || !hasMore || loadingMore || loading) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          void handleLoadMore();
        }
      },
      { rootMargin: "320px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  });

  useEffect(() => {
    const timer = setTimeout(fetchLibrary, 120);
    return () => {
      clearTimeout(timer);
      abortRef.current?.abort();
    };
  }, [fetchLibrary]);

  const handleLoadDemo = async () => {
    setSeedingDemo(true);
    try {
      await fetch("/api/steam/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "demo" }),
      });
      await Promise.all([fetchLibrary(), fetchTags()]);
    } finally {
      setSeedingDemo(false);
    }
  };

  const handleEnrichBatch = async () => {
    setEnriching(true);
    try {
      await fetch("/api/enrich", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ batchSize: 5 }),
      });
      await Promise.all([fetchLibrary(), fetchTags()]);
    } finally {
      setEnriching(false);
    }
  };

  const handleAutoEnrichToggle = async () => {
    if (autoEnriching) {
      autoEnrichStopRef.current = true;
      return;
    }
    autoEnrichStopRef.current = false;
    setAutoEnriching(true);
    setEnriching(true);
    try {
      for (let round = 0; round < 200; round++) {
        if (autoEnrichStopRef.current) break;
        const res = await fetch("/api/enrich", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ batchSize: 5 }),
        });
        const data = await res.json().catch(() => ({}));
        await Promise.all([fetchLibrary(), fetchTags()]);
        const remaining = data.progress?.pending ?? 0;
        if (!res.ok || remaining <= 0 || autoEnrichStopRef.current) break;
        await new Promise((resolve) => setTimeout(resolve, 1200));
      }
    } finally {
      setAutoEnriching(false);
      setEnriching(false);
    }
  };

  useEffect(() => {
    return () => {
      autoEnrichStopRef.current = true;
    };
  }, []);

  useEffect(() => {
    if (includeTags.length === 0 && sort === "relevance") {
      setSort("review_desc");
    }
  }, [includeTags.length, sort]);

  const toggleIncludeTag = (name: string) => {
    setExcludeTags((prev) => prev.filter((t) => t !== name));
    setIncludeTags((prev) =>
      prev.includes(name) ? prev.filter((t) => t !== name) : [...prev, name]
    );
  };

  const toggleExcludeTag = (name: string) => {
    setIncludeTags((prev) => prev.filter((t) => t !== name));
    setExcludeTags((prev) =>
      prev.includes(name) ? prev.filter((t) => t !== name) : [...prev, name]
    );
  };

  const clearFilters = () => {
    setQ("");
    setSource("all");
    setOwnerFilter("all");
    if (typeof window !== "undefined" && window.location.search.includes("owner=")) {
      window.history.replaceState(null, "", window.location.pathname);
    }
    setMode("all");
    setSquadSize("0");
    setPlatform("all");
    setSessionLength("all");
    setUnplayedOnly(false);
    setHideFree(false);
    setHostableOnly(false);
    setIncludeTags([]);
    setExcludeTags([]);
  };

  const hasActiveFilters =
    q.trim() !== "" ||
    source !== "all" ||
    ownerFilter !== "all" ||
    mode !== "all" ||
    squadSize !== "0" ||
    platform !== "all" ||
    sessionLength !== "all" ||
    unplayedOnly ||
    hideFree ||
    hostableOnly ||
    includeTags.length > 0 ||
    excludeTags.length > 0;

  return (
    <div className="min-h-screen pb-24">
      <section className="relative overflow-hidden border-b border-slate-200/60 pt-8 pb-16 dark:border-slate-800/60 sm:pt-12 sm:pb-20">
        <MeshGradientBackdrop intensity="hero" />
        <HeroThreeCanvas />

        <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid items-center gap-8 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <div className="animate-fade-up inline-flex items-center gap-2 rounded-full border border-indigo-500/25 bg-indigo-500/10 px-3.5 py-1.5 font-mono text-xs font-medium text-indigo-700 dark:border-indigo-400/30 dark:bg-indigo-400/12 dark:text-indigo-300">
                <Sparkles className="h-3.5 w-3.5" />
                <span>
                  {isTh
                    ? "Steam Family · Remote Play Together · ศูนย์รวมเกมกลุ่ม"
                    : "Steam Family · Remote Play Together · Squad Engine"}
                </span>
              </div>

              <h1
                className="animate-fade-up mt-4 font-display text-4xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-5xl lg:leading-[1.06]"
                style={{ animationDelay: "60ms" }}
              >
                {isTh ? (
                  <>
                    เลือกเกม{" "}
                    <span className="bg-gradient-to-r from-indigo-500 via-sky-500 to-emerald-500 bg-clip-text text-transparent">
                      co-op คืนนี้
                    </span>{" "}
                    ได้ในไม่กี่วินาที
                  </>
                ) : (
                  <>
                    Pick tonight&apos;s{" "}
                    <span className="bg-gradient-to-r from-indigo-500 via-sky-500 to-emerald-500 bg-clip-text text-transparent">
                      co-op obsession
                    </span>{" "}
                    in seconds.
                  </>
                )}
              </h1>

              <p
                className="animate-fade-up mt-3 max-w-xl text-base leading-relaxed text-slate-600 dark:text-slate-300"
                style={{ animationDelay: "120ms" }}
              >
                {isTh ? (
                  <>
                    รวมเกมของคุณและคลัง Steam Family ไว้ในที่เดียว คัดเกม{" "}
                    <strong className="font-semibold text-emerald-600 dark:text-emerald-400">
                      Remote Play Together
                    </strong>{" "}
                    ที่ใช้เพียง 1 สำเนา พร้อมกดเปิดเล่นหรือโฮสต์เซิร์ฟได้ทันที
                  </>
                ) : (
                  <>
                    Unify owned and Steam Family shared titles, spotlight 1-copy{" "}
                    <strong className="font-semibold text-emerald-600 dark:text-emerald-400">
                      Remote Play Together
                    </strong>{" "}
                    gems, and launch or self-host in one click.
                  </>
                )}
              </p>

              <div
                className="animate-fade-up mt-6 flex flex-wrap items-center gap-3"
                style={{ animationDelay: "180ms" }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setMode((prev) => (prev === "remote_play" ? "all" : "remote_play"));
                    setSquadSize("0");
                  }}
                  className={cn(
                    "inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold shadow-sm transition",
                    mode === "remote_play"
                      ? "bg-emerald-500 text-white shadow-emerald-500/25"
                      : "bg-slate-900 text-white hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
                  )}
                >
                  <Radio className="h-4 w-4" />
                  <span>
                    {mode === "remote_play"
                      ? isTh
                        ? "กำลังกรอง Remote Play"
                        : "Showing Remote Play Ready"
                      : isTh
                        ? "กรองเกม Remote Play ทันที"
                        : "1-Click Remote Play Ready"}
                  </span>
                </button>

                <Link
                  href="/free"
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-300/80 bg-white/60 px-4 py-2.5 text-sm font-semibold text-slate-700 backdrop-blur-md transition hover:border-emerald-400/70 hover:text-emerald-600 dark:border-slate-700/70 dark:bg-slate-900/50 dark:text-slate-300"
                >
                  <span>{isTh ? "เกมฟรี" : "Free Games"}</span>
                </Link>
              </div>
            </div>

            <div className="lg:col-span-5">
              <MouseParallaxLayer depth={18} className="animate-fade-up">
                <div className="grid grid-cols-2 gap-3.5">
                  <div className="bento-card rounded-2xl p-4 shadow-sm">
                    <div className="font-mono text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      {isTh ? "คลังครอบครัว" : "Family Library"}
                    </div>
                    <div className="mt-1.5 font-display text-3xl font-bold text-slate-900 dark:text-white">
                      {stats.totalLibrary}
                    </div>
                    <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {isTh
                        ? `${stats.familySharedCount} เกมแชร์จากครอบครัว`
                        : `${stats.familySharedCount} shared from family`}
                    </div>
                  </div>

                  <MouseParallaxLayer depth={10} invert>
                    <div className="bento-card rounded-2xl border-emerald-500/25 p-4 shadow-sm dark:border-emerald-400/25">
                      <div className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                        <Radio className="h-3.5 w-3.5" />
                        <span>Remote Play</span>
                      </div>
                      <div className="mt-1.5 font-display text-3xl font-bold text-emerald-600 dark:text-emerald-300">
                        {stats.remotePlayCount}
                      </div>
                      <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        {isTh ? "1 สำเนาเล่นได้ทั้งกลุ่ม" : "1 copy plays all night"}
                      </div>
                    </div>
                  </MouseParallaxLayer>

                  <div className="bento-card col-span-2 rounded-2xl p-4 shadow-sm">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="font-mono text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          {isTh ? "ความพร้อมเล่นเป็นทีม" : "Smart Squad Readiness"}
                        </div>
                        <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                          <span className="font-semibold text-indigo-600 dark:text-indigo-300">
                            {isTh
                              ? `${stats.onlineCoopCount} เกม Online Co-op`
                              : `${stats.onlineCoopCount} Online Co-op`}
                          </span>{" "}
                          ·{" "}
                          <button
                            type="button"
                            onClick={() => setHostableOnly((v) => !v)}
                            className="font-semibold text-amber-600 hover:underline dark:text-amber-300"
                          >
                            {isTh
                              ? `${stats.hostableCount ?? 0} เกมโฮสต์เซิร์ฟได้`
                              : `${stats.hostableCount ?? 0} Self-Hostable`}
                          </button>
                        </p>
                      </div>
                      <Link
                        href="/settings"
                        className="shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                      >
                        {isTh ? "ซิงก์" : "Sync"}
                      </Link>
                    </div>
                  </div>
                </div>
              </MouseParallaxLayer>
            </div>
          </div>
        </div>

        <AnimatedSvgWave className="absolute right-0 bottom-0 left-0 z-20" />
      </section>

      <section className="mx-auto mt-6 max-w-7xl px-4 sm:px-6 lg:px-8">
        {enrichProgress.pending > 0 ? (
          <div className="bento-card mb-6 space-y-3 rounded-2xl px-5 py-3.5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <RefreshCw
                  className={cn("h-4 w-4 text-indigo-500", enriching && "animate-spin")}
                />
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    {isTh
                      ? `คิวดึงข้อมูลเกม: ${enrichProgress.done} / ${enrichProgress.total} เกม`
                      : `Enrichment Queue: ${enrichProgress.done} / ${enrichProgress.total} enriched`}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {isTh
                      ? "กำลังดึงหมวดหมู่ Steam Store (Remote Play Together) และแท็กชุมชนอย่างสุภาพ"
                      : "Fetching Store categories (Remote Play Together) and community tags politely."}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={enriching && !autoEnriching}
                  onClick={handleAutoEnrichToggle}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition disabled:opacity-50",
                    autoEnriching
                      ? "border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300"
                      : "border-indigo-500/35 bg-indigo-500/10 text-indigo-700 hover:bg-indigo-500/20 dark:text-indigo-300"
                  )}
                >
                  <span>
                    {autoEnriching
                      ? isTh
                        ? "หยุดดึงอัตโนมัติ"
                        : "Stop Auto-Enrich"
                      : isTh
                        ? "ดึงข้อมูลทั้งหมดอัตโนมัติ"
                        : "Auto-Enrich All"}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={enriching}
                  onClick={handleEnrichBatch}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-50"
                >
                  <RefreshCw className={cn("h-3.5 w-3.5", enriching && "animate-spin")} />
                  <span>
                    {enriching
                      ? isTh
                        ? "กำลังดึงข้อมูล..."
                        : "Enriching..."
                      : isTh
                        ? "ดึง 5 เกมถัดไป"
                        : "Enrich Next 5"}
                  </span>
                </button>
              </div>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-indigo-500 transition-all duration-300"
                style={{
                  width: `${enrichProgress.total > 0 ? Math.min(100, Math.round((enrichProgress.done / enrichProgress.total) * 100)) : 0}%`,
                }}
              />
            </div>
          </div>
        ) : null}

        {!loading && stats.totalLibrary === 0 ? (
          <div className="bento-card rounded-3xl p-10 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-500">
              <Sparkles className="h-7 w-7" />
            </div>
            <h2 className="mt-4 font-display text-2xl font-bold text-slate-900 dark:text-white">
              {isTh
                ? "คลังเกม Squad Deck พร้อมซิงก์แล้ว"
                : "Your Squad Deck library is ready to sync"}
            </h2>
            <p className="mx-auto mt-2 max-w-lg text-sm text-slate-600 dark:text-slate-300">
              {isTh ? (
                <>
                  เชื่อมต่อคลัง Steam Family ผ่าน <code className="font-mono">webapi_token</code>{" "}
                  รวม SteamID64 ของเพื่อน นำเข้า JSON/CSV หรือทดลองโหลดคลังตัวอย่าง
                </>
              ) : (
                <>
                  Connect your Steam Family library via{" "}
                  <code className="font-mono">webapi_token</code>, merge friends&apos; public
                  SteamID64s, import JSON/CSV, or load the demo library.
                </>
              )}
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                disabled={seedingDemo}
                onClick={handleLoadDemo}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-500 disabled:opacity-60"
              >
                <Sparkles className="h-4 w-4" />
                <span>
                  {seedingDemo
                    ? isTh
                      ? "กำลังโหลดคลังตัวอย่าง..."
                      : "Loading Demo..."
                    : isTh
                      ? "โหลดคลังตัวอย่าง Steam Family"
                      : "Load Demo Steam Family Library"}
                </span>
              </button>
              <Link
                href="/settings"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-800 transition hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                <span>
                  {isTh ? "เชื่อมต่อบัญชี Steam จริง" : "Connect Real Steam Account"}
                </span>
              </Link>
            </div>
          </div>
        ) : (
          <>
            <div className="bento-card rounded-3xl p-4 sm:p-5">
              <div className="grid gap-3 md:grid-cols-12">
                <div className="relative md:col-span-4">
                  <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    placeholder={
                      isTh
                        ? "ค้นหาชื่อเกม, แท็ก, แนวเกม, หมายเหตุ..."
                        : "Search title, tags, genres, server notes..."
                    }
                    className="w-full rounded-xl border border-slate-200/90 bg-white/90 py-2.5 pr-3.5 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700/70 dark:bg-slate-900/80 dark:text-slate-100"
                  />
                </div>
                <div className="md:col-span-2">
                  <CustomSelect
                    ariaLabel={isTh ? "จำนวนผู้เล่นที่เล่นได้คืนนี้" : "Playable by squad size tonight"}
                    value={squadSize}
                    onChange={setSquadSize}
                    options={[
                      { value: "0", label: isTh ? "ทุกจำนวนผู้เล่น" : "Any Players" },
                      { value: "2", label: isTh ? "สำหรับ 2 คน" : "For 2 Players" },
                      { value: "3", label: isTh ? "สำหรับ 3 คน" : "For 3 Players" },
                      { value: "4", label: isTh ? "สำหรับ 4 คน" : "For 4 Players" },
                      { value: "5", label: isTh ? "สำหรับ 5 คน" : "For 5 Players" },
                      { value: "6", label: isTh ? "สำหรับ 6 คน" : "For 6 Players" },
                      { value: "8", label: isTh ? "สำหรับ 8 คน" : "For 8 Players" },
                      { value: "10", label: isTh ? "สำหรับ 10+ คน" : "For 10+ Players" },
                    ]}
                    className="w-full"
                  />
                </div>
                {accounts.length > 0 ? (
                  <div className="md:col-span-2">
                    <CustomSelect
                      ariaLabel={isTh ? "กรองตามเจ้าของเกม" : "Filter by game owner"}
                      value={ownerFilter}
                      onChange={setOwnerFilter}
                      options={[
                        { value: "all", label: isTh ? "เจ้าของทุกคน" : "All Owners" },
                        ...accounts.map((acc) => ({
                          value: acc.steamId,
                          label: `${acc.isPrimary ? "★ " : ""}${acc.displayName} (${acc.gameCount})`,
                        })),
                      ]}
                      className="w-full"
                    />
                  </div>
                ) : null}
                <div className="md:col-span-2">
                  <CustomSelect
                    ariaLabel={isTh ? "กรองโหมด Co-op" : "Co-op mode filter"}
                    value={mode}
                    onChange={setMode}
                    options={[
                      { value: "all", label: isTh ? "ทุกโหมด" : "All Modes" },
                      { value: "remote_play", label: "Remote Play" },
                      { value: "online_coop", label: "Online Co-op" },
                      { value: "local_coop", label: isTh ? "แบ่งจอ / Local" : "Split Screen" },
                      { value: "single", label: isTh ? "เล่นคนเดียว" : "Single-player" },
                    ]}
                    className="w-full"
                  />
                </div>
                <div className="md:col-span-2">
                  <CustomSelect
                    ariaLabel={isTh ? "เรียงลำดับเกม" : "Sort games"}
                    value={sort}
                    onChange={setSort}
                    options={[
                      ...(includeTags.length > 0
                        ? [
                            {
                              value: "relevance",
                              label: isTh ? "ตรงแท็กมากสุด" : "Tag Relevance",
                            },
                          ]
                        : []),
                      { value: "review_desc", label: isTh ? "รีวิวสูงสุด" : "Highest Reviews" },
                      { value: "name_asc", label: isTh ? "ชื่อ (A–Z)" : "Name (A–Z)" },
                      { value: "name_desc", label: isTh ? "ชื่อ (Z–A)" : "Name (Z–A)" },
                      {
                        value: "copies_desc",
                        label: isTh ? "จำนวนสำเนา (มาก→น้อย)" : "Copy Count (High→Low)",
                      },
                      { value: "most_played", label: isTh ? "เล่นบ่อยสุด" : "Most Played" },
                      {
                        value: "least_played",
                        label: isTh ? "เล่นน้อยสุด / ดองเกม" : "Least Played / Backlog",
                      },
                      { value: "release_desc", label: isTh ? "วางจำหน่ายล่าสุด" : "Newest Release" },
                      {
                        value: "recently_acquired",
                        label: isTh ? "เพิ่งเพิ่มเข้ามา" : "Recently Acquired",
                      },
                      { value: "session_asc", label: isTh ? "จบไวสุด" : "Quickest Session" },
                    ]}
                    className="w-full"
                  />
                </div>
              </div>

              <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/70 pt-3.5 dark:border-slate-800/70">
                <div className="flex flex-wrap items-center gap-2">
                  <CustomSelect
                    ariaLabel={isTh ? "กรองแหล่งที่มาของเกม" : "Source filter"}
                    value={source}
                    onChange={setSource}
                    options={[
                      { value: "all", label: isTh ? "ทุกแหล่งที่มา" : "All Sources" },
                      { value: "own", label: isTh ? "เป็นเจ้าของเอง" : "Owned by Me" },
                      { value: "family", label: isTh ? "แชร์ในครอบครัว" : "Family Shared" },
                    ]}
                    className="w-36"
                  />
                  <CustomSelect
                    ariaLabel={isTh ? "กรองระยะเวลาต่อรอบ" : "Session length filter"}
                    value={sessionLength}
                    onChange={setSessionLength}
                    options={[
                      { value: "all", label: isTh ? "ทุกระยะเวลา" : "Any Session" },
                      { value: "quick", label: isTh ? "สั้น (<1 ชม.)" : "Quick (<1h)" },
                      { value: "medium", label: isTh ? "กลาง (1–3 ชม.)" : "Medium (1–3h)" },
                      { value: "deep", label: isTh ? "ยาว / แคมเปญ" : "Deep / Campaign" },
                    ]}
                    className="w-36"
                  />
                  <CustomSelect
                    ariaLabel={isTh ? "กรองระบบปฏิบัติการ" : "Platform filter"}
                    value={platform}
                    onChange={setPlatform}
                    options={[
                      { value: "all", label: isTh ? "ทุกระบบ (OS)" : "Any OS" },
                      { value: "windows", label: "Windows" },
                      { value: "mac", label: "macOS" },
                      { value: "linux", label: "Linux" },
                    ]}
                    className="w-32"
                  />

                  <button
                    type="button"
                    onClick={() => setUnplayedOnly((v) => !v)}
                    className={cn(
                      "rounded-xl border px-3 py-2 text-xs font-semibold transition",
                      unplayedOnly
                        ? "border-indigo-500 bg-indigo-500/15 text-indigo-600 dark:text-indigo-300"
                        : "border-slate-200 bg-white/70 text-slate-600 dark:border-slate-700/70 dark:bg-slate-900/60 dark:text-slate-300"
                    )}
                  >
                    {isTh ? "ยังไม่เคยเล่น" : "Unplayed Only"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setHostableOnly((v) => !v)}
                    className={cn(
                      "rounded-xl border px-3 py-2 text-xs font-semibold transition",
                      hostableOnly
                        ? "border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-300"
                        : "border-slate-200 bg-white/70 text-slate-600 dark:border-slate-700/70 dark:bg-slate-900/60 dark:text-slate-300"
                    )}
                  >
                    {isTh
                      ? `โฮสต์เซิร์ฟได้ (${stats.hostableCount ?? 0})`
                      : `Self-Hostable (${stats.hostableCount ?? 0})`}
                  </button>
                  <button
                    type="button"
                    onClick={() => setHideFree((v) => !v)}
                    className={cn(
                      "rounded-xl border px-3 py-2 text-xs font-semibold transition",
                      hideFree
                        ? "border-indigo-500 bg-indigo-500/15 text-indigo-600 dark:text-indigo-300"
                        : "border-slate-200 bg-white/70 text-slate-600 dark:border-slate-700/70 dark:bg-slate-900/60 dark:text-slate-300"
                    )}
                  >
                    {isTh ? "ซ่อนเกมเล่นฟรี" : "Hide Free-to-Play"}
                  </button>

                  {hasActiveFilters ? (
                    <button
                      type="button"
                      onClick={clearFilters}
                      className="inline-flex items-center gap-1 rounded-xl px-2.5 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-500/10 dark:text-rose-400"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>{isTh ? "ล้างตัวกรอง" : "Reset"}</span>
                    </button>
                  ) : null}
                </div>

                <div className="flex items-center gap-1 rounded-xl border border-slate-200/80 bg-slate-100/70 p-1 dark:border-slate-800 dark:bg-slate-900/70">
                  <button
                    type="button"
                    onClick={() => setViewMode("table")}
                    aria-label={isTh ? "มุมมองแถว" : "Row view"}
                    title={isTh ? "มุมมองแถว" : "Row view"}
                    aria-pressed={viewMode === "table"}
                    className={cn(
                      "rounded-lg p-1.5 transition",
                      viewMode === "table"
                        ? "bg-white text-indigo-600 shadow-xs dark:bg-slate-800 dark:text-indigo-300"
                        : "text-slate-500 dark:text-slate-400"
                    )}
                  >
                    <List className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("grid")}
                    aria-label={isTh ? "มุมมองการ์ด" : "Grid view"}
                    title={isTh ? "มุมมองการ์ด" : "Grid view"}
                    aria-pressed={viewMode === "grid"}
                    className={cn(
                      "rounded-lg p-1.5 transition",
                      viewMode === "grid"
                        ? "bg-white text-indigo-600 shadow-xs dark:bg-slate-800 dark:text-indigo-300"
                        : "text-slate-500 dark:text-slate-400"
                    )}
                  >
                    <LayoutGrid className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <TagFinderBar
                tagCloud={tagCloud}
                includeTags={includeTags}
                excludeTags={excludeTags}
                tagMode={tagMode}
                onSetTagMode={setTagMode}
                onToggleInclude={toggleIncludeTag}
                onToggleExclude={toggleExcludeTag}
              />
            </div>

            <div className="mt-6 mb-4 flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
              <Filter className="h-4 w-4 text-indigo-500" />
              <span>
                {isTh ? "แสดง " : "Showing "}
                <strong className="font-semibold text-slate-900 dark:text-white">
                  {games.length}
                </strong>
                {isTh ? " จาก " : " of "}
                <strong className="font-semibold text-slate-900 dark:text-white">
                  {stats.filteredCount}
                </strong>
                {isTh ? " เกมที่ตรงเงื่อนไข" : " matching games"}
                {stats.filteredCount !== stats.totalLibrary
                  ? isTh
                    ? ` (ทั้งหมด ${stats.totalLibrary})`
                    : ` (${stats.totalLibrary} total)`
                  : ""}
                {Number(squadSize) > 0
                  ? isTh
                    ? ` ที่เล่นได้ ${squadSize} คนคืนนี้`
                    : ` playable by ${squadSize} players tonight`
                  : ""}
              </span>
            </div>

            {loading ? (
              viewMode === "table" ? (
                <div className="bento-card overflow-hidden rounded-2xl">
                  <div className="border-b border-slate-200/80 px-4 py-3 dark:border-slate-800">
                    <div className="h-3 w-48 animate-pulse rounded bg-slate-200/70 dark:bg-slate-800/70" />
                  </div>
                  <div className="divide-y divide-slate-200/60 dark:divide-slate-800/70">
                    {Array.from({ length: 8 }).map((_, i) => (
                      <div key={i} className="flex items-center gap-3.5 px-3 py-3 sm:px-4">
                        <div className="h-[43px] w-[92px] shrink-0 animate-pulse rounded-lg bg-slate-200/70 dark:bg-slate-800/60 sm:h-[56px] sm:w-[120px]" />
                        <div className="min-w-0 flex-1 space-y-2">
                          <div className="h-4 w-2/5 max-w-[240px] animate-pulse rounded bg-slate-200/80 dark:bg-slate-800/70" />
                          <div className="flex gap-1.5">
                            <div className="h-4 w-20 animate-pulse rounded-full bg-slate-200/60 dark:bg-slate-800/50" />
                            <div className="h-4 w-16 animate-pulse rounded-md bg-slate-200/60 dark:bg-slate-800/50" />
                            <div className="hidden h-4 w-14 animate-pulse rounded-md bg-slate-200/60 dark:bg-slate-800/50 sm:block" />
                          </div>
                        </div>
                        <div className="hidden h-6 w-14 animate-pulse rounded-full bg-slate-200/60 dark:bg-slate-800/50 sm:block" />
                        <div className="hidden h-8 w-28 animate-pulse rounded bg-slate-200/60 dark:bg-slate-800/50 md:block" />
                        <div className="hidden h-4 w-14 animate-pulse rounded bg-slate-200/60 dark:bg-slate-800/50 lg:block" />
                        <div className="hidden h-4 w-20 animate-pulse rounded bg-slate-200/60 dark:bg-slate-800/50 xl:block" />
                        <div className="h-7 w-10 animate-pulse rounded-lg bg-slate-200/70 dark:bg-slate-800/60 sm:w-20" />
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <div
                      key={i}
                      className="h-72 animate-pulse rounded-2xl border border-slate-200/70 bg-slate-200/50 dark:border-slate-800 dark:bg-slate-800/40"
                    />
                  ))}
                </div>
              )
            ) : games.length === 0 ? (
              <div className="bento-card rounded-3xl p-10 text-center">
                <p className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  {isTh ? "ไม่พบเกมที่ตรงกับตัวกรอง" : "No games match these filters"}
                </p>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  {isTh
                    ? "ลองลดจำนวนผู้เล่น เปลี่ยนโหมดแท็กเป็น OR หรือเอาแท็กที่ยกเว้นออก"
                    : "Try relaxing squad size, switching tag mode to OR, or removing an excluded tag."}
                </p>
                <button
                  type="button"
                  onClick={clearFilters}
                  className="mt-4 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
                >
                  {isTh ? "ล้างตัวกรองทั้งหมด" : "Reset All Filters"}
                </button>
              </div>
            ) : viewMode === "grid" ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {games.map((game) => (
                  <LibraryCard key={game.appid} game={game} onTagClick={toggleIncludeTag} />
                ))}
              </div>
            ) : (
              <LibraryTable games={games} onTagClick={toggleIncludeTag} />
            )}

            {!loading && hasMore ? (
              <div ref={loadMoreRef} className="mt-8 flex justify-center">
                <button
                  type="button"
                  disabled={loadingMore}
                  onClick={handleLoadMore}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-300/90 bg-white/85 px-6 py-2.5 text-sm font-semibold text-slate-800 shadow-xs transition hover:border-indigo-400 hover:text-indigo-600 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900/80 dark:text-slate-100"
                >
                  {loadingMore
                    ? isTh
                      ? "กำลังโหลดเพิ่มเติม..."
                      : "Loading more..."
                    : isTh
                      ? `โหลดเพิ่ม (${games.length} จาก ${stats.filteredCount})`
                      : `Load More (${games.length} of ${stats.filteredCount})`}
                </button>
              </div>
            ) : null}
          </>
        )}
      </section>
    </div>
  );
}
