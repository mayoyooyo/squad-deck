"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Clock,
  Crown,
  ExternalLink,
  Loader2,
  Lock,
  Play,
  Server,
  Tag,
  Users,
} from "lucide-react";
import {
  LocalCoopBadge,
  OnlineCoopBadge,
  RemotePlayBadge,
  SelfHostableBadge,
} from "@/components/ui/RemotePlayBadge";
import { cn, formatPlaytime } from "@/lib/utils";

interface GameDetail {
  appid: number;
  name: string;
  headerImage: string | null;
  source: string;
  ownerNames: string[];
  owners?: Array<{
    steamId: string;
    displayName: string;
    avatarUrl: string | null;
    isPrimary: boolean;
    userDisplayName: string | null;
    userRole: "host" | "member" | null;
  }>;
  copyCount: number;
  playable: boolean;
  excludeReason: string | null;
  remotePlayTogether: boolean;
  onlineCoop: boolean;
  localCoop: boolean;
  playtimeMinutes: number;
  releaseDate: string | null;
  reviewPct: number | null;
  platforms: { windows: boolean; mac: boolean; linux: boolean };
  genres: string[];
  tags: Array<{ name: string; votes: number }>;
  hostableServer: {
    catalogId: string;
    recommendedRamMb: number;
    defaultPort: number;
  } | null;
  activeServer: {
    id: string;
    name: string;
    status: string;
    hostPort: number;
  } | null;
}

function reviewTextClass(reviewPct: number): string {
  if (reviewPct >= 80) return "text-emerald-600 dark:text-emerald-400";
  if (reviewPct >= 60) return "text-amber-600 dark:text-amber-400";
  return "text-rose-600 dark:text-rose-400";
}

