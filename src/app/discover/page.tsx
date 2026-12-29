"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Bookmark,
  BookmarkCheck,
  Compass,
  Search,
  X,
  CopyPlus,
  ExternalLink,
  Flame,
  Radio,
  Sparkles,
  Tag,
  Trash2,
} from "lucide-react";
import { MeshGradientBackdrop } from "@/components/visuals/MeshGradientBackdrop";
import { AnimatedSvgWave } from "@/components/visuals/AnimatedSvgWave";
import { MouseParallaxLayer } from "@/components/visuals/MouseParallaxLayer";
import { GameHeaderImg } from "@/components/ui/GameHeaderImg";
import { RemotePlayBadge, OnlineCoopBadge } from "@/components/ui/RemotePlayBadge";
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

interface DealState {
  loading: boolean;
  found: boolean;
  storeName?: string;
  salePriceUsd?: number;
  normalPriceUsd?: number;
  savingsPct?: number;
  url?: string;
}

export default function DiscoverPage() {
  const abortRef = useRef<AbortController | null>(null);
  const [tab, setTab] = useState<"discover" | "advisor" | "wishlist">("discover");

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
  const [friendsWishlist, setFriendsWishlist] = useState<Array<{ appid: number; name: string; headerImage: string; friends: Array<{ steamId: string; displayName: string }>; friendCount: number }>>([]);
  const [friendsWishlistLoading, setFriendsWishlistLoading] = useState(false);

  useEffect(() => {
    if (tab !== "wishlist" || friendsWishlist.length > 0) return;
    setFriendsWishlistLoading(true);
    fetch("/api/wishlist/friends")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && Array.isArray(d.items)) setFriendsWishlist(d.items);
      })
      .catch(() => {})
      .finally(() => setFriendsWishlistLoading(false));
  }, [tab, friendsWishlist.length]);
  const [dealsByAppId, setDealsByAppId] = useState<Record<number, DealState>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(query.trim()), 320);
    return () => clearTimeout(t);
  }, [query]);

  const fetchDiscover = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (selectedTags.length > 0) params.set("tags", selectedTags.join(","));
      if (debouncedQuery) params.set("q", debouncedQuery);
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
      setWishlistItems(wishData.items || []);
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        setRecommendations([]);
      }
    } finally {
      if (abortRef.current === controller) setLoading(false);
    }
  }, [debouncedQuery, selectedTags, onSaleOnly, under300, remotePlayOnly, highReview]);

  useEffect(() => {
    fetchDiscover();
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
    if (currentlySaved) {
      await fetch(`/api/wishlist?appid=${appid}`, { method: "DELETE" });
    } else {
      await fetch("/api/wishlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ appid, reason }),
      });
    }
    await fetchDiscover();
  };

  const toggleTag = (t: string) => {
    setSelectedTags((prev) =>
      prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]
    );
  };

  return (
    <div className="min-h-screen pb-24">
      <section className="relative overflow-hidden border-b border-slate-200/60 pt-10 pb-20 dark:border-slate-800/60">
        <MeshGradientBackdrop intensity="subtle" />
        <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 font-mono text-xs font-semibold text-amber-700 dark:text-amber-300">
                <Compass className="h-3.5 w-3.5" />
                <span>Unowned Steam Recommender · THB Pricing</span>
              </div>
              <h1 className="mt-3 font-display text-3xl font-bold text-slate-900 dark:text-white sm:text-4xl">
                Games your squad doesn&apos;t own yet
              </h1>
              <p className="mt-2 max-w-2xl text-sm text-slate-600 dark:text-slate-300">
                Taste-matched from your family library&apos;s top tags with every already-owned
                AppID strictly excluded, plus live Thailand (THB) sale tracking and a Single-Copy
                Co-op Advisor.
              </p>
            </div>

            <MouseParallaxLayer depth={10}>
              <div className="inline-flex rounded-2xl border border-slate-200/90 bg-white/80 p-1 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/80">
                {[
                  {
                    id: "discover",
                    label: `Discover (${recommendations.length})`,
                  },
                  {
                    id: "advisor",
                    label: `1-Copy Advisor (${singleCopyAdvisor.length})`,
                  },
                  {
                    id: "wishlist",
                    label: `Friends Wishlist (${friendsWishlist.length || wishlistItems.length})`,
                  },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() =>
                      setTab(t.id as "discover" | "advisor" | "wishlist")
                    }
                    className={cn(
                      "rounded-xl px-3.5 py-2 text-xs font-semibold transition sm:text-sm",
                      tab === t.id
                        ? "bg-indigo-600 text-white shadow-xs"
                        : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                    )}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </MouseParallaxLayer>
          </div>
        </div>
        <AnimatedSvgWave className="absolute right-0 bottom-0 left-0 z-20" />
      </section>

      <section className="mx-auto mt-6 max-w-7xl px-4 sm:px-6 lg:px-8">
        {tab === "discover" ? (
          <>
            {/* Filter Controls */}
            <div className="bento-card mb-6 rounded-3xl p-4 sm:p-5">
              <div className="relative mb-3">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search Steam Store for any unowned game (e.g. Valheim, Core Keeper, Palworld)..."
                  className="w-full rounded-xl border border-slate-200 bg-white/90 py-2.5 pr-9 pl-10 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900/80 dark:text-white"
                />
                {query ? (
                  <button
                    type="button"
                    onClick={() => setQuery("")}
                    aria-label="Clear search"
                    className="absolute top-1/2 right-3 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    <X className="h-4 w-4" />
                  </button>
                ) : null}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setOnSaleOnly((v) => !v)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition",
                    onSaleOnly
                      ? "border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-300"
                      : "border-slate-200 bg-white/80 text-slate-700 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-300"
                  )}
                >
                  <Flame className="h-3.5 w-3.5" />
                  <span>On Sale Now</span>
                </button>

                <button
                  type="button"
                  onClick={() => setUnder300((v) => !v)}
                  className={cn(
                    "rounded-xl border px-3.5 py-2 font-mono text-xs font-semibold transition",
                    under300
                      ? "border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                      : "border-slate-200 bg-white/80 text-slate-700 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-300"
                  )}
                >
                  Under ฿300
                </button>

                <button
                  type="button"
                  onClick={() => setRemotePlayOnly((v) => !v)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition",
                    remotePlayOnly
                      ? "border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                      : "border-slate-200 bg-white/80 text-slate-700 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-300"
                  )}
                >
                  <Radio className="h-3.5 w-3.5" />
                  <span>Remote Play Together Only</span>
                </button>

                <button
                  type="button"
                  onClick={() => setHighReview((v) => !v)}
                  className={cn(
                    "rounded-xl border px-3.5 py-2 text-xs font-semibold transition",
                    highReview
                      ? "border-indigo-500 bg-indigo-500/15 text-indigo-700 dark:text-indigo-300"
                      : "border-slate-200 bg-white/80 text-slate-700 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-300"
                  )}
                >
                  High Review (85%+)
                </button>
              </div>

              {topLibraryTags.length > 0 ? (
                <div className="mt-3.5 flex flex-wrap items-center gap-1.5 border-t border-slate-200/70 pt-3.5 dark:border-slate-800/70">
                  <span className="mr-1 inline-flex items-center gap-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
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
                          "rounded-full border px-2.5 py-1 text-xs font-medium transition",
                          active
                            ? "border-indigo-500 bg-indigo-600 text-white"
                            : "border-slate-200 bg-white/75 text-slate-600 hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-300"
                        )}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>

            {/* Recommendation Cards */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {recommendations.map((item) => {
                const dealState = dealsByAppId[item.appid];
                return (
                <article
                  key={item.appid}
                  className="discover-card bento-card animate-fade-up flex flex-col overflow-hidden rounded-2xl shadow-xs"
                >
                  <div className="relative aspect-[460/215] w-full overflow-hidden bg-slate-900">
                    <GameHeaderImg src={item.headerImage} alt={item.name} />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-transparent to-transparent" />
                    <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
                      {item.discountPct > 0 ? (
                        <span className="rounded-lg bg-emerald-500 px-2 py-0.5 font-mono text-xs font-bold text-slate-950">
                          -{item.discountPct}%
                        </span>
                      ) : null}
                      <span className="rounded-lg bg-slate-950/85 px-2.5 py-0.5 font-mono text-xs font-bold text-white backdrop-blur-md">
                        {formatThb(item.priceThb)}
                      </span>
                    </div>
                    {item.reviewPct !== null ? (
                      <div className="absolute bottom-2.5 left-3 font-mono text-xs font-semibold text-emerald-300">
                        {item.reviewPct}% positive
                      </div>
                    ) : null}
                  </div>

                  <div className="flex flex-1 flex-col p-4">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                        {item.name}
                      </h3>
                      <a
                        href={`https://store.steampowered.com/app/${item.appid}`}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:border-indigo-400 hover:text-indigo-500 dark:border-slate-700"
                        title="Open on Steam Store"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>

                    <p className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-indigo-600 dark:text-indigo-300">
                      <Sparkles className="h-3.5 w-3.5 shrink-0" />
                      <span>{item.reason}</span>
                    </p>

                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {item.remotePlayTogether ? (
                        <RemotePlayBadge compact />
                      ) : null}
                      {item.onlineCoop ? <OnlineCoopBadge /> : null}
                    </div>

                    <div className="mt-3 flex flex-wrap gap-1">
                      {item.tags.slice(0, 4).map((t) => (
                        <span
                          key={t}
                          className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                        >
                          {t}
                        </span>
                      ))}
                    </div>

                    <div className="mt-auto space-y-2 pt-4">
                      {dealState ? (
                        dealState.loading ? (
                          <div className="rounded-xl border border-slate-200/80 px-3 py-1.5 text-center font-mono text-[11px] text-slate-500 dark:border-slate-700">
                            Checking CheapShark...
                          </div>
                        ) : dealState.found && dealState.url ? (
                          <a
                            href={dealState.url}
                            target="_blank"
                            rel="noreferrer"
                            className="flex items-center justify-between rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-1.5 font-mono text-[11px] font-semibold text-emerald-700 transition hover:bg-emerald-500/20 dark:text-emerald-300"
                          >
                            <span>Cheapest: {dealState.storeName}</span>
                            <span>
                              ${dealState.salePriceUsd?.toFixed(2)}
                              {dealState.savingsPct ? ` (-${dealState.savingsPct}%)` : ""}
                            </span>
                          </a>
                        ) : (
                          <div className="rounded-xl border border-slate-200/80 px-3 py-1.5 text-center font-mono text-[11px] text-slate-500 dark:border-slate-700">
                            No cross-store deal found
                          </div>
                        )
                      ) : (
                        <button
                          type="button"
                          onClick={() => checkCheapestDeal(item.appid)}
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white/70 px-3 py-1.5 text-[11px] font-semibold text-slate-600 transition hover:border-indigo-400 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-300"
                        >
                          <Tag className="h-3 w-3" />
                          <span>Check cheapest store</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          toggleWishlist(item.appid, item.inWishlist, "new_game")
                        }
                        className={cn(
                          "inline-flex w-full items-center justify-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition",
                          item.inWishlist
                            ? "border border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300"
                            : "bg-slate-900 text-white hover:bg-indigo-600 dark:bg-white dark:text-slate-950 dark:hover:bg-indigo-400"
                        )}
                      >
                        {item.inWishlist ? (
                          <>
                            <BookmarkCheck className="h-4 w-4" />
                            <span>Saved to Squad Wishlist</span>
                          </>
                        ) : (
                          <>
                            <Bookmark className="h-4 w-4" />
                            <span>Save to Squad Wishlist</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </article>
                );
              })}
            </div>
          </>
        ) : tab === "advisor" ? (
          <div className="space-y-4">
            <div className="bento-card rounded-2xl p-5">
              <div className="flex items-center gap-2 font-display text-lg font-bold text-slate-900 dark:text-white">
                <CopyPlus className="h-5 w-5 text-amber-500" />
                <span>Single-Copy Co-op Advisor</span>
              </div>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                These Online Co-op games in your Steam Family currently have only{" "}
                <strong className="font-mono">1 copy</strong> and do{" "}
                <strong>not</strong> support Remote Play Together. Bookmark them to grab extra
                copies during the next Steam Sale!
              </p>
            </div>

            {singleCopyAdvisor.length === 0 ? (
              <div className="bento-card rounded-2xl p-8 text-center text-sm text-slate-500">
                No single-copy Online Co-op bottlenecks found in your library.
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {singleCopyAdvisor.map((g) => (
                  <article
                    key={g.appid}
                    className="discover-card bento-card animate-fade-up flex flex-col overflow-hidden rounded-2xl"
                  >
                    <div className="aspect-[460/215] w-full overflow-hidden bg-slate-900">
                      <GameHeaderImg src={g.headerImage} alt={g.name} />
                    </div>
                    <div className="flex flex-1 flex-col p-4">
                      <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                        {g.name}
                      </h3>
                      <p className="mt-1 font-mono text-xs text-amber-600 dark:text-amber-300">
                        1 copy in family · Playtime {formatPlaytime(g.playtimeMinutes)}
                      </p>
                      <button
                        type="button"
                        onClick={() =>
                          toggleWishlist(
                            g.appid,
                            g.inWishlist,
                            "need_extra_copy"
                          )
                        }
                        className={cn(
                          "mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition",
                          g.inWishlist
                            ? "border border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300"
                            : "bg-indigo-600 text-white hover:bg-indigo-500"
                        )}
                      >
                        {g.inWishlist ? (
                          <>
                            <BookmarkCheck className="h-4 w-4" />
                            <span>On Squad Sale Watch</span>
                          </>
                        ) : (
                          <>
                            <CopyPlus className="h-4 w-4" />
                            <span>Track for Extra Copy</span>
                          </>
                        )}
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-6">
            <div>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                    Friends&apos; Steam Wishlists ({friendsWishlist.length})
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Live public Steam wishlists across your synced squad accounts via{" "}
                    <code className="font-mono">IWishlistService</code>.
                  </p>
                </div>
              </div>
              {friendsWishlistLoading ? (
                <div className="rounded-2xl border border-slate-200 bg-white/60 p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900/40">
                  Loading friends&apos; Steam wishlists...
                </div>
              ) : friendsWishlist.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 dark:border-slate-700">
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
                      className="bento-card overflow-hidden rounded-2xl transition hover:border-indigo-400"
                    >
                      <div className="aspect-[460/215] w-full overflow-hidden bg-slate-900">
                        <GameHeaderImg src={fw.headerImage} alt={fw.name} />
                      </div>
                      <div className="p-4">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="truncate font-display text-sm font-bold text-slate-900 dark:text-white">
                            {fw.name}
                          </h3>
                          <span className="shrink-0 rounded-full bg-indigo-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-indigo-600 dark:text-indigo-300">
                            {fw.friendCount} {fw.friendCount > 1 ? "friends" : "friend"}
                          </span>
                        </div>
                        <p className="mt-1 truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {fw.friends.map((f) => f.displayName).join(", ")}
                        </p>
                      </div>
                    </a>
                  ))}
                </div>
              )}
            </div>

            {wishlistItems.length === 0 ? (
              <div className="bento-card rounded-3xl p-10 text-center">
                <p className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  Your Squad Wishlist is empty
                </p>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  Bookmark unowned recommendations or single-copy co-op titles to watch for Steam
                  sales.
                </p>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {wishlistItems.map((item) => (
                  <article
                    key={item.appid}
                    className="discover-card bento-card animate-fade-up flex flex-col overflow-hidden rounded-2xl"
                  >
                    <div className="aspect-[460/215] w-full overflow-hidden bg-slate-900">
                      <GameHeaderImg src={item.headerImage} alt={item.name} />
                    </div>
                    <div className="flex flex-1 flex-col p-4">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                          {item.name}
                        </h3>
                        <span className="rounded-md bg-amber-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-amber-700 dark:text-amber-300">
                          {item.reason === "need_extra_copy"
                            ? "2nd Copy"
                            : "New Game"}
                        </span>
                      </div>
                      <div className="mt-2 flex items-center gap-2 font-mono text-xs text-slate-600 dark:text-slate-300">
                        <span>{formatThb(item.priceThb)}</span>
                        {item.discountPct > 0 ? (
                          <span className="text-emerald-500">
                            (-{item.discountPct}%)
                          </span>
                        ) : null}
                      </div>
                      <div className="mt-4 flex items-center gap-2">
                        <a
                          href={`https://store.steampowered.com/app/${item.appid}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-600 dark:bg-white dark:text-slate-950"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          <span>Steam Store</span>
                        </a>
                        <button
                          type="button"
                          onClick={() =>
                            toggleWishlist(item.appid, true, "new_game")
                          }
                          className="rounded-xl border border-rose-500/30 p-2 text-rose-500 hover:bg-rose-500/10"
                          title="Remove from wishlist"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
