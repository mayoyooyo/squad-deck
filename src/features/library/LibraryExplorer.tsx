"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  Filter,
  LayoutGrid,
  List,
  Play,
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
  const [viewMode, setViewMode] = useState<"grid" | "table">("grid");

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
                <span>Steam Family · Remote Play Together · Squad Engine</span>
              </div>

              <h1
                className="animate-fade-up mt-4 font-display text-4xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-5xl lg:leading-[1.06]"
                style={{ animationDelay: "60ms" }}
              >
                Pick tonight&apos;s{" "}
                <span className="bg-gradient-to-r from-indigo-500 via-sky-500 to-emerald-500 bg-clip-text text-transparent">
                  co-op obsession
                </span>{" "}
                in seconds.
              </h1>

              <p
                className="animate-fade-up mt-3 max-w-xl text-base leading-relaxed text-slate-600 dark:text-slate-300"
                style={{ animationDelay: "120ms" }}
              >
                Unify owned and Steam Family shared titles, spotlight 1-copy{" "}
                <strong className="font-semibold text-emerald-600 dark:text-emerald-400">
                  Remote Play Together
                </strong>{" "}
                gems, or spin the wheel with friends.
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
                      ? "Showing Remote Play Ready"
                      : "1-Click Remote Play Ready"}
                  </span>
                </button>

                <Link
                  href="/free"
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-300/80 bg-white/60 px-4 py-2.5 text-sm font-semibold text-slate-700 backdrop-blur-md transition hover:border-emerald-400/70 hover:text-emerald-600 dark:border-slate-700/70 dark:bg-slate-900/50 dark:text-slate-300"
                >
                  <span>Free Games</span>
                </Link>
              </div>
            </div>

            <div className="lg:col-span-5">
              <MouseParallaxLayer depth={18} className="animate-fade-up">
                <div className="grid grid-cols-2 gap-3.5">
                  <div className="bento-card rounded-2xl p-4 shadow-sm">
                    <div className="font-mono text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Family Library
                    </div>
                    <div className="mt-1.5 font-display text-3xl font-bold text-slate-900 dark:text-white">
                      {stats.totalLibrary}
                    </div>
                    <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {stats.familySharedCount} shared from family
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
                        1 copy plays all night
                      </div>
                    </div>
                  </MouseParallaxLayer>

                  <div className="bento-card col-span-2 rounded-2xl p-4 shadow-sm">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="font-mono text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          Smart Squad Readiness
                        </div>
                        <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                          <span className="font-semibold text-indigo-600 dark:text-indigo-300">
                            {stats.onlineCoopCount} Online Co-op
                          </span>{" "}
                          ·{" "}
                          <button
                            type="button"
                            onClick={() => setHostableOnly((v) => !v)}
                            className="font-semibold text-amber-600 hover:underline dark:text-amber-300"
                          >
                            {stats.hostableCount ?? 0} Self-Hostable
                          </button>
                        </p>
                      </div>
                      <Link
                        href="/settings"
                        className="shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                      >
                        Sync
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
                    Enrichment Queue: {enrichProgress.done} / {enrichProgress.total} enriched
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Fetching Store categories (Remote Play Together) and community tags politely.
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
                  <span>{autoEnriching ? "Stop Auto-Enrich" : "Auto-Enrich All"}</span>
                </button>
                <button
                  type="button"
                  disabled={enriching}
                  onClick={handleEnrichBatch}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-50"
                >
                  <RefreshCw className={cn("h-3.5 w-3.5", enriching && "animate-spin")} />
                  <span>{enriching ? "Enriching..." : "Enrich Next 5"}</span>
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
              Your Squad Deck library is ready to sync
            </h2>
            <p className="mx-auto mt-2 max-w-lg text-sm text-slate-600 dark:text-slate-300">
              Connect your Steam Family library via <code className="font-mono">webapi_token</code>,
              merge friends&apos; public SteamID64s, import JSON/CSV, or load the demo library.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                disabled={seedingDemo}
                onClick={handleLoadDemo}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-500 disabled:opacity-60"
              >
                <Sparkles className="h-4 w-4" />
                <span>{seedingDemo ? "Loading Demo..." : "Load Demo Steam Family Library"}</span>
              </button>
              <Link
                href="/settings"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-800 transition hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                <span>Connect Real Steam Account</span>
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
                    placeholder="Search title, tags, genres, server notes..."
                    className="w-full rounded-xl border border-slate-200/90 bg-white/90 py-2.5 pr-3.5 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700/70 dark:bg-slate-900/80 dark:text-slate-100"
                  />
                </div>
                <div className="md:col-span-2">
                  <CustomSelect
                    ariaLabel="Playable by squad size tonight"
                    value={squadSize}
                    onChange={setSquadSize}
                    options={[
                      { value: "0", label: "Any Players" },
                      { value: "2", label: "For 2 Players" },
                      { value: "3", label: "For 3 Players" },
                      { value: "4", label: "For 4 Players" },
                      { value: "5", label: "For 5 Players" },
                      { value: "6", label: "For 6 Players" },
                      { value: "8", label: "For 8 Players" },
                      { value: "10", label: "For 10+ Players" },
                    ]}
                    className="w-full"
                  />
                </div>
                {accounts.length > 0 ? (
                  <div className="md:col-span-2">
                    <CustomSelect
                      ariaLabel="Filter by game owner"
                      value={ownerFilter}
                      onChange={setOwnerFilter}
                      options={[
                        { value: "all", label: "All Owners" },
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
                    ariaLabel="Co-op mode filter"
                    value={mode}
                    onChange={setMode}
                    options={[
                      { value: "all", label: "All Modes" },
                      { value: "remote_play", label: "Remote Play" },
                      { value: "online_coop", label: "Online Co-op" },
                      { value: "local_coop", label: "Split Screen" },
                      { value: "single", label: "Single-player" },
                    ]}
                    className="w-full"
                  />
                </div>
                <div className="md:col-span-2">
                  <CustomSelect
                    ariaLabel="Sort games"
                    value={sort}
                    onChange={setSort}
                    options={[
                      ...(includeTags.length > 0
                        ? [{ value: "relevance", label: "Tag Relevance" }]
                        : []),
                      { value: "review_desc", label: "Highest Reviews" },
                      { value: "name_asc", label: "Name (A–Z)" },
                      { value: "name_desc", label: "Name (Z–A)" },
                      { value: "copies_desc", label: "Copy Count (High→Low)" },
                      { value: "most_played", label: "Most Played" },
                      { value: "least_played", label: "Least Played / Backlog" },
                      { value: "release_desc", label: "Newest Release" },
                      { value: "recently_acquired", label: "Recently Acquired" },
                      { value: "session_asc", label: "Quickest Session" },
                    ]}
                    className="w-full"
                  />
                </div>
              </div>

              <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/70 pt-3.5 dark:border-slate-800/70">
                <div className="flex flex-wrap items-center gap-2">
                  <CustomSelect
                    ariaLabel="Source filter"
                    value={source}
                    onChange={setSource}
                    options={[
                      { value: "all", label: "All Sources" },
                      { value: "own", label: "Owned by Me" },
                      { value: "family", label: "Family Shared" },
                    ]}
                    className="w-36"
                  />
                  <CustomSelect
                    ariaLabel="Session length filter"
                    value={sessionLength}
                    onChange={setSessionLength}
                    options={[
                      { value: "all", label: "Any Session" },
                      { value: "quick", label: "Quick (<1h)" },
                      { value: "medium", label: "Medium (1–3h)" },
                      { value: "deep", label: "Deep / Campaign" },
                    ]}
                    className="w-36"
                  />
                  <CustomSelect
                    ariaLabel="Platform filter"
                    value={platform}
                    onChange={setPlatform}
                    options={[
                      { value: "all", label: "Any OS" },
                      { value: "windows", label: "Windows" },
                      { value: "mac", label: "macOS" },
                      { value: "linux", label: "Linux" },
                    ]}
                    className="w-28"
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
                    Unplayed Only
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
                    Self-Hostable ({stats.hostableCount ?? 0})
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
                    Hide Free-to-Play
                  </button>

                  {hasActiveFilters ? (
                    <button
                      type="button"
                      onClick={clearFilters}
                      className="inline-flex items-center gap-1 rounded-xl px-2.5 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-500/10 dark:text-rose-400"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>Reset</span>
                    </button>
                  ) : null}
                </div>

                <div className="flex items-center gap-1 rounded-xl border border-slate-200/80 bg-slate-100/70 p-1 dark:border-slate-800 dark:bg-slate-900/70">
                  <button
                    type="button"
                    onClick={() => setViewMode("grid")}
                    aria-label="Grid view"
                    className={cn(
                      "rounded-lg p-1.5 transition",
                      viewMode === "grid"
                        ? "bg-white text-indigo-600 shadow-xs dark:bg-slate-800 dark:text-indigo-300"
                        : "text-slate-500 dark:text-slate-400"
                    )}
                  >
                    <LayoutGrid className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("table")}
                    aria-label="Table view"
                    className={cn(
                      "rounded-lg p-1.5 transition",
                      viewMode === "table"
                        ? "bg-white text-indigo-600 shadow-xs dark:bg-slate-800 dark:text-indigo-300"
                        : "text-slate-500 dark:text-slate-400"
                    )}
                  >
                    <List className="h-4 w-4" />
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
                Showing{" "}
                <strong className="font-semibold text-slate-900 dark:text-white">
                  {games.length}
                </strong>{" "}
                of{" "}
                <strong className="font-semibold text-slate-900 dark:text-white">
                  {stats.filteredCount}
                </strong>{" "}
                matching games
                {stats.filteredCount !== stats.totalLibrary
                  ? ` (${stats.totalLibrary} total)`
                  : ""}
                {Number(squadSize) > 0 ? ` playable by ${squadSize} players tonight` : ""}
              </span>
            </div>

            {loading ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-72 animate-pulse rounded-2xl border border-slate-200/70 bg-slate-200/50 dark:border-slate-800 dark:bg-slate-800/40"
                  />
                ))}
              </div>
            ) : games.length === 0 ? (
              <div className="bento-card rounded-3xl p-10 text-center">
                <p className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  No games match these filters
                </p>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  Try relaxing squad size, switching tag mode to OR, or removing an excluded tag.
                </p>
                <button
                  type="button"
                  onClick={clearFilters}
                  className="mt-4 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
                >
                  Reset All Filters
                </button>
              </div>
            ) : viewMode === "grid" ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {games.map((game) => (
                  <LibraryCard key={game.appid} game={game} onTagClick={toggleIncludeTag} />
                ))}
              </div>
            ) : (
              <LibraryTable games={games} />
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
                    ? "Loading more..."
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
