"use client";

import React from "react";
import Link from "next/link";
import { Calendar, Clock, Crown, Play, Star, Users } from "lucide-react";
import { GameHeaderImg } from "@/components/ui/GameHeaderImg";
import {
  LocalCoopBadge,
  OnlineCoopBadge,
  RemotePlayBadge,
  SelfHostableBadge,
} from "@/components/ui/RemotePlayBadge";
import { cn, formatPlaytime } from "@/lib/utils";
import type { LibraryGameItem } from "./types";

interface LibraryTableProps {
  games: LibraryGameItem[];
  onTagClick?: (name: string) => void;
}

function reviewBadgeClass(reviewPct: number): string {
  if (reviewPct >= 80) {
    return "border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:border-emerald-400/30 dark:bg-emerald-400/15 dark:text-emerald-300";
  }
  if (reviewPct >= 60) {
    return "border-amber-500/30 bg-amber-500/15 text-amber-700 dark:border-amber-400/30 dark:bg-amber-400/15 dark:text-amber-300";
  }
  return "border-rose-500/30 bg-rose-500/15 text-rose-700 dark:border-rose-400/30 dark:bg-rose-400/15 dark:text-rose-300";
}

function isFamilyHeadOwner(game: LibraryGameItem): boolean {
  return Boolean(game.owners?.some((o) => o.isPrimary || o.userRole === "host"));
}