export default function GameDetailPage() {
  const params = useParams<{ appid: string }>();
  const appid = params?.appid;

  const [game, setGame] = useState<GameDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [friendPlaytime, setFriendPlaytime] = useState<
    Array<{ steamId: string; displayName: string; playtimeMinutes: number }>
  >([]);
  const [ptConfigured, setPtConfigured] = useState<boolean | null>(null);
  const [deal, setDeal] = useState<{
    loading: boolean;
    found: boolean;
    storeName?: string;
    salePriceUsd?: number;
    savingsPct?: number;
    url?: string;
  } | null>(null);

  useEffect(() => {
    if (!appid) return;
    setLoading(true);
    setNotFound(false);
    fetch(`/api/games/${encodeURIComponent(appid)}`)
      .then((r) => {
        if (r.status === 404) {
          setNotFound(true);
          return null;
        }
        return r.ok ? r.json() : null;
      })
      .then((data) => {
        if (data?.game) setGame(data.game);
      })
      .catch(() => setNotFound(true))
      .finally(() => setLoading(false));

    fetch(`/api/games/${encodeURIComponent(appid)}/playtime`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return;
        setPtConfigured(Boolean(d.configured));
        if (Array.isArray(d.players)) setFriendPlaytime(d.players);
      })
      .catch(() => {});
  }, [appid]);

  const checkDeal = async () => {
    if (!appid) return;
    setDeal({ loading: true, found: false });
    try {
      const res = await fetch(`/api/discover/deal?appid=${encodeURIComponent(appid)}`);
      const data = await res.json();
      if (!data.deal) {
        setDeal({ loading: false, found: false });
        return;
      }
      setDeal({
        loading: false,
        found: true,
        storeName: data.deal.storeName,
        salePriceUsd: data.deal.salePriceUsd,
        savingsPct: data.deal.savingsPct,
        url: data.deal.url,
      });
    } catch {
      setDeal({ loading: false, found: false });
    }
  };

  if (loading) {
    return (
      <div className="min-h-[calc(100dvh-4rem)] bg-[#f8f9fb] dark:bg-[#0a0b0e]">
        <div className="mx-auto max-w-5xl px-4 pt-8 pb-24 sm:px-6 lg:px-8">
          <div className="h-4 w-28 shimmer rounded bg-[#e2e5ea] dark:bg-[#171a21]" />
          <div className="mt-4 h-72 shimmer rounded-xl border border-[#e2e5ea] bg-white dark:border-[#252a34] dark:bg-[#111318]" />
          <div className="mt-5 h-36 shimmer rounded-xl border border-[#e2e5ea] bg-white dark:border-[#252a34] dark:bg-[#111318]" />
          <div className="mt-5 h-36 shimmer rounded-xl border border-[#e2e5ea] bg-white dark:border-[#252a34] dark:bg-[#111318]" />
        </div>
      </div>
    );
  }

  if (notFound || !game) {
    return (
      <div className="min-h-[calc(100dvh-4rem)] bg-[#f8f9fb] dark:bg-[#0a0b0e]">
        <div className="mx-auto max-w-xl px-4 py-24 text-center">
          <h1 className="text-2xl font-semibold tracking-tight text-[#0f1115] dark:text-[#f0f2f5]">
            Game not found in library
          </h1>
          <Link
            href="/"
            className="mt-4 inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#3b82f6] px-4 text-sm font-medium leading-none text-white shadow-sm shadow-blue-500/20 transition-all hover:bg-[#2563eb] active:scale-[0.98]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Library</span>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100dvh-4rem)] bg-[#f8f9fb] pb-24 dark:bg-[#0a0b0e]">
      <div className="mx-auto max-w-5xl px-4 pt-8 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6b7280] transition-colors hover:text-[#0f1115] dark:text-[#9aa3b2] dark:hover:text-[#f0f2f5]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Library</span>
        </Link>

        <div className="mt-4 overflow-hidden rounded-xl border border-[#e2e5ea] bg-white dark:border-[#252a34] dark:bg-[#111318]">
          <div className="grid md:grid-cols-12">
            <div className="relative border-b border-[#e2e5ea] bg-[#0a0b0e] md:col-span-5 md:border-r md:border-b-0 dark:border-[#252a34]">
              {game.headerImage ? (
                <img
                  src={game.headerImage}
                  alt={game.name}
                  className="h-full w-full object-cover"
                />
              ) : null}
            </div>

            <div className="min-w-0 p-6 md:col-span-7">
              <div className="flex flex-wrap items-center gap-2">
                {game.remotePlayTogether ? <RemotePlayBadge /> : null}
                {game.onlineCoop ? <OnlineCoopBadge copyCount={game.copyCount} /> : null}
                {game.localCoop ? <LocalCoopBadge /> : null}
                {game.hostableServer ? (
                  <SelfHostableBadge serverStatus={game.activeServer?.status ?? null} />
                ) : null}
              </div>

              <h1 className="mt-3 truncate text-2xl font-semibold tracking-tight text-[#0f1115] dark:text-[#f0f2f5] sm:text-3xl">
                {game.name}
              </h1>

              <div className="mt-3 flex flex-wrap items-center gap-4 font-mono text-xs text-[#6b7280] dark:text-[#9aa3b2]">
                <span className="inline-flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5" />
                  <span>
                    {game.copyCount} {game.copyCount === 1 ? "copy" : "copies"} (
                    {game.ownerNames.join(", ") || game.source})
                  </span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5" />
                  <span>{formatPlaytime(game.playtimeMinutes)}</span>
                </span>
                {game.reviewPct !== null ? (
                  <span className={cn("font-medium", reviewTextClass(game.reviewPct))}>
                    {game.reviewPct}% positive
                  </span>
                ) : null}
              </div>

              <div className="mt-5 flex flex-wrap gap-2">
                <a
                  href={`steam://run/${game.appid}`}
                  className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#3b82f6] px-5 text-sm font-medium leading-none text-white shadow-sm shadow-blue-500/20 transition-all hover:bg-[#2563eb] active:scale-[0.98]"
                >
                  <Play className="h-4 w-4 fill-current" />
                  <span>Launch in Steam</span>
                </a>
                {game.hostableServer ? (
                  <Link
                    href={
                      game.activeServer
                        ? "/servers"
                        : `/servers?create=${game.hostableServer.catalogId}`
                    }
                    className="inline-flex h-10 items-center gap-2 rounded-lg border border-amber-500/35 bg-amber-500/10 px-4 text-sm font-medium leading-none text-amber-700 transition-colors hover:bg-amber-500/15 dark:text-amber-400"
                  >
                    <Server className="h-4 w-4" />
                    <span>
                      {game.activeServer
                        ? `Manage Server (${game.activeServer.status})`
                        : "Host on Home Server"}
                    </span>
                  </Link>
                ) : null}
                <a
                  href={`https://store.steampowered.com/app/${game.appid}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#e2e5ea] bg-[#f8f9fb] px-4 text-sm font-medium leading-none text-[#0f1115] transition-colors hover:border-[#cfd5de] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#f0f2f5] dark:hover:border-[#323946]"
                >
                  <ExternalLink className="h-4 w-4" />
                  <span>Steam Store</span>
                </a>
                {deal?.found && deal.url ? (
                  <a
                    href={deal.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 font-mono text-xs font-medium leading-none text-emerald-700 dark:text-emerald-400"
                  >
                    <Tag className="h-3.5 w-3.5" />
                    <span>
                      {deal.storeName} ${deal.salePriceUsd?.toFixed(2)}
                      {deal.savingsPct ? ` (-${deal.savingsPct}%)` : ""}
                    </span>
                  </a>
                ) : (
                  <button
                    type="button"
                    disabled={deal?.loading}
                    onClick={checkDeal}
                    className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#e2e5ea] bg-[#f8f9fb] px-4 text-xs font-medium leading-none text-[#4b5563] transition-colors hover:border-[#cfd5de] hover:text-[#0f1115] disabled:opacity-60 dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2] dark:hover:border-[#323946] dark:hover:text-[#f0f2f5]"
                  >
                    {deal?.loading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Tag className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {deal?.loading
                        ? "Checking..."
                        : deal && !deal.found
                          ? "No deal found"
                          : "Check Deal"}
                    </span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="mt-5 rounded-xl border border-[#e2e5ea] bg-white p-6 dark:border-[#252a34] dark:bg-[#111318]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-base font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
              <Users className="h-4 w-4 text-[#6b7280]" />
              <span>Who Owns This Game</span>
            </h2>
            <span className="inline-flex h-6 items-center justify-center rounded-md border border-[#e2e5ea] bg-[#f3f4f6] px-2.5 font-mono text-xs font-medium leading-none text-[#4b5563] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2]">
              {game.copyCount} {game.copyCount === 1 ? "copy" : "copies"}
            </span>
          </div>

          {Array.isArray(game.owners) && game.owners.length > 0 ? (
            <div className="mt-4 flex flex-wrap gap-2.5">
              {game.owners.map((owner) => (
                <Link
                  key={owner.steamId}
                  href={`/?owner=${encodeURIComponent(owner.steamId)}`}
                  className="inline-flex min-w-0 items-center gap-2.5 rounded-lg border border-[#e2e5ea] bg-[#f8f9fb] px-3 py-2 text-xs transition-colors hover:border-[#cfd5de] dark:border-[#252a34] dark:bg-[#171a21] dark:hover:border-[#323946]"
                >
                  {owner.avatarUrl ? (
                    <img
                      src={owner.avatarUrl}
                      alt={owner.displayName}
                      className="h-7 w-7 shrink-0 rounded-md object-cover"
                    />
                  ) : (
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[#e2e5ea] bg-white dark:border-[#252a34] dark:bg-[#111318]">
                      <Users className="h-3.5 w-3.5 text-[#6b7280]" />
                    </div>
                  )}
                  <div className="flex min-w-0 flex-col">
                    <span className="flex items-center gap-1.5 truncate font-medium text-[#0f1115] dark:text-[#f0f2f5]">
                      {owner.displayName}
                      {owner.isPrimary ? (
                        <span className="inline-flex h-[18px] shrink-0 items-center justify-center gap-0.5 rounded border border-amber-500/30 bg-amber-500/10 px-1 font-mono text-[9px] font-medium leading-none text-amber-700 dark:text-amber-400">
                          <Crown className="h-2.5 w-2.5" />
                          HEAD
                        </span>
                      ) : null}
                    </span>
                    {owner.userDisplayName ? (
                      <span className="truncate font-mono text-[10px] text-[#6b7280] dark:text-[#9aa3b2]">
                        {owner.userDisplayName} ({owner.userRole})
                      </span>
                    ) : null}
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <p className="mt-3 text-xs text-[#6b7280] dark:text-[#9aa3b2]">
              No owner accounts recorded yet.
            </p>
          )}

          <p className="mt-3 flex items-start gap-1.5 text-[11px] text-[#6b7280] dark:text-[#9aa3b2]">
            <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
            <span>
              Note: If a member&apos;s Steam Game Details are set to Private, ownership can only be
              discovered via Steam Family token sync.
            </span>
          </p>
        </div>

        <div className="mt-5 rounded-xl border border-[#e2e5ea] bg-white p-6 dark:border-[#252a34] dark:bg-[#111318]">
          <h2 className="text-base font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
            Friend Playtime
          </h2>
          <p className="mt-1 text-xs text-[#6b7280] dark:text-[#9aa3b2]">
            Hours played per synced Steam account (requires public Game Details &amp;{" "}
            <code className="font-mono">STEAM_WEB_API_KEY</code>).
          </p>
          {ptConfigured === false ? (
            <p className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-700 dark:text-amber-400">
              Add <code className="font-mono">STEAM_WEB_API_KEY=...</code> to{" "}
              <code className="font-mono">/opt/squad-deck/.env</code> and restart to enable per-friend playtime.
            </p>
          ) : friendPlaytime.length === 0 ? (
            <p className="mt-3 text-xs text-[#6b7280] dark:text-[#9aa3b2]">
              {ptConfigured === null
                ? "Loading playtime..."
                : "No public playtime data found for this game."}
            </p>
          ) : (
            <div className="mt-4 space-y-3">
              {friendPlaytime.map((fp) => {
                const hours = fp.playtimeMinutes / 60;
                const maxMin = Math.max(60, ...friendPlaytime.map((x) => x.playtimeMinutes));
                const pct = Math.max(3, Math.round((fp.playtimeMinutes / maxMin) * 100));
                return (
                  <div key={fp.steamId} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="truncate font-medium text-[#0f1115] dark:text-[#f0f2f5]">
                        {fp.displayName}
                      </span>
                      <span className="shrink-0 font-mono text-[#6b7280] dark:text-[#9aa3b2]">
                        {hours.toFixed(1)}h
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#e2e5ea] dark:bg-[#171a21]">
                      <div
                        className="h-full rounded-full bg-[#3b82f6]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="mt-5 rounded-xl border border-[#e2e5ea] bg-white p-6 dark:border-[#252a34] dark:bg-[#111318]">
          <h2 className="text-base font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
            Community Tags (SteamSpy)
          </h2>
          <p className="mt-1 text-xs text-[#6b7280] dark:text-[#9aa3b2]">
            Weighted by community tag vote count.
          </p>
          {game.tags.length === 0 ? (
            <p className="mt-4 text-xs text-[#6b7280] dark:text-[#9aa3b2]">
              No tags yet — run Auto-Enrich All on the Library page to fetch SteamSpy tags.
            </p>
          ) : (
            <div className="mt-4 flex flex-wrap gap-1.5">
              {game.tags.map((tag) => (
                <span
                  key={tag.name}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#e2e5ea] bg-[#f8f9fb] px-2.5 py-1 text-xs font-medium text-[#4b5563] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2]"
                >
                  <span>{tag.name}</span>
                  <span className="font-mono text-[10px] text-[#6b7280]">
                    {tag.votes.toLocaleString()}
                  </span>
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
