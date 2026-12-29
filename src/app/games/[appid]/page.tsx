"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  Clock,
  ExternalLink,
  History,
  Play,
  Save,
  Server,
  Tag,
  Users,
} from "lucide-react";
import { MeshGradientBackdrop } from "@/components/visuals/MeshGradientBackdrop";
import { CustomSelect } from "@/components/ui/CustomSelect";
import {
  LocalCoopBadge,
  OnlineCoopBadge,
  RemotePlayBadge,
  SelfHostableBadge,
} from "@/components/ui/RemotePlayBadge";
import { formatPlaytime } from "@/lib/utils";

interface GameDetail {
  appid: number;
  name: string;
  headerImage: string | null;
  source: string;
  ownerNames: string[];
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
  status: string;
  sessionLength: string | null;
  notes: string;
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
    tailscaleIp: string;
  } | null;
}

export default function GameDetailPage() {
  const params = useParams<{ appid: string }>();
  const appid = params?.appid;

  const [game, setGame] = useState<GameDetail | null>(null);
  const [status, setStatus] = useState("none");
  const [sessionLength, setSessionLength] = useState("none");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [playHistory, setPlayHistory] = useState<Array<{ id: number; playedAt: number; note: string }>>([]);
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
    fetch(`/api/games/${appid}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.game) {
          setGame(data.game);
          setStatus(data.game.status || "none");
          setSessionLength(data.game.sessionLength || "none");
          setNotes(data.game.notes || "");
        }
      });
    fetch(`/api/history?appid=${encodeURIComponent(appid)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (Array.isArray(data?.history)) setPlayHistory(data.history);
      });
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

  const handleSaveMeta = async () => {
    if (!appid) return;
    setSaving(true);
    try {
      await fetch(`/api/games/${appid}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status,
          sessionLength: sessionLength === "none" ? null : sessionLength,
          notes,
        }),
      });
      setSavedToast(true);
      setTimeout(() => setSavedToast(false), 2000);
    } finally {
      setSaving(false);
    }
  };

  if (!game) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-20 text-center text-sm text-slate-500">
        Loading game details...
      </div>
    );
  }

  return (
    <div className="relative min-h-screen pb-24">
      <MeshGradientBackdrop intensity="subtle" />

      <div className="relative z-10 mx-auto max-w-5xl px-4 pt-8 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-indigo-500 dark:text-slate-400"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Library</span>
        </Link>

        <div className="bento-card mt-4 overflow-hidden rounded-3xl shadow-md">
          <div className="grid md:grid-cols-12">
            <div className="relative bg-slate-950 md:col-span-5">
              {game.headerImage ? (
                <img
                  src={game.headerImage}
                  alt={game.name}
                  className="h-full w-full object-cover"
                />
              ) : null}
            </div>

            <div className="p-6 md:col-span-7">
              <div className="flex flex-wrap items-center gap-2">
                {game.remotePlayTogether ? <RemotePlayBadge /> : null}
                {game.onlineCoop ? (
                  <OnlineCoopBadge copyCount={game.copyCount} />
                ) : null}
                {game.localCoop ? <LocalCoopBadge /> : null}
                {game.hostableServer ? (
                  <SelfHostableBadge
                    serverStatus={game.activeServer?.status ?? null}
                  />
                ) : null}
              </div>

              <h1 className="mt-3 font-display text-3xl font-bold text-slate-900 dark:text-white">
                {game.name}
              </h1>

              <div className="mt-3 flex flex-wrap items-center gap-4 font-mono text-xs text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <Users className="h-3.5 w-3.5 text-indigo-500" />
                  {game.copyCount} {game.copyCount === 1 ? "copy" : "copies"} (
                  {game.ownerNames.join(", ") || game.source})
                </span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" />
                  {formatPlaytime(game.playtimeMinutes)}
                </span>
                {game.reviewPct !== null ? (
                  <span className="text-emerald-600 dark:text-emerald-400">
                    {game.reviewPct}% positive
                  </span>
                ) : null}
              </div>

              <div className="mt-5 flex flex-wrap gap-2.5">
                <a
                  href={`steam://run/${game.appid}`}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-emerald-400"
                >
                  <Play className="h-4 w-4" />
                  <span>Launch in Steam</span>
                </a>
                {game.hostableServer ? (
                  <Link
                    href={
                      game.activeServer
                        ? "/servers"
                        : `/servers?create=${game.hostableServer.catalogId}`
                    }
                    className="inline-flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/15 px-4 py-2.5 text-sm font-semibold text-amber-700 transition hover:bg-amber-500/25 dark:text-amber-300"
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
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  <ExternalLink className="h-4 w-4" />
                  <span>Steam Store</span>
                </a>
                {deal?.found && deal.url ? (
                  <a
                    href={deal.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/12 px-4 py-2.5 font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-300"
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
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    <Tag className="h-3.5 w-3.5" />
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

        {/* Community Tags */}
        <div className="mt-6">
          <div className="bento-card rounded-3xl p-6">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Community Tags (SteamSpy)
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Weighted by community tag vote count.
            </p>
            {game.tags.length === 0 ? (
              <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
                No tags yet — run Auto-Enrich All on the Library page to fetch SteamSpy tags.
              </p>
            ) : (
              <div className="mt-4 flex flex-wrap gap-2">
                {game.tags.map((t) => (
                  <span
                    key={t.name}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white/75 px-3 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-200"
                  >
                    <span>{t.name}</span>
                    <span className="font-mono text-[10px] text-slate-400">
                      {t.votes.toLocaleString()}
                    </span>
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
