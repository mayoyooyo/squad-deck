"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Crown,
  Gamepad2,
  Loader2,
  Lock,
  LogIn,
  Search,
  Settings,
  Users,
} from "lucide-react";
import { MeshGradientBackdrop } from "@/components/visuals/MeshGradientBackdrop";
import { GameHeaderImg } from "@/components/ui/GameHeaderImg";
import { useAuth } from "@/components/AuthProvider";
import { useI18n } from "@/lib/i18n";
import { cn, formatPlaytime } from "@/lib/utils";

interface AccountSummary {
  steamId: string;
  displayName: string;
  avatarUrl: string | null;
  isPrimary: boolean;
  familyGroupId: string | null;
  gameCount: number;
  mappedUser: {
    id: string;
    username: string;
    displayName: string;
    role: "host" | "member";
  } | null;
}

interface OwnedGameItem {
  appid: number;
  name: string;
  headerImage: string | null;
  copyCount: number;
  playtimeMinutes: number;
  reviewPct: number | null;
}

export default function ProfilePage() {
  const { lang } = useI18n();
  const isTh = lang === "th";
  const { user, loading: authLoading } = useAuth();

  const [accounts, setAccounts] = useState<AccountSummary[]>([]);
  const [selectedSteamId, setSelectedSteamId] = useState<string>("");
  const [games, setGames] = useState<OwnedGameItem[]>([]);
  const [gamesTotal, setGamesTotal] = useState(0);
  const [loadingGames, setLoadingGames] = useState(false);
  const [search, setSearch] = useState("");
  const [loadingAccounts, setLoadingAccounts] = useState(true);

  useEffect(() => {
    fetch("/api/steam/accounts")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (Array.isArray(d?.accounts)) {
          setAccounts(d.accounts);
          const initial =
            user?.steamId ||
            d.accounts.find((a: AccountSummary) => a.isPrimary)?.steamId ||
            d.accounts[0]?.steamId ||
            "";
          setSelectedSteamId((cur) => cur || initial);
        }
      })
      .finally(() => setLoadingAccounts(false));
  }, [user?.steamId]);

  useEffect(() => {
    if (!selectedSteamId) return;
    setLoadingGames(true);
    const params = new URLSearchParams({
      owner: selectedSteamId,
      limit: "48",
      sort: "name_asc",
      hideExcluded: "false",
    });
    if (search.trim()) params.set("q", search.trim());

    fetch(`/api/games?${params.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return;
        setGames(d.games || []);
        setGamesTotal(d.pagination?.total ?? 0);
      })
      .finally(() => setLoadingGames(false));
  }, [selectedSteamId, search]);

  const selectedAccount = accounts.find((a) => a.steamId === selectedSteamId) || null;

  return (
    <div className="relative min-h-screen pb-24">
      <MeshGradientBackdrop intensity="subtle" />

      <div className="relative z-10 mx-auto max-w-6xl space-y-6 px-4 pt-8 sm:px-6 lg:px-8">
        {/* Logged-in Identity Banner */}
        <section className="bento-card rounded-3xl p-6">
          {authLoading ? (
            <div className="flex items-center gap-3 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>{isTh ? "กำลังตรวจสอบบัญชี..." : "Loading profile..."}</span>
            </div>
          ) : user ? (
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                {user.steamAvatarUrl ? (
                  <img
                    src={user.steamAvatarUrl}
                    alt={user.displayName}
                    className="h-14 w-14 rounded-2xl border border-slate-200 object-cover dark:border-slate-700"
                  />
                ) : (
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-500">
                    {user.role === "host" ? (
                      <Crown className="h-7 w-7 text-amber-500" />
                    ) : (
                      <Users className="h-7 w-7" />
                    )}
                  </div>
                )}
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                      {user.displayName}
                    </h1>
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 rounded-lg px-2 py-0.5 font-mono text-[11px] font-bold uppercase",
                        user.role === "host"
                          ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                          : "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300"
                      )}
                    >
                      {user.role === "host" ? <Crown className="h-3 w-3" /> : null}
                      {user.role === "host"
                        ? isTh
                          ? "หัวหน้าบ้าน (Host)"
                          : "Family Host"
                        : isTh
                          ? "สมาชิก (Member)"
                          : "Family Member"}
                    </span>
                    {user.steamIsPrimary ? (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                        <Crown className="h-3 w-3" />
                        {isTh ? "บัญชีหลัก (Head)" : "Primary Steam"}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1 font-mono text-xs text-slate-500 dark:text-slate-400">
                    @{user.username}
                    {user.steamId
                      ? ` · Steam: ${user.steamDisplayName || user.steamId} (${user.ownedGameCount} ${isTh ? "เกม" : "games"})`
                      : isTh
                        ? " · ยังไม่ได้เชื่อม SteamID64"
                        : " · No SteamID64 mapped yet"}
                    {user.familyGroupId ? ` · Family #${user.familyGroupId}` : ""}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {user.role === "host" ? (
                  <Link
                    href="/settings#family-users"
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 text-xs font-semibold text-white transition hover:bg-indigo-500"
                  >
                    <Settings className="h-3.5 w-3.5" />
                    <span>{isTh ? "จัดการสมาชิก & เชื่อม Steam" : "Manage Members"}</span>
                  </Link>
                ) : null}
                {user.steamId ? (
                  <Link
                    href={`/?owner=${encodeURIComponent(user.steamId)}`}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 transition hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    <Gamepad2 className="h-3.5 w-3.5" />
                    <span>{isTh ? "ดูเกมของฉันในคลัง" : "Open My Games in Library"}</span>
                  </Link>
                ) : null}
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                  {isTh ? "สมาชิก Steam Family & เจ้าของเกม" : "Steam Family Accounts & Ownership"}
                </h1>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  {isTh
                    ? "เข้าสู่ระบบเพื่อดูโปรไฟล์ของคุณ หรือกดเลือกบัญชีด้านล่างเพื่อดูเกมที่เป็นของแต่ละคน"
                    : "Sign in to link your profile, or select any account below to browse the games they own."}
                </p>
              </div>
              <Link
                href="/login"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-indigo-600 px-4 text-xs font-semibold text-white transition hover:bg-indigo-500"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>{isTh ? "เข้าสู่ระบบ" : "Sign In"}</span>
              </Link>
            </div>
          )}
        </section>

        {/* Privacy Explanation */}
        <div className="flex items-start gap-2.5 rounded-2xl border border-amber-500/25 bg-amber-500/10 px-4 py-3 text-xs text-amber-900 dark:text-amber-200">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <div className="space-y-0.5 leading-relaxed">
            <p className="font-semibold">
              {isTh
                ? "หมายเหตุความเป็นส่วนตัวของ Steam (Private Game Details)"
                : "Steam Privacy Note (Private Game Details)"}
            </p>
            <p className="opacity-90">
              {isTh
                ? "ในโหมด Squad Mode (GetOwnedGames API) หากบัญชีใดตั้ง Game Details เป็น Private หรือ Friends Only ระบบ Steam จะไม่ส่งรายชื่อเกมกลับมา ทำให้มองไม่เห็นเกมและไม่ขึ้นว่าเป็นเจ้าของในแอป (ต้องใช้ Steam Family token ในหน้าตั้งค่า/ซิงก์ เพื่อให้เห็นเกมที่แชร์อยู่ในกลุ่ม Family แม้ตั้ง Private)"
                : "In Squad Mode (GetOwnedGames API), if an account sets Game Details to Private or Friends Only, Steam returns an empty list — their games and ownership will not appear here. Use a Steam Family token in Settings/Sync to see shared family games regardless of public profile privacy."}
            </p>
          </div>
        </div>

        {/* All Family Steam Accounts */}
        <section>
          <h2 className="mb-3 flex items-center gap-2 font-display text-base font-bold text-slate-900 dark:text-white">
            <Users className="h-4 w-4 text-indigo-500" />
            <span>
              {isTh
                ? `บัญชีในบ้าน (${accounts.length})`
                : `Family Accounts (${accounts.length})`}
            </span>
          </h2>

          {loadingAccounts ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-24 animate-pulse rounded-2xl bg-slate-200/70 dark:bg-slate-800/50" />
              ))}
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {accounts.map((acc) => {
                const active = acc.steamId === selectedSteamId;
                return (
                  <button
                    key={acc.steamId}
                    type="button"
                    onClick={() => setSelectedSteamId(acc.steamId)}
                    className={cn(
                      "bento-card flex items-center gap-3.5 rounded-2xl p-4 text-left transition",
                      active
                        ? "border-indigo-500 ring-2 ring-indigo-500/25"
                        : "hover:border-indigo-400/60"
                    )}
                  >
                    {acc.avatarUrl ? (
                      <img
                        src={acc.avatarUrl}
                        alt={acc.displayName}
                        className="h-12 w-12 shrink-0 rounded-xl border border-slate-200 object-cover dark:border-slate-700"
                      />
                    ) : (
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-slate-200 dark:bg-slate-800">
                        <Users className="h-5 w-5 text-slate-500" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate font-display text-sm font-bold text-slate-900 dark:text-white">
                          {acc.displayName}
                        </span>
                        {acc.isPrimary ? (
                          <span className="inline-flex shrink-0 items-center gap-0.5 rounded-md bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-700 dark:text-amber-300">
                            <Crown className="h-2.5 w-2.5" />
                            {isTh ? "หัว" : "HEAD"}
                          </span>
                        ) : null}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="font-mono font-semibold text-indigo-600 dark:text-indigo-300">
                          {acc.gameCount} {isTh ? "เกม" : "games"}
                        </span>
                        {acc.mappedUser ? (
                          <span className="truncate rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                            @{acc.mappedUser.username} ({acc.mappedUser.role})
                          </span>
                        ) : null}
                      </div>
                      {acc.gameCount === 0 ? (
                        <p className="mt-1 text-[10px] text-amber-600 dark:text-amber-400">
                          {isTh ? "ไม่พบเกม (อาจตั้ง Private)" : "0 games visible (may be private)"}
                        </p>
                      ) : null}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Games Owned by Selected Account */}
        {selectedAccount ? (
          <section className="bento-card rounded-3xl p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="flex flex-wrap items-center gap-2 font-display text-lg font-bold text-slate-900 dark:text-white">
                  {selectedAccount.isPrimary ? (
                    <Crown className="h-5 w-5 text-amber-500" />
                  ) : (
                    <Gamepad2 className="h-5 w-5 text-indigo-500" />
                  )}
                  <span>
                    {isTh
                      ? `เกมของ ${selectedAccount.displayName}`
                      : `Games Owned by ${selectedAccount.displayName}`}
                  </span>
                  <span className="rounded-lg bg-indigo-500/10 px-2 py-0.5 font-mono text-xs font-semibold text-indigo-600 dark:text-indigo-300">
                    {gamesTotal}
                  </span>
                </h2>
                <p className="mt-0.5 font-mono text-xs text-slate-500 dark:text-slate-400">
                  SteamID64: {selectedAccount.steamId}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={isTh ? "ค้นหาชื่อเกม..." : "Filter games..."}
                    className="h-9 w-48 rounded-xl border border-slate-200 bg-white pr-3 pl-8 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
                <Link
                  href={`/?owner=${encodeURIComponent(selectedAccount.steamId)}`}
                  className="inline-flex h-9 items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <span>{isTh ? "เปิดในคลังเกมเต็ม" : "View in Library"}</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>

            {loadingGames ? (
              <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="h-36 animate-pulse rounded-2xl bg-slate-200/70 dark:bg-slate-800/50" />
                ))}
              </div>
            ) : games.length === 0 ? (
              <div className="mt-6 rounded-2xl border border-dashed border-slate-300 px-4 py-10 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                {isTh
                  ? "ไม่พบเกมสำหรับบัญชีนี้ (ลองล้างคำค้นหา หรือตรวจสอบว่า Steam Game Details เปิดเป็น Public)"
                  : "No visible games found for this account."}
              </div>
            ) : (
              <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {games.map((g) => (
                  <Link
                    key={g.appid}
                    href={`/games/${g.appid}`}
                    className="group overflow-hidden rounded-2xl border border-slate-200/80 bg-white/80 transition hover:border-indigo-400 dark:border-slate-800 dark:bg-slate-900/70"
                  >
                    <div className="relative aspect-[460/215] w-full overflow-hidden bg-slate-900">
                      <GameHeaderImg
                        src={g.headerImage}
                        alt={g.name}
                        className="transition duration-300 group-hover:scale-105"
                      />
                    </div>
                    <div className="p-3">
                      <div className="truncate font-display text-xs font-bold text-slate-900 dark:text-white">
                        {g.name}
                      </div>
                      <div className="mt-1 flex items-center justify-between font-mono text-[10px] text-slate-500 dark:text-slate-400">
                        <span>{g.copyCount} {g.copyCount === 1 ? "copy" : "copies"}</span>
                        <span>{formatPlaytime(g.playtimeMinutes)}</span>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>
        ) : null}
      </div>
    </div>
  );
}
