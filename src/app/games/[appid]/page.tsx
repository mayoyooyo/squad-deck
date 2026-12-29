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
import { MeshGradientBackdrop } from "@/components/visuals/MeshGradientBackdrop";
import {
  LocalCoopBadge,
  OnlineCoopBadge,
  RemotePlayBadge,
  SelfHostableBadge,
} from "@/components/ui/RemotePlayBadge";
import { useI18n } from "@/lib/i18n";
import { formatPlaytime } from "@/lib/utils";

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

export default function GameDetailPage() {
  const { lang } = useI18n();
  const th = lang === "th";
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
        if (data?.game) {
          setGame(data.game);
        }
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
      <div className="mx-auto max-w-5xl px-4 pt-8 pb-24 sm:px-6 lg:px-8">
        <div className="h-4 w-28 animate-pulse rounded bg-slate-200/70 dark:bg-slate-800/70" />
        <div className="mt-4 h-72 animate-pulse rounded-3xl bg-slate-200/55 dark:bg-slate-800/45" />
        <div className="mt-6 h-36 animate-pulse rounded-3xl bg-slate-200/45 dark:bg-slate-800/35" />
        <div className="mt-6 h-36 animate-pulse rounded-3xl bg-slate-200/45 dark:bg-slate-800/35" />
      </div>
    );
  }

  if (notFound || !game) {
    return (
      <div className="mx-auto max-w-xl px-4 py-24 text-center">
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          {th ? "ไม่พบข้อมูลเกมนี้ในคลัง" : "Game not found in library"}
        </h1>
        <Link
          href="/"
          className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{th ? "กลับไปหน้าคลังเกม" : "Back to Library"}</span>
        </Link>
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
          <span>{th ? "กลับไปหน้าคลังเกม" : "Back to Library"}</span>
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
                  {th
                    ? `${game.copyCount} ชุด`
                    : `${game.copyCount} ${game.copyCount === 1 ? "copy" : "copies"}`}{" "}
                  ({game.ownerNames.join(", ") || game.source})
                </span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" />
                  {formatPlaytime(game.playtimeMinutes)}
                </span>
                {game.reviewPct !== null ? (
                  <span className="text-emerald-600 dark:text-emerald-400">
                    {game.reviewPct}% {th ? "รีวิวบวก" : "positive"}
                  </span>
                ) : null}
              </div>

              <div className="mt-5 flex flex-wrap gap-2.5">
                <a
                  href={`steam://run/${game.appid}`}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-emerald-400"
                >
                  <Play className="h-4 w-4" />
                  <span>{th ? "เปิดเกมผ่าน Steam" : "Launch in Steam"}</span>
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
                        ? th
                          ? `จัดการเซิร์ฟ (${game.activeServer.status})`
                          : `Manage Server (${game.activeServer.status})`
                        : th
                          ? "เปิดเซิร์ฟเวอร์เกมนี้"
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
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:border-indigo-400 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    {deal?.loading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Tag className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {deal?.loading
                        ? th ? "กำลังเช็ก..." : "Checking..."
                        : deal && !deal.found
                          ? th ? "ไม่พบดีล" : "No deal found"
                          : th ? "เช็กราคาดีล" : "Check Deal"}
                    </span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Who Owns This Game */}
        <div className="mt-6">
          <div className="bento-card rounded-3xl p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 font-display text-lg font-bold text-slate-900 dark:text-white">
                <Users className="h-5 w-5 text-indigo-500" />
                <span>{th ? "ใครมีเกมนี้บ้าง" : "Who Owns This Game"}</span>
              </h2>
              <span className="rounded-lg bg-indigo-500/10 px-2.5 py-0.5 font-mono text-xs font-semibold text-indigo-600 dark:text-indigo-300">
                {th
                  ? `${game.copyCount} ชุด`
                  : `${game.copyCount} ${game.copyCount === 1 ? "copy" : "copies"}`}
              </span>
            </div>

            {Array.isArray(game.owners) && game.owners.length > 0 ? (
              <div className="mt-4 flex flex-wrap gap-2.5">
                {game.owners.map((owner) => (
                  <Link
                    key={owner.steamId}
                    href={`/?owner=${encodeURIComponent(owner.steamId)}`}
                    className="inline-flex items-center gap-2.5 rounded-2xl border border-slate-200/80 bg-white/80 px-3 py-2 text-xs transition hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-900/70"
                  >
                    {owner.avatarUrl ? (
                      <img
                        src={owner.avatarUrl}
                        alt={owner.displayName}
                        className="h-7 w-7 rounded-lg object-cover"
                      />
                    ) : (
                      <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-200 dark:bg-slate-800">
                        <Users className="h-3.5 w-3.5 text-slate-500" />
                      </div>
                    )}
                    <div className="flex flex-col">
                      <span className="flex items-center gap-1 font-semibold text-slate-900 dark:text-white">
                        {owner.displayName}
                        {owner.isPrimary ? (
                          <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/15 px-1 py-0.5 font-mono text-[9px] font-bold text-amber-700 dark:text-amber-300">
                            <Crown className="h-2.5 w-2.5" />
                            {th ? "หัวหน้า" : "HEAD"}
                          </span>
                        ) : null}
                      </span>
                      {owner.userDisplayName ? (
                        <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                          {owner.userDisplayName} ({owner.userRole})
                        </span>
                      ) : null}
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                {th ? "ยังไม่มีข้อมูลเจ้าของเกม" : "No owner accounts recorded yet."}
              </p>
            )}

            <p className="mt-3 flex items-start gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
              <span>
                {th
                  ? "หมายเหตุ: หากเพื่อนตั้งค่า Steam Game Details เป็น Private ระบบจะไม่เห็นว่าเพื่อนมีเกมนี้จนกว่าจะซิงก์ผ่าน Steam Family token"
                  : "Note: If a member's Steam Game Details are set to Private, ownership can only be discovered via Steam Family token sync."}
              </span>
            </p>
          </div>
        </div>

        {/* Friend Playtime */}
        <div className="mt-6">
          <div className="bento-card rounded-3xl p-6">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              {th ? "เวลาเล่นของสมาชิก" : "Friend Playtime"}
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {th ? (
                <>
                  ชั่วโมงเล่นต่อบัญชี Steam ที่ซิงก์ไว้ (ต้องเปิด Game Details เป็นสาธารณะและตั้ง{" "}
                  <code className="font-mono">STEAM_WEB_API_KEY</code>)
                </>
              ) : (
                <>
                  Hours played per synced Steam account (requires public Game Details &amp;{" "}
                  <code className="font-mono">STEAM_WEB_API_KEY</code>).
                </>
              )}
            </p>
            {ptConfigured === false ? (
              <p className="mt-3 rounded-xl bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-200">
                {th ? (
                  <>
                    เพิ่ม <code className="font-mono">STEAM_WEB_API_KEY=...</code> ใน{" "}
                    <code className="font-mono">/opt/squad-deck/.env</code> เพื่อเปิดใช้เวลาเล่นรายคน
                  </>
                ) : (
                  <>
                    Add <code className="font-mono">STEAM_WEB_API_KEY=...</code> to{" "}
                    <code className="font-mono">/opt/squad-deck/.env</code> and restart to enable per-friend playtime.
                  </>
                )}
              </p>
            ) : friendPlaytime.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                {ptConfigured === null
                  ? th ? "กำลังโหลดเวลาเล่น..." : "Loading playtime..."
                  : th ? "ไม่พบข้อมูลเวลาเล่นสาธารณะสำหรับเกมนี้" : "No public playtime data found for this game."}
              </p>
            ) : (
              <div className="mt-4 space-y-2.5">
                {friendPlaytime.map((fp) => {
                  const hours = fp.playtimeMinutes / 60;
                  const maxMin = Math.max(60, ...friendPlaytime.map((x) => x.playtimeMinutes));
                  const pct = Math.max(3, Math.round((fp.playtimeMinutes / maxMin) * 100));
                  return (
                    <div key={fp.steamId} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-800 dark:text-slate-100">{fp.displayName}</span>
                        <span className="font-mono text-slate-600 dark:text-slate-300">
                          {hours.toFixed(1)}{th ? " ชม." : "h"}
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-800">
                        <div className="h-full rounded-full bg-indigo-500" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Community Tags */}
        <div className="mt-6">
          <div className="bento-card rounded-3xl p-6">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              {th ? "แท็กชุมชน (SteamSpy)" : "Community Tags (SteamSpy)"}
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {th
                ? "เรียงตามจำนวนโหวตแท็กจากผู้เล่น"
                : "Weighted by community tag vote count."}
            </p>
            {game.tags.length === 0 ? (
              <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
                {th
                  ? "ยังไม่มีแท็ก — กด Auto-Enrich All ที่หน้าคลังเกมเพื่อดึงแท็กจาก SteamSpy"
                  : "No tags yet — run Auto-Enrich All on the Library page to fetch SteamSpy tags."}
              </p>
            ) : (
              <div className="mt-4 flex flex-wrap gap-2">
                {game.tags.map((tag) => (
                  <span
                    key={tag.name}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white/75 px-3 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-200"
                  >
                    <span>{tag.name}</span>
                    <span className="font-mono text-[10px] text-slate-400">
                      {tag.votes.toLocaleString()}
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
