"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Check,
  Clock,
  ExternalLink,
  Gift,
  Loader2,
  RefreshCw,
  Users,
} from "lucide-react";
import { MeshGradientBackdrop } from "@/components/visuals/MeshGradientBackdrop";
import { CustomSelect } from "@/components/ui/CustomSelect";
import { cn } from "@/lib/utils";

interface FreeGameItem {
  id: string;
  title: string;
  store: string;
  url: string;
  imageUrl: string | null;
  isCoop: boolean;
  originalPriceText: string | null;
  startsAt: number | null;
  expiresAt: number | null;
  isUpcoming: boolean;
  ownedOnSteam: boolean;
  claimedBy: string[];
}

const STORE_OPTIONS = [
  { value: "all", label: "All Stores" },
  { value: "epic", label: "Epic" },
  { value: "steam", label: "Steam" },
  { value: "gog", label: "GOG" },
  { value: "other", label: "Other" },
];

function formatExpiry(
  expiresAt: number | null,
  isUpcoming: boolean,
  startsAt: number | null
): string {
  const target = isUpcoming ? startsAt : expiresAt;
  if (!target) return "Limited time";
  const diffHours = Math.round((target - Date.now()) / (60 * 60 * 1000));
  if (diffHours <= 0) return isUpcoming ? "Starting soon" : "Ending soon";
  if (diffHours < 24) return isUpcoming ? `Free in ${diffHours}h` : `${diffHours}h left`;
  const days = Math.round(diffHours / 24);
  return isUpcoming ? `Free in ${days}d` : `${days}d left`;
}

