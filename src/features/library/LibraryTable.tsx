import React from "react";
import Link from "next/link";
import { Play } from "lucide-react";
import {
  OnlineCoopBadge,
  RemotePlayBadge,
  SelfHostableBadge,
} from "@/components/ui/RemotePlayBadge";
import { formatPlaytime } from "@/lib/utils";
import type { LibraryGameItem } from "./types";

export function LibraryTable({ games }: { games: LibraryGameItem[] }) {
  return (
    <div className="bento-card overflow-x-auto rounded-2xl">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-slate-200/80 text-xs uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:text-slate-400">
          <tr>
            <th className="px-4 py-3">Game</th>
            <th className="px-4 py-3">Mode</th>
            <th className="px-4 py-3">Copies</th>
            <th className="px-4 py-3">Reviews</th>
            <th className="px-4 py-3">Playtime</th>
            <th className="px-4 py-3 text-right">Launch</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/70">
          {games.map((g) => (
            <tr
              key={g.appid}
              className="transition hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
            >
              <td className="px-4 py-3 font-medium">
                <Link
                  href={`/games/${g.appid}`}
                  className="text-slate-900 hover:text-indigo-500 dark:text-white"
                >
                  {g.name}
                </Link>
              </td>
              <td className="px-4 py-3">
                <div className="flex flex-wrap gap-1">
                  {g.remotePlayTogether ? <RemotePlayBadge compact /> : null}
                  {g.onlineCoop ? <OnlineCoopBadge /> : null}
                  {g.hostableServer ? (
                    <SelfHostableBadge
                      compact
                      serverStatus={g.activeServer?.status ?? null}
                    />
                  ) : null}
                </div>
              </td>
              <td className="px-4 py-3 font-mono text-xs">
                {g.copyCount}x ({g.source})
              </td>
              <td className="px-4 py-3 font-mono text-xs text-emerald-600 dark:text-emerald-400">
                {g.reviewPct !== null ? `${g.reviewPct}%` : "—"}
              </td>
              <td className="px-4 py-3 font-mono text-xs text-slate-500">
                {formatPlaytime(g.playtimeMinutes)}
              </td>
              <td className="px-4 py-3 text-right">
                <a
                  href={`steam://run/${g.appid}`}
                  className="inline-flex items-center gap-1 rounded-lg bg-indigo-600/15 px-2.5 py-1 text-xs font-semibold text-indigo-600 hover:bg-indigo-600 hover:text-white dark:text-indigo-300"
                >
                  <Play className="h-3 w-3" />
                  Run
                </a>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
