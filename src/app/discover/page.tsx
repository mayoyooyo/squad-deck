"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Bookmark,
  BookmarkCheck,
  Compass,
  CopyPlus,
  ExternalLink,
  Flame,
  Loader2,
  Radio,
  RefreshCw,
  Search,
  Sparkles,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { MeshGradientBackdrop } from "@/components/visuals/MeshGradientBackdrop";
import { GameHeaderImg } from "@/components/ui/GameHeaderImg";
import { RemotePlayBadge, OnlineCoopBadge } from "@/components/ui/RemotePlayBadge";
import { ColorSwipeHeading } from "@/components/motion/ColorSwipeHeading";
import { cn, formatPlaytime, formatThb } from "@/lib/utils";

interface DiscoverItem {
  appid: number;
  name: string;
  headerImage: string;
  remotePlayTogether: boolean;
  onlineCoop: boolean;
  reviewPct: number | null;
  priceThb: number | null;
  discountPct: number;
  tags: string[];
  score: number;
  matchedTags: string[];
  reason: string;
  inWishlist: boolean;
}

interface SingleCopyItem {
  appid: number;
  name: string;
  headerImage: string | null;
  copyCount: number;
  reviewPct: number | null;
  playtimeMinutes: number;
  source: string;
  inWishlist: boolean;
}

interface WishlistItem {
  appid: number;
  reason: string;
  note: string | null;
  addedAt: number;
  name: string;
  headerImage: string;
  priceThb: number | null;
  discountPct: number;
  remotePlayTogether: boolean;
  reviewPct: number | null;
  copyCount: number;
}

interface FriendsWishlistItem {
  appid: number;
  name: string;
  headerImage: string;
  friends: Array<{ steamId: string; displayName: string }>;
  friendCount: number;
}

interface DealState {
  loading: boolean;
  found: boolean;
  storeName?: string;
  salePriceUsd?: number;
  normalPriceUsd?: number;
  savingsPct?: number;
  url?: string;
}

function formatCacheAge(ts: number | null): string {
  if (!ts) return "";
  const mins = Math.max(0, Math.round((Date.now() - ts) / 60000));
  if (mins < 60) return `Cached ${mins}m ago`;
  const hrs = Math.round(mins / 60);
  return `Cached ${hrs}h ago`;
}

function reviewTextClass(reviewPct: number): string {
  if (reviewPct >= 80) return "text-emerald-400";
  if (reviewPct >= 60) return "text-amber-400";
  return "text-rose-400";
}

