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
import { ColorSwipeHeading } from "@/components/motion/ColorSwipeHeading";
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
    <div className="relative min-h-[calc(100dvh-4rem)] bg-[#f8f9fb] pb-24 dark:bg-[#0a0b0e]">
      <section className="relative overflow-hidden border-b border-[#e2e5ea] bg-white pt-8 pb-8 dark:border-[#252a34] dark:bg-[#0d0f13]">
        <MeshGradientBackdrop intensity="subtle" />
        <div className="relative z-10 mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0">
              <div className="inline-flex h-7 items-center gap-2 rounded-md border border-[#e2e5ea] bg-[#f8f9fb] px-2.5 font-mono text-[11px] font-medium leading-none text-[#4b5563] dark:border-[#252a34] dark:bg-[#111318] dark:text-[#9aa3b2]">
                <Gift className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                <span>Auto-Fetched Giveaways · Epic &amp; CheapShark</span>
              </div>
              <ColorSwipeHeading
                as="h1"
                accent="amber"
                className="mt-3 text-3xl font-semibold tracking-tight text-[#0f1115] dark:text-[#f0f2f5] sm:text-4xl"
              >
                Free Games Radar
              </ColorSwipeHeading>
              <p className="mt-1.5 text-sm text-[#4b5563] dark:text-[#9aa3b2]">
                Weekly 100%-off games from Epic Games Store, Steam, and GOG.
                Track who in the squad already claimed each giveaway.
              </p>
            </div>

            <button
              type="button"
              disabled={refreshing}
              onClick={() => loadFree(true)}
              className="inline-flex h-10 shrink-0 items-center gap-2 rounded-lg border border-[#e2e5ea] bg-white px-4 text-xs font-medium leading-none text-[#0f1115] transition-colors hover:border-[#cfd5de] hover:bg-[#f8f9fb] disabled:opacity-50 dark:border-[#252a34] dark:bg-[#111318] dark:text-[#f0f2f5] dark:hover:border-[#323946] dark:hover:bg-[#171a21]"
            >
              <RefreshCw className={cn("h-3.5 w-3.5", refreshing && "animate-spin")} />
              <span>{refreshing ? "Refreshing..." : "Refresh Feed"}</span>
            </button>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 pt-6 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e2e5ea] bg-white p-4 dark:border-[#252a34] dark:bg-[#111318]">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            {(["active", "upcoming"] as const).map((tKey) => (
              <button
                key={tKey}
                type="button"
                onClick={() => setTab(tKey)}
                className={cn(
                  "inline-flex h-10 items-center rounded-lg border px-3.5 text-xs font-medium leading-none transition-colors",
                  tab === tKey
                    ? "border-blue-500/50 bg-blue-500/12 text-blue-600 dark:border-blue-400/50 dark:bg-blue-500/15 dark:text-blue-400"
                    : "border-[#e2e5ea] bg-[#f8f9fb] text-[#4b5563] hover:border-[#cfd5de] hover:text-[#0f1115] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2] dark:hover:border-[#323946] dark:hover:text-[#f0f2f5]"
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
                "inline-flex h-10 items-center rounded-lg border px-3.5 text-xs font-medium leading-none transition-colors",
                coopOnly
                  ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                  : "border-[#e2e5ea] bg-[#f8f9fb] text-[#4b5563] hover:border-[#cfd5de] hover:text-[#0f1115] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2] dark:hover:border-[#323946] dark:hover:text-[#f0f2f5]"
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
            className="h-10 w-full min-w-0 rounded-lg border border-[#e2e5ea] bg-[#f8f9fb] px-3.5 text-sm leading-none text-[#0f1115] placeholder:text-[#6b7280] focus:border-[#3b82f6] focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/15 sm:w-64 dark:border-[#252a34] dark:bg-[#0a0b0e] dark:text-[#f0f2f5]"
          />
        </div>

        {error ? (
          <div className="mt-4 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-400">
            {error}
          </div>
        ) : null}

        {loading ? (
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="h-64 shimmer rounded-xl border border-[#e2e5ea] bg-white dark:border-[#252a34] dark:bg-[#111318]"
              />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="mt-6 rounded-xl border border-[#e2e5ea] bg-white p-10 text-center text-sm text-[#6b7280] dark:border-[#252a34] dark:bg-[#111318] dark:text-[#9aa3b2]">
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
                  className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-[#e2e5ea] bg-white transition-colors hover:-translate-y-0.5 hover:border-blue-500/40 dark:border-[#252a34] dark:bg-[#111318] dark:hover:border-blue-500/40"
                >
                  <div className="relative aspect-[16/9] w-full border-b border-[#e2e5ea] bg-[#0a0b0e] dark:border-[#252a34]">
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
                      <span className="inline-flex h-5 items-center justify-center rounded-md border border-white/10 bg-[#0a0b0e]/85 px-2 font-mono text-[10px] font-medium leading-none uppercase text-[#f0f2f5]">
                        {item.store}
                      </span>
                      {item.ownedOnSteam ? (
                        <span className="inline-flex h-5 items-center justify-center rounded-md border border-white/10 bg-[#171a21]/90 px-2 font-mono text-[10px] font-medium leading-none text-[#f0f2f5]">
                          Owned on Steam
                        </span>
                      ) : null}
                    </div>
                    {item.originalPriceText ? (
                      <span className="absolute top-2.5 right-2.5 inline-flex h-5 items-center justify-center rounded-md bg-emerald-500 px-2 font-mono text-[10px] font-semibold leading-none text-[#0a0b0e] line-through">
                        {item.originalPriceText}
                      </span>
                    ) : null}
                  </div>

                  <div className="flex min-w-0 flex-1 flex-col p-4">
                    <h2 className="truncate text-[15px] font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
                      {item.title}
                    </h2>
                    <div className="mt-1.5 flex items-center gap-3 font-mono text-[11px] text-[#6b7280] dark:text-[#9aa3b2]">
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
                      <div className="mt-2.5 flex min-w-0 items-center gap-1.5 text-[11px] text-[#4b5563] dark:text-[#9aa3b2]">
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
                        className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#3b82f6] px-3 text-xs font-medium leading-none text-white shadow-sm shadow-blue-500/20 transition-all hover:bg-[#2563eb] active:scale-[0.98]"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span>{item.isUpcoming ? "Preview" : "Claim Now"}</span>
                      </a>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => toggleClaim(item.id)}
                        className={cn(
                          "inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium leading-none transition-colors disabled:opacity-60",
                          iClaimed
                            ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                            : "border-[#e2e5ea] bg-[#f8f9fb] text-[#4b5563] hover:border-[#cfd5de] hover:text-[#0f1115] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2] dark:hover:border-[#323946] dark:hover:text-[#f0f2f5]"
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