export function LibraryTable({ games, onTagClick }: LibraryTableProps) {
  return (
    <div className="bento-card overflow-x-auto rounded-2xl">
      <table className="w-full table-auto text-left text-sm">
        <thead className="border-b border-slate-200/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:text-slate-400">
          <tr>
            <th className="px-3 py-3 sm:px-4">Game</th>
            <th className="hidden px-3 py-3 text-center sm:table-cell">Reviews</th>
            <th className="hidden px-3 py-3 md:table-cell">Owners</th>
            <th className="hidden px-3 py-3 lg:table-cell">Playtime</th>
            <th className="hidden px-3 py-3 xl:table-cell">Release Date</th>
            <th className="px-3 py-3 text-right sm:px-4">Launch</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/70">
          {games.map((g) => {
            const headOwns = isFamilyHeadOwner(g);
            const ownerPreview =
              g.ownerNames.length > 0
                ? g.ownerNames.slice(0, 2).join(", ") +
                  (g.ownerNames.length > 2 ? ` +${g.ownerNames.length - 2}` : "")
                : g.source === "own"
                  ? "Owned"
                  : "Family Shared";

            const copyLabel = `${g.copyCount} ${g.copyCount === 1 ? "copy" : "copies"}`;
            const playtimeText = formatPlaytime(g.playtimeMinutes);

            return (
              <tr
                key={g.appid}
                className="group transition hover:bg-slate-50/85 dark:hover:bg-slate-800/40"
              >
                <td className="min-w-0 px-3 py-2.5 align-middle sm:px-4 sm:py-3">
                  <div className="flex min-w-0 items-center gap-3 sm:gap-3.5">
                    <Link
                      href={`/games/${g.appid}`}
                      className="relative block h-[43px] w-[92px] shrink-0 overflow-hidden rounded-lg bg-slate-900 aspect-[460/215] sm:h-[56px] sm:w-[120px]"
                    >
                      <GameHeaderImg
                        src={g.headerImage}
                        alt={g.name}
                        className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                      />
                    </Link>

                    <div className="min-w-0 flex-1 overflow-hidden">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <Link
                          href={`/games/${g.appid}`}
                          className="truncate font-display text-sm font-bold text-slate-900 transition hover:text-indigo-500 dark:text-white dark:hover:text-indigo-300 sm:text-[15px]"
                          title={g.name}
                        >
                          {g.name}
                        </Link>
                        {g.reviewPct !== null ? (
                          <span
                            className={cn(
                              "inline-flex shrink-0 items-center gap-0.5 rounded-full border px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none sm:hidden",
                              reviewBadgeClass(g.reviewPct)
                            )}
                          >
                            {g.reviewPct}%
                          </span>
                        ) : null}
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-1">
                        {g.remotePlayTogether ? <RemotePlayBadge compact /> : null}
                        {g.onlineCoop ? <OnlineCoopBadge copyCount={g.copyCount} /> : null}
                        {g.localCoop && !g.remotePlayTogether ? <LocalCoopBadge /> : null}
                        {g.hostableServer ? (
                          <SelfHostableBadge
                            compact
                            serverStatus={g.activeServer?.status ?? null}
                          />
                        ) : null}
                      </div>

                      {g.tags.length > 0 ? (
                        <div className="mt-1.5 flex flex-wrap items-center gap-1">
                          {g.tags.slice(0, 3).map((t) =>
                            onTagClick ? (
                              <button
                                key={t.name}
                                type="button"
                                onClick={() => onTagClick(t.name)}
                                className="max-w-[140px] truncate rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium leading-tight text-slate-600 transition hover:bg-indigo-500/15 hover:text-indigo-600 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:text-indigo-300"
                              >
                                {t.name}
                              </button>
                            ) : (
                              <span
                                key={t.name}
                                className="max-w-[140px] truncate rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium leading-tight text-slate-600 dark:bg-slate-800/80 dark:text-slate-300"
                              >
                                {t.name}
                              </span>
                            )
                          )}
                        </div>
                      ) : null}

                      <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400 md:hidden">
                        <span
                          className="inline-flex min-w-0 items-center gap-1"
                          title={g.ownerNames.join(", ")}
                        >
                          {headOwns ? (
                            <Crown className="h-3 w-3 shrink-0 text-amber-500" />
                          ) : (
                            <Users className="h-3 w-3 shrink-0" />
                          )}
                          <span className="shrink-0 font-mono font-semibold text-slate-700 dark:text-slate-200">
                            {g.copyCount}x
                          </span>
                          <span className="max-w-[140px] truncate">{ownerPreview}</span>
                        </span>
                        <span className="inline-flex shrink-0 items-center gap-1 font-mono lg:hidden">
                          <Clock className="h-3 w-3 shrink-0" />
                          <span>{playtimeText}</span>
                        </span>
                      </div>
                    </div>
                  </div>
                </td>

                <td className="hidden whitespace-nowrap px-3 py-3 text-center align-middle sm:table-cell">
                  {g.reviewPct !== null ? (
                    <span
                      className={cn(
                        "inline-flex h-6 items-center gap-1 rounded-full border px-2.5 font-mono text-xs font-semibold leading-none",
                        reviewBadgeClass(g.reviewPct)
                      )}
                      title={`${g.reviewPct}% positive reviews`}
                    >
                      <Star className="h-3 w-3 shrink-0 fill-current opacity-80" />
                      <span>{g.reviewPct}%</span>
                    </span>
                  ) : (
                    <span className="font-mono text-xs text-slate-400 dark:text-slate-500">—</span>
                  )}
                </td>

                <td className="hidden max-w-[200px] px-3 py-3 align-middle md:table-cell">
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <div className="inline-flex items-center gap-1.5">
                      <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold leading-none text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                        {copyLabel}
                      </span>
                      <span
                        className={cn(
                          "rounded-md px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase leading-none",
                          g.source === "own"
                            ? "bg-indigo-500/12 text-indigo-700 dark:bg-indigo-400/15 dark:text-indigo-300"
                            : "bg-amber-500/15 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300"
                        )}
                      >
                        {g.source === "own" ? "OWN" : "FAMILY"}
                      </span>
                    </div>
                    <span
                      className="inline-flex min-w-0 items-center gap-1 text-xs text-slate-600 dark:text-slate-300"
                      title={g.ownerNames.join(", ")}
                    >
                      {headOwns ? (
                        <Crown
                          className="h-3.5 w-3.5 shrink-0 text-amber-500"
                          aria-label="Owned by Family Head"
                        />
                      ) : (
                        <Users className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      )}
                      <span className="truncate">{ownerPreview}</span>
                    </span>
                  </div>
                </td>

                <td className="hidden whitespace-nowrap px-3 py-3 align-middle font-mono text-xs text-slate-600 dark:text-slate-300 lg:table-cell">
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span>{playtimeText}</span>
                  </span>
                </td>

                <td className="hidden whitespace-nowrap px-3 py-3 align-middle font-mono text-xs text-slate-500 dark:text-slate-400 xl:table-cell">
                  {g.releaseDate ? (
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span>{g.releaseDate}</span>
                    </span>
                  ) : (
                    <span>—</span>
                  )}
                </td>

                <td className="whitespace-nowrap px-3 py-3 text-right align-middle sm:px-4">
                  <a
                    href={`steam://run/${g.appid}`}
                    title={`Launch ${g.name} in Steam`}
                    className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg bg-indigo-600/12 px-2.5 text-xs font-semibold leading-none text-indigo-600 transition hover:bg-indigo-600 hover:text-white dark:bg-indigo-500/20 dark:text-indigo-300 dark:hover:bg-indigo-500 dark:hover:text-white sm:px-3"
                  >
                    <Play className="h-3 w-3 shrink-0 fill-current" />
                    <span className="hidden sm:inline">Launch</span>
                  </a>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
