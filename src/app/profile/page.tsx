"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowUpRight,
  CheckCircle2,
  Crown,
  ExternalLink,
  EyeOff,
  Gamepad2,
  Link2,
  Loader2,
  LogIn,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
  Unlink,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { GameHeaderImg } from "@/components/ui/GameHeaderImg";
import { useAuth } from "@/components/AuthProvider";
import { cn, formatPlaytime } from "@/lib/utils";

interface FamilyMemberItem {
  id: string;
  userId: string;
  username: string;
  displayName: string;
  role: "head" | "member";
  familyRole: "head" | "member";
  joinedAt: number;
  steamId: string | null;
  steamDisplayName: string | null;
  steamAvatarUrl: string | null;
  isVerified: boolean;
  visibilityState: number | null;
  lastSyncedAt: number | null;
  ownedGameCount: number;
}

interface FamilyDetail {
  id: string;
  name: string;
  ownerUserId: string;
  memberCount: number;
  members: FamilyMemberItem[];
}

interface OwnedGameItem {
  appid: number;
  name: string;
  headerImage: string | null;
  copyCount: number;
  playtimeMinutes: number;
  reviewPct: number | null;
}

function reviewBadgeClass(pct: number | null) {
  if (pct === null || pct === undefined) {
    return "bg-[#f3f4f6] text-[#6b7280] dark:bg-[#171a21] dark:text-[#6b7280]";
  }
  if (pct >= 80) {
    return "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400";
  }
  if (pct >= 60) {
    return "bg-amber-500/12 text-amber-700 dark:text-amber-400";
  }
  return "bg-rose-500/12 text-rose-700 dark:text-rose-400";
}

