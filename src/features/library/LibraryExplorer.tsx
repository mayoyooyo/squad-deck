"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import Link from "next/link";
import {
  Check,
  Clock,
  Copy,
  Eye,
  Filter,
  LayoutGrid,
  Link2,
  List,
  Lock,
  LogIn,
  Radio,
  RefreshCw,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { MeshGradientBackdrop } from "@/components/visuals/MeshGradientBackdrop";
import { CustomSelect } from "@/components/ui/CustomSelect";
import { ColorSwipeHeading } from "@/components/motion/ColorSwipeHeading";
import { SpringRollNumber } from "@/components/motion/SpringRollNumber";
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

const PAGE_SIZE = 48;

const EMPTY_STATS: LibraryStats = {
  totalLibrary: 0,
  remotePlayCount: 0,
  onlineCoopCount: 0,
  familySharedCount: 0,
  filteredCount: 0,
};

export function LibraryExplorer() {
  const { user, loading: authLoading } = useAuth();
  const isGuest = Boolean(user?.isGuest);
  const isPending = Boolean(
    user && (user.isPending || (!user.familyId && !user.isGuest))
  );
  const canBrowseLibrary = Boolean(user && !isPending);

  const abortRef = useRef<AbortController | null>(null);
  const loadMoreAbortRef = useRef<AbortController | null>(null);
  const requestSeqRef = useRef(0);
  const autoEnrichStopRef = useRef(false);

  const [games, setGames] = useState<LibraryGameItem[]>([]);
  const [stats, setStats] = useState<LibraryStats>(EMPTY_STATS);
  const [statsLoaded, setStatsLoaded] = useState(false);
  const [tagsLoaded, setTagsLoaded] = useState(false);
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
  const [syncingMe, setSyncingMe] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [copiedSteamId, setCopiedSteamId] = useState(false);

  const handleCopySteamId = async () => {
    if (!user?.steamId) return;
    try {
      await navigator.clipboard.writeText(user.steamId);
      setCopiedSteamId(true);
      setTimeout(() => setCopiedSteamId(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };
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
    if (!canBrowseLibrary) return;
    try {
      const res = await fetch("/api/tags");
      if (!res.ok) return;
      const data = await res.json();
      setTagCloud(data.tags || []);
      setTagsLoaded(true);
    } catch {
      // ignore transient errors
    }
  }, [canBrowseLibrary]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const sp = new URLSearchParams(window.location.search);
      const o = sp.get("owner");
      if (o) setOwnerFilter(o);
    }
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (!canBrowseLibrary) {
      abortRef.current?.abort();
      loadMoreAbortRef.current?.abort();
      setGames([]);
      setAccounts([]);
      setTagCloud([]);
      setStats(EMPTY_STATS);
      setHasMore(false);
      setLoading(false);
      return;
    }
    void fetchTags();
  }, [authLoading, canBrowseLibrary, fetchTags]);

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
    if (authLoading || !canBrowseLibrary) return;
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
      if (data.authRequired || data.waitingForHost) {
        setGames([]);
        setAccounts([]);
        setStats(EMPTY_STATS);
        setHasMore(false);
        return;
      }
      setGames(data.games || []);
      setHasMore(Boolean(data.pagination?.hasMore));
      if (data.stats) {
        setStats(data.stats);
        setStatsLoaded(true);
      }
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
  }, [authLoading, canBrowseLibrary, buildFilterParams]);

  const loadMoreRef = useRef<HTMLDivElement | null>(null);

  const handleLoadMore = async () => {
    if (loadingMore || !hasMore || loading || !canBrowseLibrary) return;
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
    if (!el || !hasMore || loadingMore || loading || !canBrowseLibrary) return;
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
    if (authLoading || !canBrowseLibrary) return;
    const timer = setTimeout(fetchLibrary, 120);
    return () => {
      clearTimeout(timer);
      abortRef.current?.abort();
    };
  }, [authLoading, canBrowseLibrary, fetchLibrary]);

  const handleSyncMyGames = async () => {
    setSyncingMe(true);
    setSyncError(null);
    try {
      const res = await fetch("/api/steam/sync-me", { method: "POST" });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        setSyncError(errData.error || "Could not sync Steam games right now.");
        return;
      }
      await Promise.all([fetchLibrary(), fetchTags()]);
    } catch {
      setSyncError("Network error while syncing Steam games.");
    } finally {
      setSyncingMe(false);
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
    <div className="min-h-[calc(100dvh-4rem)] bg-[#f8f9fb] pb-24 dark:bg-[#0a0b0e]">
      <section className="relative overflow-hidden border-b border-[#e2e5ea] bg-white pt-8 pb-10 dark:border-[#252a34] dark:bg-[#0d0f13] sm:pt-10 sm:pb-12">
        <MeshGradientBackdrop intensity="hero" />

        <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid items-center gap-8 lg:grid-cols-12">
            <div className="min-w-0 lg:col-span-7">
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex h-7 max-w-full items-center gap-2 rounded-md border border-[#e2e5ea] bg-[#f8f9fb] px-2.5 font-mono text-[11px] font-medium leading-none text-[#4b5563] dark:border-[#252a34] dark:bg-[#111318] dark:text-[#9aa3b2]">
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
                  <span className="truncate">Steam Family · Library Hub · Server Deck</span>
                </div>
                {isGuest ? (
                  <span className="inline-flex h-7 items-center gap-1.5 rounded-md border border-[#e2e5ea] bg-[#f3f4f6] px-2.5 font-mono text-[11px] font-medium leading-none text-[#4b5563] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2]">
                    <Eye className="h-3 w-3 shrink-0" />
                    <span>Guest · Read-Only</span>
                  </span>
                ) : null}
              </div>

              <ColorSwipeHeading
                as="h1"
                accent="cobalt"
                className="mt-4 text-3xl font-semibold tracking-tight text-[#0f1115] dark:text-[#f0f2f5] sm:text-4xl lg:text-[42px] lg:leading-[1.1]"
              >
                All your family games &amp; servers, in one deck.
              </ColorSwipeHeading>

              <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#4b5563] dark:text-[#9aa3b2] sm:text-[15px]">
                Browse owned and Steam Family shared games, check who owns what,
                track Steam deals, and spin up dedicated game servers anytime.
              </p>

              <div className="mt-6 flex flex-wrap items-center gap-2.5">
                {canBrowseLibrary ? (
                  <button
                    type="button"
                    onClick={() => {
                      setMode((prev) => (prev === "remote_play" ? "all" : "remote_play"));
                      setSquadSize("0");
                    }}
                    className={cn(
                      "inline-flex h-10 items-center gap-2 rounded-lg px-4 text-sm font-medium leading-none transition-colors",
                      mode === "remote_play"
                        ? "border border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                        : "bg-[#3b82f6] text-white shadow-sm shadow-blue-500/20 hover:bg-[#2563eb] active:scale-[0.98] dark:bg-[#3b82f6] dark:text-white dark:hover:bg-[#2563eb]"
                    )}
                  >
                    <Radio className="h-4 w-4 shrink-0" />
                    <span>
                      {mode === "remote_play"
                        ? "Showing Remote Play Ready"
                        : "Remote Play Ready"}
                    </span>
                  </button>
                ) : isPending ? (
                  <Link
                    href="/profile"
                    className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#3b82f6] px-5 text-sm font-medium leading-none text-white shadow-sm shadow-blue-500/20 transition-all hover:bg-[#2563eb] active:scale-[0.98] dark:bg-[#3b82f6] dark:text-white dark:hover:bg-[#2563eb]"
                  >
                    <Clock className="h-4 w-4 shrink-0" />
                    <span>View Profile</span>
                  </Link>
                ) : (
                  <Link
                    href="/login"
                    className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#3b82f6] px-5 text-sm font-medium leading-none text-white shadow-sm shadow-blue-500/20 transition-all hover:bg-[#2563eb] active:scale-[0.98] dark:bg-[#3b82f6] dark:text-white dark:hover:bg-[#2563eb]"
                  >
                    <LogIn className="h-4 w-4 shrink-0" />
                    <span>Sign In with Steam</span>
                  </Link>
                )}

                <Link
                  href="/free"
                  className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#e2e5ea] bg-white px-4 text-sm font-medium leading-none text-[#0f1115] transition-colors hover:border-[#cfd5de] hover:bg-[#f8f9fb] dark:border-[#252a34] dark:bg-[#111318] dark:text-[#f0f2f5] dark:hover:border-[#323946] dark:hover:bg-[#171a21]"
                >
                  <span>Free Games</span>
                </Link>
              </div>
            </div>

            <div className="min-w-0 lg:col-span-5">
              <div className="grid grid-cols-2 gap-3">
                <div className="min-w-0 overflow-hidden rounded-xl border border-[#e2e5ea] bg-[#f8f9fb] p-4 dark:border-[#252a34] dark:bg-[#111318]">
                  <div className="truncate font-mono text-[11px] uppercase tracking-wider text-[#6b7280]">
                    Family Library
                  </div>
                  <div className="mt-1.5 flex h-9 items-center text-2xl font-semibold tracking-tight text-[#0f1115] dark:text-[#f0f2f5] sm:text-3xl">
                    {authLoading || (canBrowseLibrary && !statsLoaded) ? (
                      <span className="shimmer inline-block h-7 w-20 rounded-md" />
                    ) : canBrowseLibrary ? (
                      <SpringRollNumber value={stats.totalLibrary} formatNumber />
                    ) : (
                      "—"
                    )}
                  </div>
                  <div className="mt-1 flex h-4 items-center truncate text-xs text-[#6b7280] dark:text-[#9aa3b2]">
                    {authLoading || (canBrowseLibrary && !statsLoaded) ? (
                      <span className="shimmer inline-block h-3 w-28 rounded" />
                    ) : canBrowseLibrary ? (
                      `${stats.familySharedCount} shared from family`
                    ) : isPending ? (
                      "Waiting for Host approval"
                    ) : (
                      "Sign in to view games"
                    )}
                  </div>
                </div>

                <div className="min-w-0 overflow-hidden rounded-xl border border-[#e2e5ea] bg-[#f8f9fb] p-4 dark:border-[#252a34] dark:bg-[#111318]">
                  <div className="flex items-center gap-1.5 truncate font-mono text-[11px] uppercase tracking-wider text-[#6b7280]">
                    <Radio className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                    <span className="truncate">Remote Play</span>
                  </div>
                  <div className="mt-1.5 flex h-9 items-center text-2xl font-semibold tracking-tight text-[#0f1115] dark:text-[#f0f2f5] sm:text-3xl">
                    {authLoading || (canBrowseLibrary && !statsLoaded) ? (
                      <span className="shimmer inline-block h-7 w-16 rounded-md" />
                    ) : canBrowseLibrary ? (
                      <SpringRollNumber value={stats.remotePlayCount} formatNumber />
                    ) : (
                      "—"
                    )}
                  </div>
                  <div className="mt-1 truncate text-xs text-[#6b7280] dark:text-[#9aa3b2]">
                    1 copy plays all night
                  </div>
                </div>

                <div className="col-span-2 min-w-0 overflow-hidden rounded-xl border border-[#e2e5ea] bg-[#f8f9fb] p-4 dark:border-[#252a34] dark:bg-[#111318]">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-mono text-[11px] uppercase tracking-wider text-[#6b7280]">
                        Squad Readiness
                      </div>
                      <div className="mt-1 flex h-5 items-center truncate text-xs text-[#4b5563] dark:text-[#9aa3b2]">
                        {authLoading || (canBrowseLibrary && !statsLoaded) ? (
                          <span className="shimmer inline-block h-3.5 w-44 rounded" />
                        ) : canBrowseLibrary ? (
                          <span className="inline-flex items-center gap-1.5">
                            <span className="font-medium text-[#0f1115] dark:text-[#f0f2f5]">
                              <SpringRollNumber value={stats.onlineCoopCount} formatNumber /> Online Co-op
                            </span>
                            <span>·</span>
                            <button
                              type="button"
                              onClick={() => setHostableOnly((v) => !v)}
                              className="font-medium text-amber-600 underline decoration-amber-500/40 underline-offset-2 hover:decoration-amber-500 dark:text-amber-400"
                            >
                              <SpringRollNumber value={stats.hostableCount ?? 0} /> Self-Hostable
                            </button>
                          </span>
                        ) : isPending ? (
                          "Ask the Host to add your SteamID64 to the family"
                        ) : (
                          "Scoped strictly to your account & linked Family"
                        )}
                      </div>
                    </div>
                    {user?.familyRole === "head" ? (
                      <Link
                        href="/profile"
                        className="inline-flex h-8 shrink-0 items-center rounded-lg border border-[#e2e5ea] bg-white px-3 text-xs font-medium leading-none text-[#0f1115] transition-colors hover:border-[#cfd5de] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#f0f2f5] dark:hover:border-[#323946]"
                      >
                        Manage Family
                      </Link>
                    ) : user ? (
                      <Link
                        href="/profile"
                        className="inline-flex h-8 shrink-0 items-center rounded-lg border border-[#e2e5ea] bg-white px-3 text-xs font-medium leading-none text-[#0f1115] transition-colors hover:border-[#cfd5de] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#f0f2f5] dark:hover:border-[#323946]"
                      >
                        Profile
                      </Link>
                    ) : (
                      <Link
                        href="/login"
                        className="inline-flex h-8 shrink-0 items-center rounded-lg border border-[#e2e5ea] bg-white px-3 text-xs font-medium leading-none text-[#0f1115] transition-colors hover:border-[#cfd5de] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#f0f2f5] dark:hover:border-[#323946]"
                      >
                        Sign In
                      </Link>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto mt-6 max-w-7xl px-4 sm:px-6 lg:px-8">
        {authLoading ? (
          <div className="overflow-hidden rounded-xl border border-[#e2e5ea] bg-white p-6 dark:border-[#252a34] dark:bg-[#111318]">
            <div className="mx-auto flex max-w-md flex-col items-center gap-3 py-8">
              <div className="h-12 w-12 shimmer rounded-xl bg-[#e2e5ea] dark:bg-[#171a21]" />
              <div className="h-5 w-56 shimmer rounded bg-[#e2e5ea] dark:bg-[#171a21]" />
              <div className="h-4 w-72 shimmer rounded bg-[#f3f4f6] dark:bg-[#171a21]/70" />
            </div>
          </div>
        ) : !user ? (
          <div className="mx-auto max-w-lg rounded-xl border border-[#e2e5ea] bg-white p-8 text-center dark:border-[#252a34] dark:bg-[#111318] sm:p-10">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-[#e2e5ea] bg-[#f8f9fb] text-[#4b5563] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2]">
              <Lock className="h-5 w-5" />
            </div>
            <h2 className="mt-4 text-xl font-semibold tracking-tight text-[#0f1115] dark:text-[#f0f2f5]">
              Sign In with Steam
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#4b5563] dark:text-[#9aa3b2]">
              Libraries are private to your Steam Family. Sign in with Steam to browse and sync
              your shared library, or use Guest Quick View with your SteamID.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
              <Link
                href="/login"
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#3b82f6] px-5 text-sm font-medium leading-none text-white shadow-sm shadow-blue-500/20 transition-all hover:bg-[#2563eb] active:scale-[0.98] dark:bg-[#3b82f6] dark:text-white dark:hover:bg-[#2563eb]"
              >
                <LogIn className="h-4 w-4 shrink-0" />
                <span>Sign In with Steam</span>
              </Link>
              <Link
                href="/status"
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-[#e2e5ea] bg-white px-5 text-sm font-medium leading-none text-[#0f1115] transition-colors hover:border-[#cfd5de] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#f0f2f5] dark:hover:border-[#323946]"
              >
                <span>Server Status</span>
              </Link>
            </div>
          </div>
        ) : isPending ? (
          <div className="mx-auto max-w-lg rounded-xl border border-[#e2e5ea] bg-white p-8 text-center dark:border-[#252a34] dark:bg-[#111318] sm:p-10">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400">
              <Clock className="h-5 w-5" />
            </div>
            <h2 className="mt-4 text-xl font-semibold tracking-tight text-[#0f1115] dark:text-[#f0f2f5]">
              Waiting for Host Approval
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#4b5563] dark:text-[#9aa3b2]">
              Your Steam account is verified, but it has not been added to the family library yet.
              Share your SteamID64 below with the Host to join.
            </p>
            {user.steamId ? (
              <div className="mx-auto mt-5 flex max-w-xs items-center justify-between gap-2 rounded-lg border border-[#e2e5ea] bg-[#f8f9fb] px-3 py-2 dark:border-[#252a34] dark:bg-[#0a0b0e]">
                <code className="truncate font-mono text-xs font-medium text-[#0f1115] dark:text-[#f0f2f5]">
                  {user.steamId}
                </code>
                <button
                  type="button"
                  onClick={handleCopySteamId}
                  className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md border border-[#e2e5ea] bg-white px-2.5 text-[11px] font-medium leading-none text-[#0f1115] transition-colors hover:border-[#cfd5de] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#f0f2f5] dark:hover:border-[#323946]"
                >
                  {copiedSteamId ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-500" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      <span>Copy SteamID64</span>
                    </>
                  )}
                </button>
              </div>
            ) : null}
            <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
              <Link
                href="/profile"
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#3b82f6] px-5 text-sm font-medium leading-none text-white shadow-sm shadow-blue-500/20 transition-all hover:bg-[#2563eb] active:scale-[0.98] dark:bg-[#3b82f6] dark:text-white dark:hover:bg-[#2563eb]"
              >
                <span>Open Profile</span>
              </Link>
              <Link
                href="/status"
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-[#e2e5ea] bg-white px-5 text-sm font-medium leading-none text-[#0f1115] transition-colors hover:border-[#cfd5de] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#f0f2f5] dark:hover:border-[#323946]"
              >
                <span>Server Status</span>
              </Link>
            </div>
          </div>
        ) : (
          <>
            {!isGuest && enrichProgress.pending > 0 ? (
              <div className="mb-5 space-y-3 overflow-hidden rounded-xl border border-[#e2e5ea] bg-white px-5 py-3.5 dark:border-[#252a34] dark:bg-[#111318]">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex min-w-0 items-center gap-3">
                    <RefreshCw
                      className={cn("h-4 w-4 shrink-0 text-[#6b7280]", enriching && "animate-spin")}
                    />
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-[#0f1115] dark:text-[#f0f2f5]">
                        Enrichment Queue: {enrichProgress.done} / {enrichProgress.total} enriched
                      </div>
                      <div className="truncate text-xs text-[#6b7280] dark:text-[#9aa3b2]">
                        Fetching Store categories (Remote Play Together) and community tags politely.
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      disabled={enriching && !autoEnriching}
                      onClick={handleAutoEnrichToggle}
                      className={cn(
                        "inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium leading-none transition-colors disabled:opacity-50",
                        autoEnriching
                          ? "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400"
                          : "border-[#e2e5ea] bg-[#f8f9fb] text-[#0f1115] hover:border-[#cfd5de] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#f0f2f5] dark:hover:border-[#323946]"
                      )}
                    >
                      <span>{autoEnriching ? "Stop Auto-Enrich" : "Auto-Enrich All"}</span>
                    </button>
                    <button
                      type="button"
                      disabled={enriching}
                      onClick={handleEnrichBatch}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#3b82f6] px-3 text-xs font-medium leading-none text-white shadow-sm shadow-blue-500/20 transition-all hover:bg-[#2563eb] active:scale-[0.98] disabled:opacity-50 dark:bg-[#3b82f6] dark:text-white dark:hover:bg-[#2563eb]"
                    >
                      <RefreshCw className={cn("h-3.5 w-3.5 shrink-0", enriching && "animate-spin")} />
                      <span>{enriching ? "Enriching..." : "Enrich Next 5"}</span>
                    </button>
                  </div>
                </div>
                <div className="h-1 w-full overflow-hidden rounded-full bg-[#e2e5ea] dark:bg-[#171a21]">
                  <div
                    className="h-full rounded-full bg-[#3b82f6] transition-all duration-300"
                    style={{
                      width: `${enrichProgress.total > 0 ? Math.min(100, Math.round((enrichProgress.done / enrichProgress.total) * 100)) : 0}%`,
                    }}
                  />
                </div>
              </div>
            ) : null}

            {!loading && stats.totalLibrary === 0 ? (
              <div className="mx-auto max-w-xl rounded-xl border border-[#e2e5ea] bg-white p-8 text-center dark:border-[#252a34] dark:bg-[#111318] sm:p-10">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-[#e2e5ea] bg-[#f8f9fb] text-[#4b5563] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2]">
                  {user.steamId ? (
                    <Sparkles className="h-5 w-5" />
                  ) : (
                    <Link2 className="h-5 w-5" />
                  )}
                </div>

                {isGuest ? (
                  <>
                    <h2 className="mt-4 text-xl font-semibold tracking-tight text-[#0f1115] dark:text-[#f0f2f5]">
                      No Games Synced Yet
                    </h2>
                    <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#4b5563] dark:text-[#9aa3b2]">
                      You are viewing in read-only Guest mode. Ask the Host to sync the family
                      Steam library, or sign in with Steam.
                    </p>
                    <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
                      <Link
                        href="/login"
                        className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#3b82f6] px-5 text-sm font-medium leading-none text-white shadow-sm shadow-blue-500/20 transition-all hover:bg-[#2563eb] active:scale-[0.98] dark:bg-[#3b82f6] dark:text-white dark:hover:bg-[#2563eb]"
                      >
                        <LogIn className="h-4 w-4 shrink-0" />
                        <span>Sign In with Steam</span>
                      </Link>
                    </div>
                  </>
                ) : !user.steamId ? (
                  <>
                    <h2 className="mt-4 text-xl font-semibold tracking-tight text-[#0f1115] dark:text-[#f0f2f5]">
                      Link Your Steam Account
                    </h2>
                    <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#4b5563] dark:text-[#9aa3b2]">
                      Connect your Steam profile via Steam OpenID 2.0 to automatically sync your
                      games and merge libraries with your Family members.
                    </p>
                    <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
                      <Link
                        href="/profile"
                        className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#3b82f6] px-5 text-sm font-medium leading-none text-white shadow-sm shadow-blue-500/20 transition-all hover:bg-[#2563eb] active:scale-[0.98] dark:bg-[#3b82f6] dark:text-white dark:hover:bg-[#2563eb]"
                      >
                        <Link2 className="h-4 w-4 shrink-0" />
                        <span>Link with Steam</span>
                      </Link>
                    </div>
                  </>
                ) : (
                  <>
                    <h2 className="mt-4 text-xl font-semibold tracking-tight text-[#0f1115] dark:text-[#f0f2f5]">
                      No Games Synced Yet
                    </h2>
                    <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#4b5563] dark:text-[#9aa3b2]">
                      Your Steam account is linked. Sync your public owned games or make sure your
                      Steam game details privacy is set to Public.
                    </p>
                    {syncError ? (
                      <p className="mx-auto mt-3 max-w-md rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs font-medium text-rose-700 dark:text-rose-400">
                        {syncError}
                      </p>
                    ) : null}
                    <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
                      <button
                        type="button"
                        disabled={syncingMe}
                        onClick={handleSyncMyGames}
                        className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#3b82f6] px-5 text-sm font-medium leading-none text-white shadow-sm shadow-blue-500/20 transition-all hover:bg-[#2563eb] active:scale-[0.98] disabled:opacity-60 dark:bg-[#3b82f6] dark:text-white dark:hover:bg-[#2563eb]"
                      >
                        <RefreshCw className={cn("h-4 w-4 shrink-0", syncingMe && "animate-spin")} />
                        <span>{syncingMe ? "Syncing..." : "Sync My Games"}</span>
                      </button>
                      <Link
                        href="/profile"
                        className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-[#e2e5ea] bg-white px-5 text-sm font-medium leading-none text-[#0f1115] transition-colors hover:border-[#cfd5de] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#f0f2f5] dark:hover:border-[#323946]"
                      >
                        <span>Open Profile</span>
                      </Link>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <>
                <div className="min-w-0 overflow-hidden rounded-xl border border-[#e2e5ea] bg-white p-4 dark:border-[#252a34] dark:bg-[#111318] sm:p-5">
                  <div className="grid gap-2.5 md:grid-cols-12">
                    <div
                      className={cn(
                        "relative min-w-0",
                        accounts.length > 0 ? "md:col-span-4" : "md:col-span-6"
                      )}
                    >
                      <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#6b7280]" />
                      <input
                        type="text"
                        value={q}
                        onChange={(e) => setQ(e.target.value)}
                        placeholder="Search title, tags, genres..."
                        className="h-10 w-full min-w-0 rounded-lg border border-[#e2e5ea] bg-[#f8f9fb] pr-3.5 pl-10 text-sm leading-none text-[#0f1115] placeholder:text-[#6b7280] focus:border-[#3b82f6] focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/15 dark:border-[#252a34] dark:bg-[#0a0b0e] dark:text-[#f0f2f5]"
                      />
                    </div>
                    <div className="min-w-0 md:col-span-2">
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
                        className="w-full min-w-0"
                      />
                    </div>
                    {accounts.length > 0 ? (
                      <div className="min-w-0 md:col-span-2">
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
                          className="w-full min-w-0"
                        />
                      </div>
                    ) : null}
                    <div className="min-w-0 md:col-span-2">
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
                        className="w-full min-w-0"
                      />
                    </div>
                    <div className="min-w-0 md:col-span-2">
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
                        className="w-full min-w-0"
                      />
                    </div>
                  </div>

                  <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 border-t border-[#e2e5ea] pt-3.5 dark:border-[#252a34]">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <CustomSelect
                        ariaLabel="Source filter"
                        value={source}
                        onChange={setSource}
                        options={[
                          { value: "all", label: "All Sources" },
                          { value: "own", label: "Owned by Me" },
                          { value: "family", label: "Family Shared" },
                        ]}
                        className="w-40 min-w-0"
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
                        className="w-40 min-w-0"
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
                        className="w-32 min-w-0"
                      />

                      <button
                        type="button"
                        onClick={() => setUnplayedOnly((v) => !v)}
                        className={cn(
                          "inline-flex h-10 shrink-0 items-center justify-center whitespace-nowrap rounded-lg border px-3 text-xs font-medium leading-none transition-colors",
                          unplayedOnly
                            ? "border-blue-500/50 bg-blue-500/12 text-blue-600 dark:border-blue-400/50 dark:bg-blue-500/15 dark:text-blue-400"
                            : "border-[#e2e5ea] bg-[#f8f9fb] text-[#4b5563] hover:border-[#cfd5de] hover:text-[#0f1115] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2] dark:hover:border-[#323946] dark:hover:text-[#f0f2f5]"
                        )}
                      >
                        Unplayed Only
                      </button>
                      <button
                        type="button"
                        onClick={() => setHostableOnly((v) => !v)}
                        className={cn(
                          "inline-flex h-10 shrink-0 items-center justify-center whitespace-nowrap rounded-lg border px-3 text-xs font-medium leading-none transition-colors",
                          hostableOnly
                            ? "border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-400"
                            : "border-[#e2e5ea] bg-[#f8f9fb] text-[#4b5563] hover:border-[#cfd5de] hover:text-[#0f1115] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2] dark:hover:border-[#323946] dark:hover:text-[#f0f2f5]"
                        )}
                      >
                        Self-Hostable ({stats.hostableCount ?? 0})
                      </button>
                      <button
                        type="button"
                        onClick={() => setHideFree((v) => !v)}
                        className={cn(
                          "inline-flex h-10 shrink-0 items-center justify-center whitespace-nowrap rounded-lg border px-3 text-xs font-medium leading-none transition-colors",
                          hideFree
                            ? "border-blue-500/50 bg-blue-500/12 text-blue-600 dark:border-blue-400/50 dark:bg-blue-500/15 dark:text-blue-400"
                            : "border-[#e2e5ea] bg-[#f8f9fb] text-[#4b5563] hover:border-[#cfd5de] hover:text-[#0f1115] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2] dark:hover:border-[#323946] dark:hover:text-[#f0f2f5]"
                        )}
                      >
                        Hide Free-to-Play
                      </button>

                      {hasActiveFilters ? (
                        <button
                          type="button"
                          onClick={clearFilters}
                          className="inline-flex h-10 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-lg px-3 text-xs font-medium leading-none text-rose-600 transition-colors hover:bg-rose-500/10 dark:text-rose-400"
                        >
                          <X className="h-3.5 w-3.5 shrink-0" />
                          <span>Reset</span>
                        </button>
                      ) : null}
                    </div>

                    <div className="inline-flex h-10 shrink-0 items-center gap-1 rounded-lg border border-[#e2e5ea] bg-[#f8f9fb] p-1 dark:border-[#252a34] dark:bg-[#0d0f13]">
                      {([
                        { id: "table" as const, label: "Row view", Icon: List },
                        { id: "grid" as const, label: "Grid view", Icon: LayoutGrid },
                      ]).map(({ id, label, Icon }) => {
                        const active = viewMode === id;
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() => setViewMode(id)}
                            aria-label={label}
                            title={label}
                            aria-pressed={active}
                            className={cn(
                              "relative inline-flex h-8 w-8 items-center justify-center rounded-md transition-colors",
                              active
                                ? "text-blue-600 dark:text-blue-400"
                                : "text-[#6b7280] hover:text-[#0f1115] dark:text-[#9aa3b2] dark:hover:text-[#f0f2f5]"
                            )}
                          >
                            {active ? (
                              <motion.span
                                layoutId="library-view-pill"
                                transition={{ type: "spring", stiffness: 450, damping: 35 }}
                                className="absolute inset-0 rounded-md border border-blue-500/25 bg-blue-500/12 dark:border-blue-400/25 dark:bg-blue-500/15"
                              />
                            ) : null}
                            <Icon className="relative z-10 h-4 w-4" />
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <TagFinderBar
                    loading={authLoading || (canBrowseLibrary && !tagsLoaded)}
                    tagCloud={tagCloud}
                    includeTags={includeTags}
                    excludeTags={excludeTags}
                    tagMode={tagMode}
                    onSetTagMode={setTagMode}
                    onToggleInclude={toggleIncludeTag}
                    onToggleExclude={toggleExcludeTag}
                  />
                </div>

                <div className="mt-5 mb-3.5 flex min-w-0 flex-wrap items-center justify-between gap-2 text-xs text-[#6b7280] dark:text-[#9aa3b2]">
                  <div className="flex min-w-0 items-center gap-2">
                  <Filter className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">
                    Showing{" "}
                    <strong className="font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
                      {games.length}
                    </strong>{" "}
                    of{" "}
                    <strong className="font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
                      {stats.filteredCount}
                    </strong>{" "}
                    matching games
                    {stats.filteredCount !== stats.totalLibrary
                      ? ` (${stats.totalLibrary} total)`
                      : ""}
                    {Number(squadSize) > 0 ? ` playable by ${squadSize} players tonight` : ""}
                  </span>
                  </div>
                  {isGuest ? (
                    <span className="inline-flex h-6 shrink-0 items-center gap-1.5 rounded-md border border-[#e2e5ea] bg-[#f3f4f6] px-2 font-mono text-[10px] font-medium leading-none text-[#4b5563] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2]">
                      <Eye className="h-3 w-3 shrink-0" />
                      <span>Guest · Read-Only</span>
                    </span>
                  ) : null}
                </div>

                {loading ? (
                  viewMode === "table" ? (
                    <div className="overflow-hidden rounded-xl border border-[#e2e5ea] bg-white dark:border-[#252a34] dark:bg-[#111318]">
                      <div className="border-b border-[#e2e5ea] bg-[#f8f9fb] px-4 py-2.5 dark:border-[#252a34] dark:bg-[#0d0f13]">
                        <div className="h-3 w-48 shimmer rounded bg-[#e2e5ea] dark:bg-[#171a21]" />
                      </div>
                      <div className="divide-y divide-[#e2e5ea] dark:divide-[#252a34]">
                        {Array.from({ length: 8 }).map((_, i) => (
                          <div key={i} className="flex items-center gap-3.5 px-3 py-3 sm:px-4">
                            <div className="h-[43px] w-[92px] shrink-0 shimmer rounded-lg bg-[#f3f4f6] dark:bg-[#171a21] sm:h-[56px] sm:w-[120px]" />
                            <div className="min-w-0 flex-1 space-y-2">
                              <div className="h-4 w-2/5 max-w-[240px] shimmer rounded bg-[#e2e5ea] dark:bg-[#171a21]" />
                              <div className="flex gap-1.5">
                                <div className="h-4 w-20 shimmer rounded bg-[#f3f4f6] dark:bg-[#171a21]" />
                                <div className="h-4 w-16 shimmer rounded bg-[#f3f4f6] dark:bg-[#171a21]" />
                              </div>
                            </div>
                            <div className="hidden h-6 w-14 shimmer rounded bg-[#f3f4f6] dark:bg-[#171a21] sm:block" />
                            <div className="hidden h-8 w-28 shimmer rounded bg-[#f3f4f6] dark:bg-[#171a21] md:block" />
                            <div className="hidden h-4 w-14 shimmer rounded bg-[#f3f4f6] dark:bg-[#171a21] lg:block" />
                            <div className="hidden h-4 w-20 shimmer rounded bg-[#f3f4f6] dark:bg-[#171a21] xl:block" />
                            <div className="h-8 w-10 shimmer rounded-lg bg-[#e2e5ea] dark:bg-[#171a21] sm:w-20" />
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                      {Array.from({ length: 6 }).map((_, i) => (
                        <div
                          key={i}
                          className="h-72 shimmer rounded-xl border border-[#e2e5ea] bg-white dark:border-[#252a34] dark:bg-[#111318]"
                        />
                      ))}
                    </div>
                  )
                ) : games.length === 0 ? (
                  <div className="rounded-xl border border-[#e2e5ea] bg-white p-10 text-center dark:border-[#252a34] dark:bg-[#111318]">
                    <p className="text-base font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
                      No games match these filters
                    </p>
                    <p className="mt-1 text-sm text-[#6b7280] dark:text-[#9aa3b2]">
                      Try relaxing squad size, switching tag mode to OR, or removing an excluded tag.
                    </p>
                    <button
                      type="button"
                      onClick={clearFilters}
                      className="mt-4 inline-flex h-10 items-center justify-center rounded-lg bg-[#3b82f6] px-5 text-xs font-medium leading-none text-white shadow-sm shadow-blue-500/20 transition-all hover:bg-[#2563eb] active:scale-[0.98] dark:bg-[#3b82f6] dark:text-white dark:hover:bg-[#2563eb]"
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
                  <LibraryTable games={games} onTagClick={toggleIncludeTag} />
                )}

                {!loading && hasMore ? (
                  <div ref={loadMoreRef} className="mt-8 flex justify-center">
                    <button
                      type="button"
                      disabled={loadingMore}
                      onClick={handleLoadMore}
                      className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-[#e2e5ea] bg-white px-6 text-sm font-medium leading-none text-[#0f1115] transition-colors hover:border-[#cfd5de] hover:bg-[#f8f9fb] disabled:opacity-60 dark:border-[#252a34] dark:bg-[#111318] dark:text-[#f0f2f5] dark:hover:border-[#323946] dark:hover:bg-[#171a21]"
                    >
                      {loadingMore
                        ? "Loading more..."
                        : `Load More (${games.length} of ${stats.filteredCount})`}
                    </button>
                  </div>
                ) : null}
              </>
            )}
          </>
        )}
      </section>
    </div>
  );
}
