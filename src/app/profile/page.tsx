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
import { MeshGradientBackdrop } from "@/components/visuals/MeshGradientBackdrop";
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
    return "bg-slate-200/70 text-slate-500 dark:bg-slate-800 dark:text-slate-400";
  }
  if (pct >= 80) {
    return "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300";
  }
  if (pct >= 60) {
    return "bg-amber-500/15 text-amber-700 dark:text-amber-300";
  }
  return "bg-rose-500/15 text-rose-700 dark:text-rose-300";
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
              ? `Steam account verified and synced ${syncedParam} games!`
              : "Steam account linked and verified via OpenID!",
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

  // Create Family / Add Friend by @username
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
        <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-amber-500/15 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-amber-700 dark:text-amber-300">
          <Crown className="h-3 w-3" />
          HEAD
        </span>
      );
    }
    if (role === "member") {
      return (
        <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-indigo-500/15 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-indigo-700 dark:text-indigo-300">
          MEMBER
        </span>
      );
    }
    return (
      <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-slate-200 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-slate-600 dark:bg-slate-800 dark:text-slate-400">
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
        <span className="inline-flex items-center gap-1 rounded-md bg-slate-200/70 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
          Not Linked
        </span>
      );
    }
    return (
      <span className="inline-flex flex-wrap items-center gap-1">
        {isVerified ? (
          <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="h-3 w-3" />
            Verified
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-700 dark:text-amber-300">
            <ShieldAlert className="h-3 w-3" />
            Unverified
          </span>
        )}
        {visibilityState !== null && visibilityState !== 3 ? (
          <span className="inline-flex items-center gap-1 rounded-md bg-rose-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-rose-700 dark:text-rose-300">
            <EyeOff className="h-3 w-3" />
            Private
          </span>
        ) : null}
      </span>
    );
  };

  return (
    <div className="relative min-h-screen pb-24">
      <MeshGradientBackdrop intensity="subtle" />

      <div className="relative z-10 mx-auto max-w-6xl space-y-6 px-4 pt-8 sm:px-6 lg:px-8">
        {notice ? (
          <div
            className={cn(
              "flex items-center justify-between gap-3 overflow-hidden rounded-2xl border px-4 py-3 text-xs font-medium",
              notice.type === "ok"
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                : "border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300"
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
        <section className="bento-card overflow-hidden rounded-3xl p-6">
          {authLoading ? (
            <div className="flex items-center gap-3 text-sm text-slate-500">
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
                    className="h-16 w-16 shrink-0 rounded-2xl border border-slate-200 object-cover dark:border-slate-700"
                  />
                ) : (
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-500">
                    {user.familyRole === "head" ? (
                      <Crown className="h-8 w-8 text-amber-500" />
                    ) : (
                      <Users className="h-8 w-8" />
                    )}
                  </div>
                )}
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="truncate font-display text-2xl font-bold text-slate-900 dark:text-white">
                      {user.steamDisplayName || user.displayName}
                    </h1>
                    {roleBadge(user.familyRole)}
                  </div>
                  <p className="truncate text-xs text-slate-500 dark:text-slate-400">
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
                  className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-bold leading-none text-white transition hover:bg-emerald-500"
                >
                  <Link2 className="h-3.5 w-3.5" />
                  <span>{user.steamId ? "Re-link Steam" : "Link with Steam"}</span>
                  <ExternalLink className="h-3 w-3 opacity-80" />
                </a>

                {user.steamId ? (
                  <>
                    <button
                      type="button"
                      disabled={syncingMe}
                      onClick={handleSyncMyGames}
                      className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-indigo-600 px-4 text-xs font-bold leading-none text-white transition hover:bg-indigo-500 disabled:opacity-50"
                    >
                      <RefreshCw className={cn("h-3.5 w-3.5", syncingMe && "animate-spin")} />
                      <span>{syncingMe ? "Syncing..." : "Sync My Games"}</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={handleUnlinkSteam}
                      className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-rose-300 bg-white px-3.5 text-xs font-semibold leading-none text-rose-600 transition hover:bg-rose-50 disabled:opacity-50 dark:border-rose-900/60 dark:bg-slate-900 dark:text-rose-400"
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
                <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                  Profile &amp; Steam Family
                </h1>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Sign in to link your Steam account, create a Family, and sync your games.
                </p>
              </div>
              <Link
                href="/login"
                className="inline-flex h-10 shrink-0 items-center gap-2 rounded-xl bg-indigo-600 px-4 text-xs font-bold leading-none text-white transition hover:bg-indigo-500"
              >
                <LogIn className="h-4 w-4" />
                <span>Sign In / Register</span>
              </Link>
            </div>
          )}
        </section>

        {/* Section 2: My Family */}
        {user || isPinAdmin ? (
          <section className="bento-card overflow-hidden rounded-3xl p-6">
            {loadingFamily ? (
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Loading family...</span>
              </div>
            ) : !family ? (
              <div className="space-y-4">
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                    My Family
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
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
                    className="h-10 min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3.5 text-sm leading-none text-slate-900 focus:border-indigo-500 focus:outline-none sm:max-w-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                  <button
                    type="submit"
                    disabled={busyAction}
                    className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-amber-500 px-4 text-xs font-bold leading-none text-slate-950 transition hover:bg-amber-400 disabled:opacity-50"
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
                    <h2 className="flex flex-wrap items-center gap-2 font-display text-xl font-bold text-slate-900 dark:text-white">
                      <Users className="h-5 w-5 shrink-0 text-indigo-500" />
                      <span className="truncate">{family.name}</span>
                      <span className="shrink-0 rounded-lg bg-indigo-500/10 px-2 py-0.5 font-mono text-xs font-semibold text-indigo-600 dark:text-indigo-300">
                        {family.memberCount} {family.memberCount === 1 ? "member" : "members"}
                      </span>
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      Click any member with a linked Steam account to preview their games below.
                    </p>
                  </div>

                  {user ? (
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={handleLeaveFamily}
                      className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold leading-none text-slate-600 transition hover:border-rose-400 hover:text-rose-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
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
                    className="flex flex-wrap items-center gap-2 rounded-2xl border border-indigo-500/25 bg-indigo-500/5 p-3"
                  >
                    <div className="relative min-w-0 flex-1 sm:max-w-xs">
                      <UserPlus className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        required
                        value={friendUsername}
                        onChange={(e) => setFriendUsername(e.target.value)}
                        placeholder="@username of registered friend"
                        className="h-10 w-full rounded-xl border border-slate-200 bg-white pr-3.5 pl-9 text-sm leading-none text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={busyAction}
                      className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-indigo-600 px-4 text-xs font-bold leading-none text-white transition hover:bg-indigo-500 disabled:opacity-50"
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
                <div className="divide-y divide-slate-200/70 overflow-hidden rounded-2xl border border-slate-200/80 dark:divide-slate-800 dark:border-slate-800">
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
                          "flex flex-wrap items-center justify-between gap-3 bg-white/75 px-4 py-3 transition dark:bg-slate-900/50",
                          m.steamId
                            ? "cursor-pointer hover:bg-indigo-50/40 dark:hover:bg-slate-800/60"
                            : "",
                          isSelected ? "bg-indigo-50/70 dark:bg-indigo-950/30" : ""
                        )}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          {m.steamAvatarUrl ? (
                            <img
                              src={m.steamAvatarUrl}
                              alt={m.steamDisplayName || m.displayName}
                              className="h-10 w-10 shrink-0 rounded-xl object-cover"
                            />
                          ) : (
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-200/80 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                              {m.role === "head" ? (
                                <Crown className="h-5 w-5 text-amber-500" />
                              ) : (
                                <Users className="h-5 w-5" />
                              )}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="truncate font-display text-sm font-bold text-slate-900 dark:text-white">
                                {m.steamDisplayName || m.displayName}
                              </span>
                              {roleBadge(m.role)}
                              <span className="truncate text-[11px] text-slate-400">
                                @{m.username}
                              </span>
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-2">
                              {steamBadges(m.steamId, m.isVerified, m.visibilityState)}
                              {m.steamId ? (
                                <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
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
                              className="inline-flex h-9 items-center gap-1 rounded-xl border border-amber-300 bg-white px-2.5 text-xs font-semibold text-amber-700 transition hover:bg-amber-50 dark:border-amber-800/70 dark:bg-slate-900 dark:text-amber-300"
                            >
                              <Crown className="h-3.5 w-3.5" />
                              <span className="hidden sm:inline">Make Head</span>
                            </button>
                            <button
                              type="button"
                              disabled={busyAction}
                              onClick={() => handleRemoveMember(m)}
                              title="Remove from Family"
                              className="inline-flex h-9 items-center gap-1 rounded-xl border border-rose-300 bg-white px-2.5 text-xs font-semibold text-rose-600 transition hover:bg-rose-50 dark:border-rose-900/60 dark:bg-slate-900 dark:text-rose-400"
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
          <section className="bento-card overflow-hidden rounded-3xl p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="flex flex-wrap items-center gap-2 font-display text-lg font-bold text-slate-900 dark:text-white">
                  <Gamepad2 className="h-5 w-5 shrink-0 text-indigo-500" />
                  <span className="truncate">
                    Games Owned by {selectedLabel || "Member"}
                  </span>
                  <span className="shrink-0 rounded-lg bg-indigo-500/10 px-2 py-0.5 font-mono text-xs font-semibold text-indigo-600 dark:text-indigo-300">
                    {gamesTotal}
                  </span>
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Filter games..."
                    className="h-10 w-48 rounded-xl border border-slate-200 bg-white pr-3 pl-8 text-xs leading-none text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
                <Link
                  href={`/?owner=${encodeURIComponent(selectedSteamId)}`}
                  className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold leading-none text-slate-700 hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <span>View in Library</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>

            {loadingGames ? (
              <div className="mt-5 space-y-2">
                {[0, 1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className="h-16 animate-pulse rounded-xl bg-slate-200/70 dark:bg-slate-800/50"
                  />
                ))}
              </div>
            ) : games.length === 0 ? (
              <div className="mt-6 rounded-2xl border border-dashed border-slate-300 px-4 py-10 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                No synced games yet. Ensure Steam Game Details are Public and click Sync My Games.
              </div>
            ) : (
              <div className="mt-5 divide-y divide-slate-200/70 overflow-hidden rounded-2xl border border-slate-200/80 dark:divide-slate-800 dark:border-slate-800">
                {games.map((g) => (
                  <Link
                    key={g.appid}
                    href={`/games/${g.appid}`}
                    className="group flex min-w-0 items-center gap-3 bg-white/80 px-3 py-2 transition hover:bg-indigo-50/60 dark:bg-slate-900/60 dark:hover:bg-slate-800/70"
                  >
                    <div className="relative h-11 w-24 shrink-0 overflow-hidden rounded-lg bg-slate-900">
                      <GameHeaderImg
                        src={g.headerImage}
                        alt={g.name}
                        className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-display text-sm font-bold text-slate-900 group-hover:text-indigo-600 dark:text-white dark:group-hover:text-indigo-300">
                        {g.name}
                      </div>
                      <div className="mt-0.5 flex items-center gap-2 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                        <span>
                          {g.copyCount} {g.copyCount === 1 ? "copy" : "copies"}
                        </span>
                        <span>&middot;</span>
                        <span>{formatPlaytime(g.playtimeMinutes)}</span>
                      </div>
                    </div>
                    <span
                      className={cn(
                        "shrink-0 rounded-lg px-2 py-1 font-mono text-xs font-bold",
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
        <div className="mx-auto max-w-6xl space-y-6 px-4 py-10">
          <div className="h-36 animate-pulse rounded-3xl bg-slate-200/70 dark:bg-slate-800/50" />
        </div>
      }
    >
      <ProfileContent />
    </Suspense>
  );
}
