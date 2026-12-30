"use client";

import React from "react";
import Link from "next/link";
import { Clock, Crown, ExternalLink, Users } from "lucide-react";
import { GameHeaderImg } from "@/components/ui/GameHeaderImg";
import {
  LocalCoopBadge,
  OnlineCoopBadge,
  RemotePlayBadge,
  SelfHostableBadge,
} from "@/components/ui/RemotePlayBadge";
import { cn, formatPlaytime } from "@/lib/utils";
import type { LibraryGameItem } from "./types";

interface LibraryCardProps {
  game: LibraryGameItem;
  onTagClick: (name: string) => void;
}

function reviewTextClass(reviewPct: number): string {
  if (reviewPct >= 80) return "text-emerald-400";
  if (reviewPct >= 60) return "text-amber-400";
  return "text-rose-400";
}

export function LibraryCard({ game, onTagClick }: LibraryCardProps) {
  const headOwns = Boolean(
    game.owners?.some((o) => o.isPrimary || o.userRole === "host")
  );

  return (
    <article className="group flex min-w-0 flex-col overflow-hidden rounded-xl border border-[#e2e5ea] bg-white transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-500/45 active:scale-[0.99] dark:border-[#252a34] dark:bg-[#111318] dark:hover:border-blue-500/45">
      <Link
        href={`/games/${game.appid}`}
        className="relative block aspect-[460/215] w-full overflow-hidden border-b border-[#e2e5ea] bg-[#0a0b0e] dark:border-[#252a34]"
      >
        <GameHeaderImg src={game.headerImage} alt={game.name} className="transition-transform duration-300 group-hover:scale-[1.03]" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0a0b0e]/80 via-transparent to-transparent" />

        <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
          <span className="inline-flex h-5 items-center justify-center rounded-md border border-white/10 bg-[#0a0b0e]/85 px-2 font-mono text-[11px] font-medium leading-none text-[#f0f2f5]">
            {game.copyCount} {game.copyCount === 1 ? "copy" : "copies"}
          </span>
          <span className="inline-flex h-5 items-center justify-center rounded-md border border-white/10 bg-[#171a21]/90 px-1.5 font-mono text-[10px] font-medium leading-none uppercase text-[#f0f2f5]">
            {game.source === "own" ? "OWN" : "FAMILY"}
          </span>
        </div>

        {game.reviewPct !== null ? (
          <div
            className={cn(
              "absolute bottom-2 left-3 font-mono text-xs font-medium",
              reviewTextClass(game.reviewPct)
            )}
          >
            {game.reviewPct}% positive
          </div>
        ) : null}
      </Link>

      <div className="flex min-w-0 flex-1 flex-col p-4">
        <div className="flex min-w-0 items-start justify-between gap-2">
          <Link
            href={`/games/${game.appid}`}
            title={game.name}
            className="min-w-0 truncate text-[15px] font-semibold text-[#0f1115] transition-colors hover:underline dark:text-[#f0f2f5]"
          >
            {game.name}
          </Link>
          <a
            href={`steam://run/${game.appid}`}
            title="Launch directly in Steam"
            aria-label={`Launch ${game.name} in Steam`}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#e2e5ea] bg-[#f8f9fb] text-[#4b5563] transition-all active:scale-[0.97] hover:border-blue-500/50 hover:text-blue-600 dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2] dark:hover:border-blue-500/50 dark:hover:text-blue-400"
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>

        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {game.remotePlayTogether ? <RemotePlayBadge compact /> : null}
          {game.onlineCoop ? <OnlineCoopBadge copyCount={game.copyCount} /> : null}
          {game.localCoop && !game.remotePlayTogether ? <LocalCoopBadge /> : null}
          {game.hostableServer ? (
            <SelfHostableBadge
              compact
              serverStatus={game.activeServer?.status ?? null}
            />
          ) : null}
        </div>

        <div className="mt-3 mb-3 flex flex-wrap gap-1">
          {game.tags.slice(0, 4).map((t) => (
            <button
              key={t.name}
              type="button"
              onClick={() => onTagClick(t.name)}
              className="inline-flex h-5 max-w-[160px] items-center truncate rounded border border-[#e2e5ea] bg-[#f3f4f6] px-2 text-[11px] font-medium leading-none text-[#4b5563] transition-colors hover:border-[#cfd5de] hover:text-[#0f1115] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2] dark:hover:border-[#323946] dark:hover:text-[#f0f2f5]"
            >
              {t.name}
            </button>
          ))}
        </div>

        <div className="mt-auto flex min-w-0 items-center justify-between gap-2 border-t border-[#e2e5ea] pt-3 text-xs text-[#6b7280] dark:border-[#252a34] dark:text-[#9aa3b2]">
          <span className="inline-flex shrink-0 items-center gap-1 font-mono">
            <Clock className="h-3.5 w-3.5 shrink-0" />
            <span>{formatPlaytime(game.playtimeMinutes)}</span>
          </span>
          <span
            className="inline-flex min-w-0 items-center gap-1"
            title={game.ownerNames.join(", ")}
          >
            {headOwns ? (
              <Crown
                className="h-3.5 w-3.5 shrink-0 text-amber-500"
                aria-label="Owned by Family Head"
              />
            ) : (
              <Users className="h-3.5 w-3.5 shrink-0" />
            )}
            <span className="truncate">
              {game.ownerNames.length > 0
                ? game.ownerNames.slice(0, 2).join(", ") +
                  (game.ownerNames.length > 2 ? ` +${game.ownerNames.length - 2}` : "")
                : game.source === "own"
                  ? "OWN"
                  : "FAMILY"}
            </span>
          </span>
        </div>
      </div>
    </article>
  );
}