function ProfileContent() {
  const searchParams = useSearchParams();
  const { user, loading: authLoading, refreshAuth } = useAuth();

  const steamParam = searchParams.get("steam");
  const steamReason = searchParams.get("reason");
  const syncedParam = searchParams.get("synced");

  const [family, setFamily] = useState<FamilyDetail | null>(null);
  const [myRole, setMyRole] = useState<"head" | "member" | null>(null);
  const [isPinAdmin, setIsPinAdmin] = useState(false);
  const [loadingFamily, setLoadingFamily] = useState(false);

  const [selectedSteamId, setSelectedSteamId] = useState<string>("");
  const [selectedLabel, setSelectedLabel] = useState<string>("");
  const [games, setGames] = useState<OwnedGameItem[]>([]);
  const [gamesTotal, setGamesTotal] = useState(0);
  const [loadingGames, setLoadingGames] = useState(false);
  const [search, setSearch] = useState("");

  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(
    steamParam === "linked"
      ? {
          type: "ok",
          text:
            syncedParam && Number(syncedParam) > 0
              ? `Steam account verified and synced ${syncedParam} games.`
              : "Steam account linked and verified via OpenID.",
        }
      : steamParam === "cancelled"
        ? { type: "err", text: "Steam linking was cancelled." }
        : steamParam === "error"
          ? {
              type: "err",
              text:
                steamReason === "already_linked"
                  ? "This Steam account is already verified and linked to another user."
                  : "Could not link Steam account.",
            }
          : null
  );

  const [busyAction, setBusyAction] = useState(false);
  const [syncingMe, setSyncingMe] = useState(false);

  const [newFamilyName, setNewFamilyName] = useState("");
  const [friendUsername, setFriendUsername] = useState("");

  const isHead = myRole === "head" || isPinAdmin;

  const loadFamily = useCallback(async () => {
    setLoadingFamily(true);
    try {
      const res = await fetch("/api/family", { cache: "no-store" });
      if (!res.ok) {
        setFamily(null);
        setMyRole(null);
        setIsPinAdmin(false);
        return;
      }
      const data = await res.json();
      setFamily(data.family ?? null);
      setMyRole(data.myRole ?? null);
      setIsPinAdmin(Boolean(data.isPinAdmin));

      const members: FamilyMemberItem[] = data.family?.members || [];
      const firstWithSteam =
        (user?.steamId && members.find((m) => m.steamId === user.steamId)) ||
        members.find((m) => m.steamId);
      if (firstWithSteam?.steamId) {
        setSelectedSteamId((cur) => cur || firstWithSteam.steamId!);
        setSelectedLabel(
          (cur) => cur || firstWithSteam.steamDisplayName || firstWithSteam.displayName
        );
      } else if (user?.steamId) {
        setSelectedSteamId((cur) => cur || user.steamId!);
        setSelectedLabel((cur) => cur || user.steamDisplayName || user.displayName);
      }
    } finally {
      setLoadingFamily(false);
    }
  }, [user]);

  useEffect(() => {
    if (authLoading) return;
    loadFamily();
  }, [authLoading, loadFamily]);

  useEffect(() => {
    if (!selectedSteamId) {
      setGames([]);
      setGamesTotal(0);
      return;
    }
    setLoadingGames(true);
    const params = new URLSearchParams({
      owner: selectedSteamId,
      limit: "48",
      sort: "review_desc",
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

  const handleSyncMyGames = async () => {
    setSyncingMe(true);
    setNotice(null);
    try {
      const res = await fetch("/api/steam/sync-me", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setNotice({
          type: "err",
          text: data.warning || data.error || "Could not sync Steam games.",
        });
        return;
      }
      setNotice({
        type: "ok",
        text: `Synced ${data.syncedCount} Steam games${data.displayName ? ` for ${data.displayName}` : ""}.`,
      });
      await refreshAuth();
      await loadFamily();
    } finally {
      setSyncingMe(false);
    }
  };

  const handleUnlinkSteam = async () => {
    if (!window.confirm("Unlink your Steam account?")) return;
    setBusyAction(true);
    setNotice(null);
    try {
      const res = await fetch("/api/auth/steam/unlink", { method: "POST" });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setNotice({ type: "err", text: d.error || "Failed to unlink Steam." });
        return;
      }
      setSelectedSteamId("");
      setNotice({ type: "ok", text: "Steam account unlinked." });
      await refreshAuth();
      await loadFamily();
    } finally {
      setBusyAction(false);
    }
  };

  const handleCreateFamily = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFamilyName.trim()) return;
    setBusyAction(true);
    setNotice(null);
    try {
      const res = await fetch("/api/family", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newFamilyName.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNotice({ type: "err", text: data.error || "Failed to create family." });
        return;
      }
      setNewFamilyName("");
      setNotice({ type: "ok", text: "Family created. You are now the Head." });
      await refreshAuth();
      await loadFamily();
    } finally {
      setBusyAction(false);
    }
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = friendUsername.trim().replace(/^@+/, "");
    if (!cleaned) return;
    setBusyAction(true);
    setNotice(null);
    try {
      const res = await fetch("/api/family/members", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: cleaned, familyId: family?.id }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNotice({ type: "err", text: data.error || "Failed to add member." });
        return;
      }
      setFriendUsername("");
      setNotice({
        type: "ok",
        text: `Added @${data.username} to your family${data.syncedCount ? ` (${data.syncedCount} games synced)` : ""}.`,
      });
      await loadFamily();
    } finally {
      setBusyAction(false);
    }
  };

  const handleTransferHead = async (member: FamilyMemberItem) => {
    if (!window.confirm(`Transfer Family Head role to ${member.displayName}?`)) return;
    setBusyAction(true);
    setNotice(null);
    try {
      const res = await fetch("/api/family/members", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: member.userId, transferHead: true }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNotice({ type: "err", text: data.error || "Failed to transfer head." });
        return;
      }
      setNotice({ type: "ok", text: `Transferred Head role to ${member.displayName}.` });
      await refreshAuth();
      await loadFamily();
    } finally {
      setBusyAction(false);
    }
  };

  const handleRemoveMember = async (member: FamilyMemberItem) => {
    if (!window.confirm(`Remove ${member.displayName} from this family?`)) return;
    setBusyAction(true);
    setNotice(null);
    try {
      const res = await fetch(
        `/api/family/members?userId=${encodeURIComponent(member.userId)}`,
        { method: "DELETE" }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNotice({ type: "err", text: data.error || "Failed to remove member." });
        return;
      }
      setNotice({ type: "ok", text: `Removed ${member.displayName} from family.` });
      await loadFamily();
    } finally {
      setBusyAction(false);
    }
  };

  const handleLeaveFamily = async () => {
    const msg =
      myRole === "head"
        ? "Dissolve this family? (Only allowed when no other members remain)"
        : "Leave this family?";
    if (!window.confirm(msg)) return;
    setBusyAction(true);
    setNotice(null);
    try {
      const res = await fetch("/api/family", { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNotice({ type: "err", text: data.error || "Action failed." });
        return;
      }
      setNotice({ type: "ok", text: "You left the family." });
      await refreshAuth();
      await loadFamily();
    } finally {
      setBusyAction(false);
    }
  };

  const roleBadge = (role: "head" | "member" | null) => {
    if (role === "head") {
      return (
        <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-amber-500/12 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-amber-700 dark:text-amber-400">
          <Crown className="h-3 w-3" />
          HEAD
        </span>
      );
    }
    if (role === "member") {
      return (
        <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#e2e5ea] bg-[#f3f4f6] px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-[#4b5563] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2]">
          MEMBER
        </span>
      );
    }
    return (
      <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#e2e5ea] bg-[#f3f4f6] px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-[#6b7280] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#6b7280]">
        NO FAMILY
      </span>
    );
  };

  const steamBadges = (
    steamId: string | null,
    isVerified: boolean,
    visibilityState: number | null
  ) => {
    if (!steamId) {
      return (
        <span className="inline-flex items-center gap-1 rounded-md border border-[#e2e5ea] bg-[#f3f4f6] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#6b7280] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#6b7280]">
          Not Linked
        </span>
      );
    }
    return (
      <span className="inline-flex flex-wrap items-center gap-1">
        {isVerified ? (
          <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/12 px-1.5 py-0.5 font-mono text-[10px] font-medium text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="h-3 w-3" />
            Verified
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/12 px-1.5 py-0.5 font-mono text-[10px] font-medium text-amber-700 dark:text-amber-400">
            <ShieldAlert className="h-3 w-3" />
            Unverified
          </span>
        )}
        {visibilityState !== null && visibilityState !== 3 ? (
          <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/12 px-1.5 py-0.5 font-mono text-[10px] font-medium text-amber-700 dark:text-amber-400">
            <EyeOff className="h-3 w-3" />
            Private
          </span>
        ) : null}
      </span>
    );
  };

  return (
    <div className="min-h-screen bg-[#f8f9fb] pb-24 dark:bg-[#0a0b0e]">
      <div className="mx-auto max-w-5xl space-y-6 px-4 pt-8 sm:px-6 lg:px-8">
        {notice ? (
          <div
            className={cn(
              "flex items-center justify-between gap-3 overflow-hidden rounded-xl border px-4 py-3 text-xs font-medium",
              notice.type === "ok"
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                : "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-400"
            )}
          >
            <span className="min-w-0 truncate">{notice.text}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="shrink-0 opacity-70 hover:opacity-100"
              aria-label="Dismiss"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ) : null}

        {/* Section 1: My Account & Steam Link */}
        <section className="overflow-hidden rounded-2xl border border-[#e2e5ea] bg-white p-6 dark:border-[#252a34] dark:bg-[#111318]">
          {authLoading ? (
            <div className="flex items-center gap-3 text-sm text-[#6b7280]">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Loading profile...</span>
            </div>
          ) : user ? (
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex min-w-0 items-center gap-4">
                {user.steamAvatarUrl ? (
                  <img
                    src={user.steamAvatarUrl}
                    alt={user.displayName}
                    className="h-14 w-14 shrink-0 rounded-xl border border-[#e2e5ea] object-cover dark:border-[#252a34]"
                  />
                ) : (
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-[#e2e5ea] bg-[#f3f4f6] text-[#4b5563] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2]">
                    {user.familyRole === "head" ? (
                      <Crown className="h-6 w-6 text-amber-500" />
                    ) : (
                      <Users className="h-6 w-6" />
                    )}
                  </div>
                )}
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="truncate font-display text-xl font-semibold tracking-tight text-[#0f1115] dark:text-[#f0f2f5]">
                      {user.steamDisplayName || user.displayName}
                    </h1>
                    {roleBadge(user.familyRole)}
                  </div>
                  <p className="truncate text-xs text-[#6b7280] dark:text-[#9aa3b2]">
                    @{user.username}
                    {user.familyName ? ` · ${user.familyName}` : ""}
                    {user.steamId ? ` · ${user.ownedGameCount} games` : ""}
                  </p>
                  <div>
                    {steamBadges(
                      user.steamId,
                      user.steamVerified,
                      user.steamVisibilityState
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <a
                  href="/api/auth/steam/link"
                  className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg border border-[#e2e5ea] bg-white px-3.5 text-xs font-medium leading-none text-[#0f1115] transition hover:border-[#cfd5de] hover:bg-[#f3f4f6] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#f0f2f5] dark:hover:border-[#323946] dark:hover:bg-[#1e222b]"
                >
                  <Link2 className="h-3.5 w-3.5" />
                  <span>{user.steamId ? "Re-link Steam" : "Link with Steam"}</span>
                  <ExternalLink className="h-3 w-3 text-[#6b7280]" />
                </a>

                {user.steamId ? (
                  <>
                    <button
                      type="button"
                      disabled={syncingMe}
                      onClick={handleSyncMyGames}
                      className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg bg-[#0f1115] px-4 text-xs font-medium leading-none text-white transition hover:bg-zinc-800 disabled:opacity-50 dark:bg-[#f0f2f5] dark:text-[#0a0b0e] dark:hover:bg-white"
                    >
                      <RefreshCw className={cn("h-3.5 w-3.5", syncingMe && "animate-spin")} />
                      <span>{syncingMe ? "Syncing..." : "Sync My Games"}</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={handleUnlinkSteam}
                      className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg border border-[#e2e5ea] bg-white px-3.5 text-xs font-medium leading-none text-rose-600 transition hover:border-rose-400/60 hover:bg-rose-500/5 disabled:opacity-50 dark:border-[#252a34] dark:bg-[#171a21] dark:text-rose-400 dark:hover:border-rose-500/40"
                    >
                      <Unlink className="h-3.5 w-3.5" />
                      <span>Unlink</span>
                    </button>
                  </>
                ) : null}
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="min-w-0">
                <h1 className="font-display text-xl font-semibold tracking-tight text-[#0f1115] dark:text-[#f0f2f5]">
                  Profile &amp; Steam Family
                </h1>
                <p className="mt-1 text-xs text-[#6b7280] dark:text-[#9aa3b2]">
                  Sign in to link your Steam account, create a Family, and sync your games.
                </p>
              </div>
              <Link
                href="/login"
                className="inline-flex h-10 shrink-0 items-center gap-2 rounded-lg bg-[#0f1115] px-4 text-xs font-medium leading-none text-white transition hover:bg-zinc-800 dark:bg-[#f0f2f5] dark:text-[#0a0b0e] dark:hover:bg-white"
              >
                <LogIn className="h-4 w-4" />
                <span>Sign In / Register</span>
              </Link>
            </div>
          )}
        </section>

        {/* Section 2: My Family */}
        {user || isPinAdmin ? (
          <section className="overflow-hidden rounded-2xl border border-[#e2e5ea] bg-white p-6 dark:border-[#252a34] dark:bg-[#111318]">
            {loadingFamily ? (
              <div className="flex items-center gap-2 text-xs text-[#6b7280]">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Loading family...</span>
              </div>
            ) : !family ? (
              <div className="space-y-4">
                <div>
                  <h2 className="font-display text-base font-semibold tracking-tight text-[#0f1115] dark:text-[#f0f2f5]">
                    My Family
                  </h2>
                  <p className="mt-0.5 text-xs text-[#6b7280] dark:text-[#9aa3b2]">
                    Create a Family to become Head and add friends by username, or wait for a Family Head to add your @username.
                  </p>
                </div>

                <form
                  onSubmit={handleCreateFamily}
                  className="flex flex-wrap items-center gap-2"
                >
                  <input
                    type="text"
                    required
                    value={newFamilyName}
                    onChange={(e) => setNewFamilyName(e.target.value)}
                    placeholder="Family name (e.g. Squad Home)"
                    maxLength={60}
                    className="h-10 min-w-0 flex-1 rounded-lg border border-[#e2e5ea] bg-[#f8f9fb] px-3 text-sm leading-none text-[#0f1115] placeholder-[#6b7280] transition focus:border-[#3b82f6] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/15 sm:max-w-sm dark:border-[#252a34] dark:bg-[#0a0b0e] dark:text-[#f0f2f5] dark:focus:bg-[#111318]"
                  />
                  <button
                    type="submit"
                    disabled={busyAction}
                    className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg bg-[#0f1115] px-4 text-xs font-medium leading-none text-white transition hover:bg-zinc-800 disabled:opacity-50 dark:bg-[#f0f2f5] dark:text-[#0a0b0e] dark:hover:bg-white"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Create Family</span>
                  </button>
                </form>
              </div>
            ) : (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="flex flex-wrap items-center gap-2 font-display text-lg font-semibold tracking-tight text-[#0f1115] dark:text-[#f0f2f5]">
                      <Users className="h-4 w-4 shrink-0 text-[#6b7280]" strokeWidth={1.75} />
                      <span className="truncate">{family.name}</span>
                      <span className="shrink-0 rounded-md border border-[#e2e5ea] bg-[#f3f4f6] px-2 py-0.5 font-mono text-[11px] font-medium text-[#6b7280] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2]">
                        {family.memberCount} {family.memberCount === 1 ? "member" : "members"}
                      </span>
                    </h2>
                    <p className="mt-0.5 text-xs text-[#6b7280] dark:text-[#9aa3b2]">
                      Select any member with a linked Steam account to preview their games below.
                    </p>
                  </div>

                  {user ? (
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={handleLeaveFamily}
                      className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg border border-[#e2e5ea] bg-white px-3.5 text-xs font-medium leading-none text-[#4b5563] transition hover:border-rose-400/60 hover:text-rose-600 dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2] dark:hover:border-rose-500/40 dark:hover:text-rose-400"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span>{myRole === "head" ? "Dissolve Family" : "Leave Family"}</span>
                    </button>
                  ) : null}
                </div>

                {/* Head: Add Friend by @username */}
                {isHead ? (
                  <form
                    onSubmit={handleAddMember}
                    className="flex flex-wrap items-center gap-2 rounded-xl border border-[#e2e5ea] bg-[#f3f4f6] p-3 dark:border-[#252a34] dark:bg-[#171a21]"
                  >
                    <div className="relative min-w-0 flex-1 sm:max-w-xs">
                      <UserPlus className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#6b7280]" />
                      <input
                        type="text"
                        required
                        value={friendUsername}
                        onChange={(e) => setFriendUsername(e.target.value)}
                        placeholder="@username of registered friend"
                        className="h-10 w-full rounded-lg border border-[#e2e5ea] bg-white pr-3 pl-9 text-sm leading-none text-[#0f1115] placeholder-[#6b7280] transition focus:border-[#3b82f6] focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/15 dark:border-[#252a34] dark:bg-[#0a0b0e] dark:text-[#f0f2f5]"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={busyAction}
                      className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg bg-[#0f1115] px-4 text-xs font-medium leading-none text-white transition hover:bg-zinc-800 disabled:opacity-50 dark:bg-[#f0f2f5] dark:text-[#0a0b0e] dark:hover:bg-white"
                    >
                      {busyAction ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Plus className="h-3.5 w-3.5" />
                      )}
                      <span>Add Member</span>
                    </button>
                  </form>
                ) : null}

                {/* Member Roster */}
                <div className="divide-y divide-[#e2e5ea] overflow-hidden rounded-xl border border-[#e2e5ea] dark:divide-[#252a34] dark:border-[#252a34]">
                  {family.members.map((m) => {
                    const isSelected = Boolean(m.steamId && selectedSteamId === m.steamId);
                    return (
                      <div
                        key={m.userId}
                        onClick={() => {
                          if (m.steamId) {
                            setSelectedSteamId(m.steamId);
                            setSelectedLabel(m.steamDisplayName || m.displayName);
                          }
                        }}
                        className={cn(
                          "flex flex-wrap items-center justify-between gap-3 bg-white px-4 py-3 transition dark:bg-[#111318]",
                          m.steamId
                            ? "cursor-pointer hover:bg-[#f3f4f6] dark:hover:bg-[#171a21]"
                            : "",
                          isSelected ? "bg-[#f3f4f6] dark:bg-[#171a21]" : ""
                        )}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          {m.steamAvatarUrl ? (
                            <img
                              src={m.steamAvatarUrl}
                              alt={m.steamDisplayName || m.displayName}
                              className="h-10 w-10 shrink-0 rounded-lg border border-[#e2e5ea] object-cover dark:border-[#252a34]"
                            />
                          ) : (
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#e2e5ea] bg-[#f3f4f6] text-[#6b7280] dark:border-[#252a34] dark:bg-[#171a21]">
                              {m.role === "head" ? (
                                <Crown className="h-4 w-4 text-amber-500" />
                              ) : (
                                <Users className="h-4 w-4" />
                              )}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="truncate font-display text-sm font-medium text-[#0f1115] dark:text-[#f0f2f5]">
                                {m.steamDisplayName || m.displayName}
                              </span>
                              {roleBadge(m.role)}
                              <span className="truncate text-[11px] text-[#6b7280]">
                                @{m.username}
                              </span>
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-2">
                              {steamBadges(m.steamId, m.isVerified, m.visibilityState)}
                              {m.steamId ? (
                                <span className="font-mono text-[10px] text-[#6b7280] dark:text-[#9aa3b2]">
                                  {m.ownedGameCount} {m.ownedGameCount === 1 ? "game" : "games"}
                                </span>
                              ) : null}
                            </div>
                          </div>
                        </div>

                        {isHead && m.role !== "head" ? (
                          <div
                            className="flex shrink-0 items-center gap-1.5"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              disabled={busyAction}
                              onClick={() => handleTransferHead(m)}
                              title="Transfer Head Role"
                              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#e2e5ea] bg-white px-2.5 text-xs font-medium text-[#4b5563] transition hover:border-amber-500/40 hover:text-amber-700 dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2] dark:hover:text-amber-400"
                            >
                              <Crown className="h-3.5 w-3.5" />
                              <span className="hidden sm:inline">Make Head</span>
                            </button>
                            <button
                              type="button"
                              disabled={busyAction}
                              onClick={() => handleRemoveMember(m)}
                              title="Remove from Family"
                              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#e2e5ea] bg-white px-2.5 text-xs font-medium text-rose-600 transition hover:border-rose-400/60 hover:bg-rose-500/5 dark:border-[#252a34] dark:bg-[#171a21] dark:text-rose-400 dark:hover:border-rose-500/40"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span className="hidden sm:inline">Remove</span>
                            </button>
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </section>
        ) : null}

        {/* Section 3: Selected Member Games (Compact Rows) */}
        {selectedSteamId ? (
          <section className="overflow-hidden rounded-2xl border border-[#e2e5ea] bg-white p-6 dark:border-[#252a34] dark:bg-[#111318]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="flex flex-wrap items-center gap-2 font-display text-base font-semibold tracking-tight text-[#0f1115] dark:text-[#f0f2f5]">
                  <Gamepad2 className="h-4 w-4 shrink-0 text-[#6b7280]" strokeWidth={1.75} />
                  <span className="truncate">
                    Games Owned by {selectedLabel || "Member"}
                  </span>
                  <span className="shrink-0 rounded-md border border-[#e2e5ea] bg-[#f3f4f6] px-2 py-0.5 font-mono text-[11px] font-medium text-[#6b7280] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2]">
                    {gamesTotal}
                  </span>
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#6b7280]" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Filter games..."
                    className="h-10 w-48 rounded-lg border border-[#e2e5ea] bg-[#f8f9fb] pr-3 pl-8 text-xs leading-none text-[#0f1115] placeholder-[#6b7280] transition focus:border-[#3b82f6] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/15 dark:border-[#252a34] dark:bg-[#0a0b0e] dark:text-[#f0f2f5] dark:focus:bg-[#111318]"
                  />
                </div>
                <Link
                  href={`/?owner=${encodeURIComponent(selectedSteamId)}`}
                  className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg border border-[#e2e5ea] bg-white px-3.5 text-xs font-medium leading-none text-[#0f1115] transition hover:border-[#cfd5de] hover:bg-[#f3f4f6] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#f0f2f5] dark:hover:border-[#323946] dark:hover:bg-[#1e222b]"
                >
                  <span>View in Library</span>
                  <ArrowUpRight className="h-3.5 w-3.5 text-[#6b7280]" />
                </Link>
              </div>
            </div>

            {loadingGames ? (
              <div className="mt-5 space-y-2">
                {[0, 1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className="h-14 animate-pulse rounded-lg bg-[#f3f4f6] dark:bg-[#171a21]"
                  />
                ))}
              </div>
            ) : games.length === 0 ? (
              <div className="mt-6 rounded-xl border border-dashed border-[#cfd5de] px-4 py-10 text-center text-xs text-[#6b7280] dark:border-[#323946] dark:text-[#9aa3b2]">
                No synced games yet. Ensure Steam Game Details are Public and click Sync My Games.
              </div>
            ) : (
              <div className="mt-5 divide-y divide-[#e2e5ea] overflow-hidden rounded-xl border border-[#e2e5ea] dark:divide-[#252a34] dark:border-[#252a34]">
                {games.map((g) => (
                  <Link
                    key={g.appid}
                    href={`/games/${g.appid}`}
                    className="group flex min-w-0 items-center gap-3 bg-white px-3 py-2 transition hover:bg-[#f3f4f6] dark:bg-[#111318] dark:hover:bg-[#171a21]"
                  >
                    <div className="relative h-11 w-24 shrink-0 overflow-hidden rounded-md bg-[#171a21]">
                      <GameHeaderImg
                        src={g.headerImage}
                        alt={g.name}
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-display text-sm font-medium text-[#0f1115] dark:text-[#f0f2f5]">
                        {g.name}
                      </div>
                      <div className="mt-0.5 flex items-center gap-2 font-mono text-[10px] text-[#6b7280] dark:text-[#9aa3b2]">
                        <span>
                          {g.copyCount} {g.copyCount === 1 ? "copy" : "copies"}
                        </span>
                        <span>&middot;</span>
                        <span>{formatPlaytime(g.playtimeMinutes)}</span>
                      </div>
                    </div>
                    <span
                      className={cn(
                        "shrink-0 rounded-md px-2 py-1 font-mono text-xs font-medium",
                        reviewBadgeClass(g.reviewPct)
                      )}
                    >
                      {g.reviewPct !== null && g.reviewPct !== undefined
                        ? `${Math.round(g.reviewPct)}%`
                        : "—"}
                    </span>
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

export default function ProfilePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#f8f9fb] px-4 py-10 dark:bg-[#0a0b0e]">
          <div className="mx-auto max-w-5xl">
            <div className="h-32 animate-pulse rounded-2xl border border-[#e2e5ea] bg-white dark:border-[#252a34] dark:bg-[#111318]" />
          </div>
        </div>
      }
    >
      <ProfileContent />
    </Suspense>
  );
}
