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

export function LibraryCard({ game, onTagClick }: LibraryCardProps) {
  return (
    <article className="bento-game-card bento-card animate-fade-up group flex flex-col overflow-hidden rounded-2xl shadow-xs hover:-translate-y-0.5 hover:shadow-md">
      <Link
        href={`/games/${game.appid}`}
        className="relative block aspect-[460/215] w-full overflow-hidden bg-slate-900"
      >
        <GameHeaderImg
          src={game.headerImage}
          alt={game.name}
          className="transition duration-500 group-hover:scale-105"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-transparent to-transparent" />

        <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
          <span className="rounded-full bg-slate-950/80 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-white backdrop-blur-md">
            {game.copyCount} {game.copyCount === 1 ? "copy" : "copies"}
          </span>
          <span
            className={cn(
              "rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold uppercase backdrop-blur-md",
              game.source === "own"
                ? "bg-indigo-500/85 text-white"
                : "bg-amber-500/85 text-slate-950"
            )}
          >
            {game.source}
          </span>
        </div>

        {game.reviewPct !== null ? (
          <div className="absolute bottom-2.5 left-3 font-mono text-xs font-semibold text-emerald-300">
            {game.reviewPct}% positive
          </div>
        ) : null}
      </Link>

      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-start justify-between gap-2">
          <Link
            href={`/games/${game.appid}`}
            className="font-display text-base font-bold text-slate-900 transition hover:text-indigo-500 dark:text-white dark:hover:text-indigo-300"
          >
            {game.name}
          </Link>
          <a
            href={`steam://run/${game.appid}`}
            title="Launch directly in Steam"
            className="shrink-0 rounded-lg border border-slate-200 p-1.5 text-slate-500 transition hover:border-indigo-400 hover:text-indigo-500 dark:border-slate-700 dark:text-slate-400"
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

        <div className="mt-3 flex flex-wrap gap-1">
          {game.tags.slice(0, 4).map((t) => (
            <button
              key={t.name}
              type="button"
              onClick={() => onTagClick(t.name)}
              className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 transition hover:bg-indigo-500/15 hover:text-indigo-600 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:text-indigo-300"
            >
              {t.name}
            </button>
          ))}
        </div>

        <div className="mt-auto flex items-center justify-between border-t border-slate-200/70 pt-3 text-xs text-slate-500 dark:border-slate-800/80 dark:text-slate-400">
          <span className="inline-flex items-center gap-1 font-mono">
            <Clock className="h-3.5 w-3.5" />
            {formatPlaytime(game.playtimeMinutes)}
          </span>
          <span className="inline-flex min-w-0 items-center gap-1 truncate" title={game.ownerNames.join(", ")}>
            {game.owners?.some((o) => o.isPrimary) ? (
              <Crown className="h-3 w-3 shrink-0 text-amber-500" />
            ) : (
              <Users className="h-3.5 w-3.5 shrink-0" />
            )}
            <span className="truncate">
              {game.ownerNames.length > 0
                ? game.ownerNames.slice(0, 2).join(", ") +
                  (game.ownerNames.length > 2 ? ` +${game.ownerNames.length - 2}` : "")
                : game.source.toUpperCase()}
            </span>
          </span>
        </div>
      </div>
    </article>
  );
}