export default function DiscoverPage() {
  const abortRef = useRef<AbortController | null>(null);
  const [tab, setTab] = useState<"discover" | "advisor" | "wishlist">("discover");
  const [tabDir, setTabDir] = useState<1 | -1>(1);
  const switchTab = (next: "discover" | "advisor" | "wishlist") => {
    const order = { discover: 0, advisor: 1, wishlist: 2 } as const;
    setTabDir(order[next] >= order[tab] ? 1 : -1);
    setTab(next);
  };

  const [topLibraryTags, setTopLibraryTags] = useState<string[]>([]);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [onSaleOnly, setOnSaleOnly] = useState(false);
  const [under300, setUnder300] = useState(false);
  const [remotePlayOnly, setRemotePlayOnly] = useState(false);
  const [highReview, setHighReview] = useState(false);

  const [recommendations, setRecommendations] = useState<DiscoverItem[]>([]);
  const [singleCopyAdvisor, setSingleCopyAdvisor] = useState<SingleCopyItem[]>([]);
  const [wishlistItems, setWishlistItems] = useState<WishlistItem[]>([]);
  const [friendsWishlist, setFriendsWishlist] = useState<FriendsWishlistItem[]>([]);
  const [friendsWishlistLoaded, setFriendsWishlistLoaded] = useState(false);
  const [friendsWishlistLoading, setFriendsWishlistLoading] = useState(false);
  const [dealsByAppId, setDealsByAppId] = useState<Record<number, DealState>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [wishlistBusyId, setWishlistBusyId] = useState<number | null>(null);
  const [dealsCachedAt, setDealsCachedAt] = useState<number | null>(null);

  const loadFriendsWishlist = useCallback(async (force = false) => {
    setFriendsWishlistLoading(true);
    try {
      const r = await fetch(`/api/wishlist/friends${force ? "?refresh=1" : ""}`);
      const d = r.ok ? await r.json() : null;
      if (d && Array.isArray(d.items)) {
        setFriendsWishlist(d.items);
        setFriendsWishlistLoaded(true);
      }
    } catch {
      // ignore fetch error
    } finally {
      setFriendsWishlistLoading(false);
    }
  }, []);

  useEffect(() => {
    if (tab !== "wishlist" || friendsWishlistLoaded) return;
    loadFriendsWishlist(false);
  }, [tab, friendsWishlistLoaded, loadFriendsWishlist]);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query.trim()), 320);
    return () => clearTimeout(timer);
  }, [query]);

  const fetchDiscover = useCallback(
    async (forceRefresh = false) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      if (forceRefresh) setRefreshing(true);
      else setLoading(true);
      try {
        const params = new URLSearchParams();
        if (forceRefresh) params.set("refresh", "1");
        if (debouncedQuery) params.set("q", debouncedQuery);
        if (selectedTags.length) params.set("tags", selectedTags.join(","));
        if (onSaleOnly) params.set("onSaleOnly", "true");
        if (under300) params.set("maxPriceThb", "300");
        if (remotePlayOnly) params.set("remotePlayOnly", "true");
        if (highReview) params.set("minReviewPct", "85");

        const [discRes, wishRes] = await Promise.all([
          fetch(`/api/discover?${params.toString()}`, { signal: controller.signal }),
          fetch("/api/wishlist", { signal: controller.signal }),
        ]);

        const discData = await discRes.json();
        const wishData = await wishRes.json();

        setTopLibraryTags(discData.topLibraryTags || []);
        setRecommendations(discData.recommendations || []);
        setSingleCopyAdvisor(discData.singleCopyAdvisor || []);
        setDealsCachedAt(discData.dealsCachedAt ?? null);
        setWishlistItems(wishData.items || []);
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          setRecommendations([]);
        }
      } finally {
        if (abortRef.current === controller) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [debouncedQuery, selectedTags, onSaleOnly, under300, remotePlayOnly, highReview]
  );

  useEffect(() => {
    fetchDiscover(false);
    return () => {
      abortRef.current?.abort();
    };
  }, [fetchDiscover]);

  const checkCheapestDeal = async (appid: number) => {
    setDealsByAppId((prev) => ({
      ...prev,
      [appid]: { loading: true, found: false },
    }));
    try {
      const res = await fetch(`/api/discover/deal?appid=${appid}`);
      const data = await res.json();
      const deal = data.deal;
      if (!deal) {
        setDealsByAppId((prev) => ({
          ...prev,
          [appid]: { loading: false, found: false },
        }));
        return;
      }
      setDealsByAppId((prev) => ({
        ...prev,
        [appid]: {
          loading: false,
          found: true,
          storeName: deal.storeName,
          salePriceUsd: deal.salePriceUsd,
          normalPriceUsd: deal.normalPriceUsd,
          savingsPct: deal.savingsPct,
          url: deal.url,
        },
      }));
    } catch {
      setDealsByAppId((prev) => ({
        ...prev,
        [appid]: { loading: false, found: false },
      }));
    }
  };

  const toggleWishlist = async (
    appid: number,
    currentlySaved: boolean,
    reason: "new_game" | "need_extra_copy"
  ) => {
    setWishlistBusyId(appid);
    try {
      if (currentlySaved) {
        await fetch(`/api/wishlist?appid=${appid}`, { method: "DELETE" });
      } else {
        await fetch("/api/wishlist", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ appid, reason }),
        });
      }
      await fetchDiscover(false);
    } finally {
      setWishlistBusyId(null);
    }
  };

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((x) => x !== tag) : [...prev, tag]
    );
  };

  return (
    <div className="min-h-[calc(100dvh-4rem)] bg-[#f8f9fb] pb-24 dark:bg-[#0a0b0e]">
      <section className="relative overflow-hidden border-b border-[#e2e5ea] bg-white pt-8 pb-10 dark:border-[#252a34] dark:bg-[#0d0f13]">
        <MeshGradientBackdrop intensity="subtle" />
        <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div className="min-w-0">
              <div className="inline-flex h-7 items-center gap-2 rounded-md border border-[#e2e5ea] bg-[#f8f9fb] px-2.5 font-mono text-[11px] font-medium leading-none text-[#4b5563] dark:border-[#252a34] dark:bg-[#111318] dark:text-[#9aa3b2]">
                <Compass className="h-3.5 w-3.5 shrink-0" />
                <span>Unowned Steam Recommender · THB Pricing</span>
              </div>
              <ColorSwipeHeading
                as="h1"
                accent="cobalt"
                className="mt-3 text-3xl font-semibold tracking-tight text-[#0f1115] dark:text-[#f0f2f5] sm:text-4xl"
              >
                Games your squad doesn&apos;t own yet
              </ColorSwipeHeading>
              <p className="mt-2 max-w-2xl text-sm text-[#4b5563] dark:text-[#9aa3b2]">
                Taste-matched from your family library&apos;s top tags with every already-owned
                AppID excluded, plus live Thailand (THB) sale tracking and a Single-Copy Co-op Advisor.
              </p>
            </div>

            <div className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-[#e2e5ea] bg-[#f8f9fb] p-1 dark:border-[#252a34] dark:bg-[#111318]">
              {([
                { id: "discover" as const, label: `Deals (${recommendations.length})` },
                { id: "advisor" as const, label: `Advisor (${singleCopyAdvisor.length})` },
                { id: "wishlist" as const, label: `Wishlists (${friendsWishlist.length || wishlistItems.length})` },
              ]).map((item) => {
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => switchTab(item.id)}
                    className={cn(
                      "relative inline-flex h-9 items-center rounded-md px-3.5 text-xs font-medium leading-none transition-colors sm:text-sm",
                      active
                        ? "text-white"
                        : "text-[#6b7280] hover:text-[#0f1115] dark:text-[#9aa3b2] dark:hover:text-[#f0f2f5]"
                    )}
                  >
                    {active ? (
                      <motion.span
                        layoutId="discover-tab-pill"
                        transition={{ type: "spring", stiffness: 450, damping: 35 }}
                        className="absolute inset-0 rounded-md bg-[#3b82f6] shadow-sm shadow-blue-500/25"
                      />
                    ) : null}
                    <span className="relative z-10">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto mt-6 max-w-7xl px-4 sm:px-6 lg:px-8">
        <AnimatePresence mode="wait" initial={false}>
        {tab === "discover" ? (
          <motion.div
            key="discover"
            initial={{ opacity: 0, x: tabDir * 18 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: tabDir * -18 }}
            transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="mb-6 rounded-xl border border-[#e2e5ea] bg-white p-4 dark:border-[#252a34] dark:bg-[#111318] sm:p-5">
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative min-w-[220px] flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#6b7280]" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search Steam Store for any unowned game (e.g. Valheim, Palworld)..."
                    className="h-10 w-full min-w-0 rounded-lg border border-[#e2e5ea] bg-[#f8f9fb] pr-9 pl-10 text-sm leading-none text-[#0f1115] placeholder:text-[#6b7280] focus:border-[#3b82f6] focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/15 dark:border-[#252a34] dark:bg-[#0a0b0e] dark:text-[#f0f2f5]"
                  />
                  {query ? (
                    <button
                      type="button"
                      onClick={() => setQuery("")}
                      aria-label="Clear search"
                      className="absolute top-1/2 right-3 -translate-y-1/2 text-[#6b7280] hover:text-[#0f1115] dark:hover:text-[#f0f2f5]"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  ) : null}
                </div>

                <button
                  type="button"
                  disabled={refreshing}
                  onClick={() => fetchDiscover(true)}
                  className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg border border-[#e2e5ea] bg-[#f8f9fb] px-3.5 text-xs font-medium leading-none text-[#0f1115] transition-colors hover:border-[#cfd5de] disabled:opacity-50 dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#f0f2f5] dark:hover:border-[#323946]"
                >
                  <RefreshCw className={cn("h-3.5 w-3.5", refreshing && "animate-spin")} />
                  <span>{refreshing ? "Refreshing..." : "Refresh Deals"}</span>
                </button>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setOnSaleOnly((v) => !v)}
                  className={cn(
                    "inline-flex h-10 items-center gap-1.5 rounded-lg border px-3.5 text-xs font-medium leading-none transition-colors",
                    onSaleOnly
                      ? "border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-400"
                      : "border-[#e2e5ea] bg-[#f8f9fb] text-[#4b5563] hover:border-[#cfd5de] hover:text-[#0f1115] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2] dark:hover:border-[#323946] dark:hover:text-[#f0f2f5]"
                  )}
                >
                  <Flame className="h-3.5 w-3.5" />
                  <span>On Sale Now</span>
                </button>

                <button
                  type="button"
                  onClick={() => setUnder300((v) => !v)}
                  className={cn(
                    "inline-flex h-10 items-center rounded-lg border px-3.5 font-mono text-xs font-medium leading-none transition-colors",
                    under300
                      ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                      : "border-[#e2e5ea] bg-[#f8f9fb] text-[#4b5563] hover:border-[#cfd5de] hover:text-[#0f1115] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2] dark:hover:border-[#323946] dark:hover:text-[#f0f2f5]"
                  )}
                >
                  Under THB 300
                </button>

                <button
                  type="button"
                  onClick={() => setRemotePlayOnly((v) => !v)}
                  className={cn(
                    "inline-flex h-10 items-center gap-1.5 rounded-lg border px-3.5 text-xs font-medium leading-none transition-colors",
                    remotePlayOnly
                      ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                      : "border-[#e2e5ea] bg-[#f8f9fb] text-[#4b5563] hover:border-[#cfd5de] hover:text-[#0f1115] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2] dark:hover:border-[#323946] dark:hover:text-[#f0f2f5]"
                  )}
                >
                  <Radio className="h-3.5 w-3.5" />
                  <span>Remote Play Together Only</span>
                </button>

                <button
                  type="button"
                  onClick={() => setHighReview((v) => !v)}
                  className={cn(
                    "inline-flex h-10 items-center rounded-lg border px-3.5 text-xs font-medium leading-none transition-colors",
                    highReview
                      ? "border-blue-500/50 bg-blue-500/12 text-blue-600 dark:border-blue-400/50 dark:bg-blue-500/15 dark:text-blue-400"
                      : "border-[#e2e5ea] bg-[#f8f9fb] text-[#4b5563] hover:border-[#cfd5de] hover:text-[#0f1115] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2] dark:hover:border-[#323946] dark:hover:text-[#f0f2f5]"
                  )}
                >
                  High Review (85%+)
                </button>

                {dealsCachedAt ? (
                  <span className="ml-auto font-mono text-[11px] text-[#6b7280]">
                    {formatCacheAge(dealsCachedAt)}
                  </span>
                ) : null}
              </div>

              {topLibraryTags.length > 0 ? (
                <div className="mt-3.5 flex flex-wrap items-center gap-1.5 border-t border-[#e2e5ea] pt-3.5 dark:border-[#252a34]">
                  <span className="mr-1 inline-flex items-center gap-1 text-xs font-medium text-[#6b7280] dark:text-[#9aa3b2]">
                    <Tag className="h-3.5 w-3.5" />
                    Taste Profile:
                  </span>
                  {topLibraryTags.map((tag) => {
                    const active = selectedTags.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => toggleTag(tag)}
                        className={cn(
                          "h-7 rounded-md border px-2.5 text-xs font-medium leading-none transition-colors",
                          active
                            ? "border-blue-500/50 bg-blue-500/12 text-blue-600 dark:border-blue-400/50 dark:bg-blue-500/15 dark:text-blue-400"
                            : "border-[#e2e5ea] bg-[#f8f9fb] text-[#4b5563] hover:border-[#cfd5de] hover:text-[#0f1115] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2] dark:hover:border-[#323946] dark:hover:text-[#f0f2f5]"
                        )}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>

            {loading ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="h-80 shimmer rounded-xl border border-[#e2e5ea] bg-white dark:border-[#252a34] dark:bg-[#111318]"
                  />
                ))}
              </div>
            ) : recommendations.length === 0 ? (
              <div className="rounded-xl border border-[#e2e5ea] bg-white p-10 text-center dark:border-[#252a34] dark:bg-[#111318]">
                <p className="text-base font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
                  No matching recommendations
                </p>
                <p className="mt-1 text-sm text-[#6b7280] dark:text-[#9aa3b2]">
                  Try clearing some filters or clicking Refresh Deals above.
                </p>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {recommendations.map((item) => {
                  const dealState = dealsByAppId[item.appid];
                  const busy = wishlistBusyId === item.appid;
                  return (
                    <article
                      key={item.appid}
                      className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-[#e2e5ea] bg-white transition-colors hover:border-[#cfd5de] dark:border-[#252a34] dark:bg-[#111318] dark:hover:border-[#323946]"
                    >
                      <div className="relative aspect-[460/215] w-full overflow-hidden border-b border-[#e2e5ea] bg-[#0a0b0e] dark:border-[#252a34]">
                        <GameHeaderImg src={item.headerImage} alt={item.name} />
                        <div className="absolute inset-0 bg-gradient-to-t from-[#0a0b0e]/80 via-transparent to-transparent" />
                        <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
                          {item.discountPct > 0 ? (
                            <span className="inline-flex h-5 items-center justify-center rounded-md bg-emerald-500 px-2 font-mono text-xs font-semibold leading-none text-[#0a0b0e]">
                              -{item.discountPct}%
                            </span>
                          ) : null}
                          <span className="inline-flex h-5 items-center justify-center rounded-md border border-white/10 bg-[#0a0b0e]/85 px-2.5 font-mono text-xs font-medium leading-none text-[#f0f2f5]">
                            {formatThb(item.priceThb)}
                          </span>
                        </div>
                        {item.reviewPct !== null ? (
                          <div
                            className={cn(
                              "absolute bottom-2 left-3 font-mono text-xs font-medium",
                              reviewTextClass(item.reviewPct)
                            )}
                          >
                            {item.reviewPct}% positive
                          </div>
                        ) : null}
                      </div>

                      <div className="flex min-w-0 flex-1 flex-col p-4">
                        <div className="flex min-w-0 items-start justify-between gap-2">
                          <h3 className="truncate text-[15px] font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
                            {item.name}
                          </h3>
                          <a
                            href={`https://store.steampowered.com/app/${item.appid}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#e2e5ea] bg-[#f8f9fb] text-[#4b5563] transition-colors hover:border-[#cfd5de] hover:text-[#0f1115] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2] dark:hover:border-[#323946] dark:hover:text-[#f0f2f5]"
                            title="Open on Steam Store"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        </div>

                        <p className="mt-1.5 flex min-w-0 items-center gap-1.5 text-xs text-[#6b7280] dark:text-[#9aa3b2]">
                          <Sparkles className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{item.reason}</span>
                        </p>

                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {item.remotePlayTogether ? <RemotePlayBadge compact /> : null}
                          {item.onlineCoop ? <OnlineCoopBadge /> : null}
                        </div>

                        <div className="mt-3 flex flex-wrap gap-1">
                          {item.tags.slice(0, 4).map((tag) => (
                            <span
                              key={tag}
                              className="inline-flex h-5 items-center justify-center rounded border border-[#e2e5ea] bg-[#f3f4f6] px-2 text-[11px] font-medium leading-none text-[#4b5563] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2]"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>

                        <div className="mt-auto space-y-2 pt-4">
                          {dealState ? (
                            dealState.loading ? (
                              <div className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-[#e2e5ea] bg-[#f8f9fb] px-3 font-mono text-[11px] text-[#6b7280] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2]">
                                <Loader2 className="h-3 w-3 animate-spin" />
                                <span>Checking CheapShark...</span>
                              </div>
                            ) : dealState.found && dealState.url ? (
                              <a
                                href={dealState.url}
                                target="_blank"
                                rel="noreferrer"
                                className="flex h-9 items-center justify-between rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 font-mono text-[11px] font-medium text-emerald-700 transition-colors hover:bg-emerald-500/15 dark:text-emerald-400"
                              >
                                <span className="truncate">Cheapest: {dealState.storeName}</span>
                                <span className="shrink-0">
                                  ${dealState.salePriceUsd?.toFixed(2)}
                                  {dealState.savingsPct ? ` (-${dealState.savingsPct}%)` : ""}
                                </span>
                              </a>
                            ) : (
                              <div className="inline-flex h-9 w-full items-center justify-center rounded-lg border border-[#e2e5ea] px-3 text-center font-mono text-[11px] text-[#6b7280] dark:border-[#252a34]">
                                No cross-store deal found
                              </div>
                            )
                          ) : (
                            <button
                              type="button"
                              onClick={() => checkCheapestDeal(item.appid)}
                              className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-[#e2e5ea] bg-[#f8f9fb] px-3 text-[11px] font-medium leading-none text-[#4b5563] transition-colors hover:border-[#cfd5de] hover:text-[#0f1115] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2] dark:hover:border-[#323946] dark:hover:text-[#f0f2f5]"
                            >
                              <Tag className="h-3.5 w-3.5" />
                              <span>Check Cheapest Deal</span>
                            </button>
                          )}

                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => toggleWishlist(item.appid, item.inWishlist, "new_game")}
                            className={cn(
                              "inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg px-3.5 text-xs font-medium leading-none transition-colors disabled:opacity-60",
                              item.inWishlist
                                ? "border border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                                : "bg-[#3b82f6] text-white shadow-sm shadow-blue-500/20 hover:bg-[#2563eb] active:scale-[0.98] dark:bg-[#3b82f6] dark:text-white dark:hover:bg-[#2563eb]"
                            )}
                          >
                            {busy ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : item.inWishlist ? (
                              <BookmarkCheck className="h-4 w-4" />
                            ) : (
                              <Bookmark className="h-4 w-4" />
                            )}
                            <span>
                              {item.inWishlist ? "Saved to Squad Wishlist" : "Save to Squad Wishlist"}
                            </span>
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </motion.div>
        ) : tab === "advisor" ? (
          <motion.div
            key="advisor"
            initial={{ opacity: 0, x: tabDir * 18 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: tabDir * -18 }}
            transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-4"
          >
            <div className="rounded-xl border border-[#e2e5ea] bg-white p-5 dark:border-[#252a34] dark:bg-[#111318]">
              <div className="flex items-center gap-2 text-base font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
                <CopyPlus className="h-5 w-5 text-amber-500" />
                <span>Single-Copy Co-op Advisor</span>
              </div>
              <p className="mt-1 text-sm text-[#4b5563] dark:text-[#9aa3b2]">
                These Online Co-op games in your Steam Family currently have only{" "}
                <strong className="font-mono text-[#0f1115] dark:text-[#f0f2f5]">1 copy</strong>{" "}
                and do <strong>not</strong> support Remote Play Together. Bookmark them to grab extra
                copies during the next Steam Sale.
              </p>
            </div>

            {singleCopyAdvisor.length === 0 ? (
              <div className="rounded-xl border border-[#e2e5ea] bg-white p-8 text-center text-sm text-[#6b7280] dark:border-[#252a34] dark:bg-[#111318] dark:text-[#9aa3b2]">
                No single-copy Online Co-op bottlenecks found in your library.
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {singleCopyAdvisor.map((g) => {
                  const busy = wishlistBusyId === g.appid;
                  return (
                    <article
                      key={g.appid}
                      className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-[#e2e5ea] bg-white dark:border-[#252a34] dark:bg-[#111318]"
                    >
                      <div className="aspect-[460/215] w-full overflow-hidden border-b border-[#e2e5ea] bg-[#0a0b0e] dark:border-[#252a34]">
                        <GameHeaderImg src={g.headerImage} alt={g.name} />
                      </div>
                      <div className="flex min-w-0 flex-1 flex-col p-4">
                        <h3 className="truncate text-[15px] font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
                          {g.name}
                        </h3>
                        <p className="mt-1 font-mono text-xs text-amber-600 dark:text-amber-400">
                          1 copy in family · Playtime {formatPlaytime(g.playtimeMinutes)}
                        </p>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => toggleWishlist(g.appid, g.inWishlist, "need_extra_copy")}
                          className={cn(
                            "mt-4 inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg px-3.5 text-xs font-medium leading-none transition-colors disabled:opacity-60",
                            g.inWishlist
                              ? "border border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-400"
                              : "bg-[#3b82f6] text-white shadow-sm shadow-blue-500/20 hover:bg-[#2563eb] active:scale-[0.98] dark:bg-[#3b82f6] dark:text-white dark:hover:bg-[#2563eb]"
                          )}
                        >
                          {busy ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : g.inWishlist ? (
                            <BookmarkCheck className="h-4 w-4" />
                          ) : (
                            <CopyPlus className="h-4 w-4" />
                          )}
                          <span>
                            {g.inWishlist ? "On Squad Sale Watch" : "Track for Extra Copy"}
                          </span>
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </motion.div>
        ) : (
          <motion.div
            key="wishlist"
            initial={{ opacity: 0, x: tabDir * 18 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: tabDir * -18 }}
            transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-6"
          >
            <div>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="text-base font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
                    Friends&apos; Steam Wishlists ({friendsWishlist.length})
                  </h2>
                  <p className="text-xs text-[#6b7280] dark:text-[#9aa3b2]">
                    Public Steam wishlists across synced accounts (30-min cache) via IWishlistService.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={friendsWishlistLoading}
                  onClick={() => loadFriendsWishlist(true)}
                  className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg border border-[#e2e5ea] bg-white px-3.5 text-xs font-medium leading-none text-[#0f1115] transition-colors hover:border-[#cfd5de] disabled:opacity-50 dark:border-[#252a34] dark:bg-[#111318] dark:text-[#f0f2f5] dark:hover:border-[#323946]"
                >
                  <RefreshCw className={cn("h-3.5 w-3.5", friendsWishlistLoading && "animate-spin")} />
                  <span>Refresh</span>
                </button>
              </div>
              {friendsWishlistLoading ? (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {Array.from({ length: 3 }).map((_, idx) => (
                    <div
                      key={idx}
                      className="h-44 shimmer rounded-xl border border-[#e2e5ea] bg-white dark:border-[#252a34] dark:bg-[#111318]"
                    />
                  ))}
                </div>
              ) : friendsWishlist.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#cfd5de] p-8 text-center text-sm text-[#6b7280] dark:border-[#323946] dark:text-[#9aa3b2]">
                  No public Steam wishlists found on synced accounts.
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {friendsWishlist.map((fw) => (
                    <a
                      key={fw.appid}
                      href={`https://store.steampowered.com/app/${fw.appid}`}
                      target="_blank"
                      rel="noreferrer"
                      className="min-w-0 overflow-hidden rounded-xl border border-[#e2e5ea] bg-white transition-colors hover:border-[#cfd5de] dark:border-[#252a34] dark:bg-[#111318] dark:hover:border-[#323946]"
                    >
                      <div className="aspect-[460/215] w-full overflow-hidden border-b border-[#e2e5ea] bg-[#0a0b0e] dark:border-[#252a34]">
                        <GameHeaderImg src={fw.headerImage} alt={fw.name} />
                      </div>
                      <div className="min-w-0 p-3.5">
                        <div className="flex min-w-0 items-center justify-between gap-2">
                          <h3 className="truncate text-sm font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
                            {fw.name}
                          </h3>
                          <span className="inline-flex h-5 shrink-0 items-center justify-center rounded-md border border-[#e2e5ea] bg-[#f3f4f6] px-2 font-mono text-[10px] font-medium leading-none text-[#4b5563] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2]">
                            {fw.friendCount} {fw.friendCount > 1 ? "friends" : "friend"}
                          </span>
                        </div>
                        <p className="mt-1 truncate text-[11px] text-[#6b7280] dark:text-[#9aa3b2]">
                          {fw.friends.map((f) => f.displayName).join(", ")}
                        </p>
                      </div>
                    </a>
                  ))}
                </div>
              )}
            </div>

            {wishlistItems.length === 0 ? (
              <div className="rounded-xl border border-[#e2e5ea] bg-white p-10 text-center dark:border-[#252a34] dark:bg-[#111318]">
                <p className="text-base font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
                  Your Squad Wishlist is empty
                </p>
                <p className="mt-1 text-sm text-[#6b7280] dark:text-[#9aa3b2]">
                  Bookmark unowned recommendations or single-copy co-op titles to watch for Steam sales.
                </p>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {wishlistItems.map((item) => {
                  const busy = wishlistBusyId === item.appid;
                  return (
                    <article
                      key={item.appid}
                      className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-[#e2e5ea] bg-white dark:border-[#252a34] dark:bg-[#111318]"
                    >
                      <div className="aspect-[460/215] w-full overflow-hidden border-b border-[#e2e5ea] bg-[#0a0b0e] dark:border-[#252a34]">
                        <GameHeaderImg src={item.headerImage} alt={item.name} />
                      </div>
                      <div className="flex min-w-0 flex-1 flex-col p-4">
                        <div className="flex min-w-0 items-start justify-between gap-2">
                          <h3 className="truncate text-[15px] font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
                            {item.name}
                          </h3>
                          <span className="inline-flex h-5 shrink-0 items-center justify-center rounded border border-amber-500/30 bg-amber-500/10 px-2 font-mono text-[10px] font-medium leading-none uppercase text-amber-700 dark:text-amber-400">
                            {item.reason === "need_extra_copy" ? "2nd Copy" : "New Game"}
                          </span>
                        </div>
                        <div className="mt-2 flex items-center gap-2 font-mono text-xs text-[#4b5563] dark:text-[#9aa3b2]">
                          <span>{formatThb(item.priceThb)}</span>
                          {item.discountPct > 0 ? (
                            <span className="text-emerald-600 dark:text-emerald-400">
                              (-{item.discountPct}%)
                            </span>
                          ) : null}
                        </div>
                        <div className="mt-4 flex items-center gap-2">
                          <a
                            href={`https://store.steampowered.com/app/${item.appid}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#0f1115] px-3 text-xs font-medium leading-none text-white transition-colors hover:bg-zinc-800 dark:bg-[#f0f2f5] dark:text-[#0a0b0e] dark:hover:bg-white"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            <span>Steam Store</span>
                          </a>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => toggleWishlist(item.appid, true, "new_game")}
                            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-rose-500/30 text-rose-600 transition-colors hover:bg-rose-500/10 disabled:opacity-50 dark:text-rose-400"
                            title="Remove from wishlist"
                          >
                            {busy ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Trash2 className="h-4 w-4" />
                            )}
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </motion.div>
        )}
        </AnimatePresence>
      </section>
    </div>
  );
}