export default function FreeGamesPage() {
  const [items, setItems] = useState<FreeGameItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [storeFilter, setStoreFilter] = useState<"all" | "epic" | "steam" | "gog" | "other">("all");
  const [tab, setTab] = useState<"active" | "upcoming">("active");
  const [coopOnly, setCoopOnly] = useState(false);
  const [nickname, setNickname] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const saved = window.localStorage.getItem("squad-deck-nickname");
    if (saved) setNickname(saved);
  }, []);

  const loadFree = useCallback(async (force = false) => {
    if (force) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/free-games${force ? "?refresh=1" : ""}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load free games");
      setItems(data.items || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load free games");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadFree(false);
  }, [loadFree]);

  const toggleClaim = async (id: string) => {
    const clean = nickname.trim();
    if (!clean) {
      setError("Enter your nickname first so the squad knows who claimed it.");
      return;
    }
    window.localStorage.setItem("squad-deck-nickname", clean);
    setError(null);
    setClaimingId(id);
    try {
      const res = await fetch("/api/free-games/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ freeGameId: id, claimerName: clean }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || "Could not update claim status");
      }
      await loadFree(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update claim");
    } finally {
      setClaimingId(null);
    }
  };

  const filtered = items.filter((item) => {
    if (tab === "active" && item.isUpcoming) return false;
    if (tab === "upcoming" && !item.isUpcoming) return false;
    if (storeFilter !== "all" && item.store !== storeFilter) return false;
    if (coopOnly && !item.isCoop) return false;
    return true;
  });

  return (
    <div className="relative min-h-screen pb-24">
      <MeshGradientBackdrop intensity="subtle" />

      <div className="relative z-10 mx-auto max-w-6xl px-4 pt-8 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              <Gift className="h-3.5 w-3.5" />
              <span>Auto-Fetched Giveaways · Epic &amp; CheapShark</span>
            </div>
            <h1 className="mt-3 font-display text-3xl font-bold text-slate-900 dark:text-white sm:text-4xl">
              Free Games Radar
            </h1>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
              Weekly 100%-off games from Epic Games Store, Steam, and GOG.
              Track who in the squad already claimed each giveaway.
            </p>
          </div>

          <button
            type="button"
            disabled={refreshing}
            onClick={() => loadFree(true)}
            className="inline-flex h-10 shrink-0 items-center gap-2 rounded-xl border border-slate-300 bg-white/85 px-4 text-xs font-semibold leading-none text-slate-700 hover:border-indigo-400 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900/80 dark:text-slate-200"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", refreshing && "animate-spin")} />
            <span>{refreshing ? "Refreshing..." : "Refresh Feed"}</span>
          </button>
        </div>

        {/* Nickname + Filters */}
        <div className="bento-card mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            {(["active", "upcoming"] as const).map((tKey) => (
              <button
                key={tKey}
                type="button"
                onClick={() => setTab(tKey)}
                className={cn(
                  "inline-flex h-10 items-center rounded-xl px-3.5 text-xs font-semibold leading-none transition",
                  tab === tKey
                    ? "bg-indigo-600 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200/80 dark:bg-slate-800 dark:text-slate-300"
                )}
              >
                {tKey === "active" ? "Free Now" : "Upcoming"}
              </button>
            ))}

            <CustomSelect
              ariaLabel="Filter by store"
              value={storeFilter}
              onChange={(v) => setStoreFilter(v as typeof storeFilter)}
              options={STORE_OPTIONS}
              className="w-36"
            />

            <button
              type="button"
              onClick={() => setCoopOnly((v) => !v)}
              className={cn(
                "inline-flex h-10 items-center rounded-xl border px-3.5 text-xs font-semibold leading-none transition",
                coopOnly
                  ? "border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                  : "border-slate-200 bg-white/70 text-slate-600 hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-300"
              )}
            >
              Co-op Hints
            </button>
          </div>

          <input
            type="text"
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            placeholder="Your nickname to mark claimed..."
            className="h-10 w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3.5 text-sm leading-none focus:border-indigo-500 focus:outline-none sm:w-64 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          />
        </div>

        {error ? (
          <div className="mt-4 rounded-xl bg-rose-500/15 px-4 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300">
            {error}
          </div>
        ) : null}

        {loading ? (
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="h-64 animate-pulse rounded-2xl bg-slate-200/50 dark:bg-slate-800/40"
              />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="bento-card mt-6 rounded-3xl p-10 text-center text-sm text-slate-500 dark:text-slate-400">
            No matching free games found right now. Try switching filter or refreshing.
          </div>
        ) : (
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((item) => {
              const iClaimed =
                nickname.trim().length > 0 &&
                item.claimedBy.some(
                  (n) => n.toLowerCase() === nickname.trim().toLowerCase()
                );
              const busy = claimingId === item.id;

              return (
                <article
                  key={item.id}
                  className="bento-card flex min-w-0 flex-col overflow-hidden rounded-2xl"
                >
                  <div className="relative aspect-[16/9] w-full bg-slate-900">
                    {item.imageUrl ? (
                      <img
                        src={item.imageUrl}
                        alt={item.title}
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover"
                      />
                    ) : null}
                    <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                      <span className="rounded-full bg-slate-950/85 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase text-white backdrop-blur-md">
                        {item.store}
                      </span>
                      {item.ownedOnSteam ? (
                        <span className="rounded-full bg-indigo-500/90 px-2 py-0.5 font-mono text-[10px] font-semibold text-white">
                          Owned on Steam
                        </span>
                      ) : null}
                    </div>
                    {item.originalPriceText ? (
                      <span className="absolute top-2.5 right-2.5 rounded-full bg-emerald-500 px-2 py-0.5 font-mono text-[10px] font-bold text-slate-950 line-through">
                        {item.originalPriceText}
                      </span>
                    ) : null}
                  </div>

                  <div className="flex min-w-0 flex-1 flex-col p-4">
                    <h2 className="truncate font-display text-base font-bold text-slate-900 dark:text-white">
                      {item.title}
                    </h2>
                    <div className="mt-1.5 flex items-center gap-3 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {formatExpiry(item.expiresAt, item.isUpcoming, item.startsAt)}
                      </span>
                      {item.isCoop ? (
                        <span className="text-emerald-600 dark:text-emerald-400">
                          Co-op / MP
                        </span>
                      ) : null}
                    </div>

                    {item.claimedBy.length > 0 ? (
                      <div className="mt-2.5 flex min-w-0 items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                        <Users className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                        <span className="truncate">
                          Claimed: {item.claimedBy.join(", ")}
                        </span>
                      </div>
                    ) : null}

                    <div className="mt-auto flex items-center gap-2 pt-4">
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-3 text-xs font-bold leading-none text-slate-950 hover:bg-emerald-400"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span>{item.isUpcoming ? "Preview" : "Claim Now"}</span>
                      </a>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => toggleClaim(item.id)}
                        className={cn(
                          "inline-flex h-10 shrink-0 items-center gap-1 rounded-xl border px-3 text-xs font-semibold leading-none transition disabled:opacity-60",
                          iClaimed
                            ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                            : "border-slate-200 text-slate-600 hover:border-indigo-400 dark:border-slate-700 dark:text-slate-300"
                        )}
                      >
                        {busy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Check className="h-3.5 w-3.5" />
                        )}
                        <span>{iClaimed ? "Claimed" : "Mark"}</span>
                      </button>
                    </div>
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
