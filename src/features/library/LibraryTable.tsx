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
    return "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:border-emerald-400/25 dark:bg-emerald-400/10 dark:text-emerald-400";
  }
  if (reviewPct >= 60) {
    return "border-amber-500/25 bg-amber-500/10 text-amber-700 dark:border-amber-400/25 dark:bg-amber-400/10 dark:text-amber-400";
  }
  return "border-rose-500/25 bg-rose-500/10 text-rose-700 dark:border-rose-400/25 dark:bg-rose-400/10 dark:text-rose-400";
}

function isFamilyHeadOwner(game: LibraryGameItem): boolean {
  return Boolean(game.owners?.some((o) => o.isPrimary || o.userRole === "host"));
}

export function LibraryTable({ games, onTagClick }: LibraryTableProps) {
  return (
    <div className="overflow-x-auto rounded-xl border border-[#e2e5ea] bg-white dark:border-[#252a34] dark:bg-[#111318]">
      <table className="w-full table-auto text-left text-sm">
        <thead className="border-b border-[#e2e5ea] bg-[#f8f9fb] text-[11px] font-medium uppercase tracking-wider text-[#6b7280] dark:border-[#252a34] dark:bg-[#0d0f13] dark:text-[#6b7280]">
          <tr>
            <th className="px-3 py-2.5 sm:px-4">Game</th>
            <th className="hidden px-3 py-2.5 text-center sm:table-cell">Reviews</th>
            <th className="hidden px-3 py-2.5 md:table-cell">Owners</th>
            <th className="hidden px-3 py-2.5 lg:table-cell">Playtime</th>
            <th className="hidden px-3 py-2.5 xl:table-cell">Release Date</th>
            <th className="px-3 py-2.5 text-right sm:px-4">Launch</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#e2e5ea] dark:divide-[#252a34]">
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
                className="group transition-colors hover:bg-[#f8f9fb] dark:hover:bg-[#171a21]"
              >
                <td className="min-w-0 px-3 py-2.5 align-middle sm:px-4 sm:py-3">
                  <div className="flex min-w-0 items-center gap-3 sm:gap-3.5">
                    <Link
                      href={`/games/${g.appid}`}
                      className="relative block h-[43px] w-[92px] shrink-0 overflow-hidden rounded-lg border border-[#e2e5ea] bg-[#0a0b0e] aspect-[460/215] sm:h-[56px] sm:w-[120px] dark:border-[#252a34]"
                    >
                      <GameHeaderImg
                        src={g.headerImage}
                        alt={g.name}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                    </Link>

                    <div className="min-w-0 flex-1 overflow-hidden">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <Link
                          href={`/games/${g.appid}`}
                          className="truncate text-sm font-semibold text-[#0f1115] transition-colors hover:underline dark:text-[#f0f2f5] sm:text-[15px]"
                          title={g.name}
                        >
                          {g.name}
                        </Link>
                        {g.reviewPct !== null ? (
                          <span
                            className={cn(
                              "inline-flex shrink-0 items-center gap-0.5 rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-medium leading-none sm:hidden",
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
                                className="inline-flex h-[18px] max-w-[140px] items-center truncate rounded border border-[#e2e5ea] bg-[#f3f4f6] px-1.5 text-[10px] font-medium leading-none text-[#4b5563] transition-colors hover:border-[#cfd5de] hover:text-[#0f1115] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2] dark:hover:border-[#323946] dark:hover:text-[#f0f2f5]"
                              >
                                {t.name}
                              </button>
                            ) : (
                              <span
                                key={t.name}
                                className="inline-flex h-[18px] max-w-[140px] items-center truncate rounded border border-[#e2e5ea] bg-[#f3f4f6] px-1.5 text-[10px] font-medium leading-none text-[#4b5563] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2]"
                              >
                                {t.name}
                              </span>
                            )
                          )}
                        </div>
                      ) : null}

                      <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-[#6b7280] dark:text-[#9aa3b2] md:hidden">
                        <span
                          className="inline-flex min-w-0 items-center gap-1"
                          title={g.ownerNames.join(", ")}
                        >
                          {headOwns ? (
                            <Crown className="h-3 w-3 shrink-0 text-amber-500" />
                          ) : (
                            <Users className="h-3 w-3 shrink-0" />
                          )}
                          <span className="shrink-0 font-mono font-medium text-[#0f1115] dark:text-[#f0f2f5]">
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
                        "inline-flex h-6 items-center gap-1 rounded-md border px-2 font-mono text-xs font-medium leading-none",
                        reviewBadgeClass(g.reviewPct)
                      )}
                      title={`${g.reviewPct}% positive reviews`}
                    >
                      <Star className="h-3 w-3 shrink-0 fill-current opacity-80" />
                      <span>{g.reviewPct}%</span>
                    </span>
                  ) : (
                    <span className="font-mono text-xs text-[#6b7280]">—</span>
                  )}
                </td>

                <td className="hidden max-w-[200px] px-3 py-3 align-middle md:table-cell">
                  <div className="flex min-w-0 flex-col gap-1">
                    <div className="inline-flex items-center gap-1.5">
                      <span className="inline-flex h-5 items-center justify-center rounded border border-[#e2e5ea] bg-[#f3f4f6] px-1.5 font-mono text-[11px] font-medium leading-none text-[#0f1115] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#f0f2f5]">
                        {copyLabel}
                      </span>
                      <span className="inline-flex h-5 items-center justify-center rounded border border-[#e2e5ea] bg-transparent px-1.5 font-mono text-[10px] font-medium leading-none uppercase text-[#6b7280] dark:border-[#252a34] dark:text-[#9aa3b2]">
                        {g.source === "own" ? "OWN" : "FAMILY"}
                      </span>
                    </div>
                    <span
                      className="inline-flex min-w-0 items-center gap-1 text-xs text-[#4b5563] dark:text-[#9aa3b2]"
                      title={g.ownerNames.join(", ")}
                    >
                      {headOwns ? (
                        <Crown
                          className="h-3.5 w-3.5 shrink-0 text-amber-500"
                          aria-label="Owned by Family Head"
                        />
                      ) : (
                        <Users className="h-3.5 w-3.5 shrink-0 text-[#6b7280]" />
                      )}
                      <span className="truncate">{ownerPreview}</span>
                    </span>
                  </div>
                </td>

                <td className="hidden whitespace-nowrap px-3 py-3 align-middle font-mono text-xs text-[#4b5563] dark:text-[#9aa3b2] lg:table-cell">
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 shrink-0 text-[#6b7280]" />
                    <span>{playtimeText}</span>
                  </span>
                </td>

                <td className="hidden whitespace-nowrap px-3 py-3 align-middle font-mono text-xs text-[#6b7280] dark:text-[#9aa3b2] xl:table-cell">
                  {g.releaseDate ? (
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 shrink-0 text-[#6b7280]" />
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
                    className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-[#e2e5ea] bg-[#f8f9fb] px-2.5 text-xs font-medium leading-none text-[#0f1115] transition-colors active:scale-[0.98] hover:border-[#3b82f6] hover:bg-[#3b82f6] hover:text-white dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#f0f2f5] dark:hover:border-[#3b82f6] dark:hover:bg-[#3b82f6] dark:hover:text-white sm:px-3"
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
