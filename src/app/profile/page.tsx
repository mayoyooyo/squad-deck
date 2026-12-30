"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Crown,
  EyeOff,
  Gamepad2,
  KeyRound,
  Loader2,
  LogIn,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { GameHeaderImg } from "@/components/ui/GameHeaderImg";
import { useAuth } from "@/components/AuthProvider";
import { cn, formatPlaytime } from "@/lib/utils";

interface FamilyMemberItem {
  id: string;
  userId: string | null;
  username: string;
  displayName: string;
  role: "head" | "member";
  familyRole: "head" | "member";
  joinedAt: number;
  steamId: string | null;
  steamDisplayName: string | null;
  steamAvatarUrl: string | null;
  isVerified: boolean;
  hasLoggedIn?: boolean;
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

interface SteamFriendItem {
  steamId: string;
  displayName: string;
  avatarUrl: string | null;
  visibilityState: number | null;
  alreadyInFamily: boolean;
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
  if (pct >= 80) return "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400";
  if (pct >= 60) return "bg-amber-500/12 text-amber-700 dark:text-amber-400";
  return "bg-rose-500/12 text-rose-700 dark:text-rose-400";
}

function ProfileContent() {
  const { user, loading: authLoading, refreshAuth } = useAuth();

  const [family, setFamily] = useState<FamilyDetail | null>(null);
  const [myRole, setMyRole] = useState<"head" | "member" | null>(null);
  const [loadingFamily, setLoadingFamily] = useState(false);

  const [selectedSteamId, setSelectedSteamId] = useState<string>("");
  const [selectedLabel, setSelectedLabel] = useState<string>("");
  const [games, setGames] = useState<OwnedGameItem[]>([]);
  const [gamesTotal, setGamesTotal] = useState(0);
  const [loadingGames, setLoadingGames] = useState(false);
  const [search, setSearch] = useState("");

  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [copiedId, setCopiedId] = useState(false);
  const [syncingSteamId, setSyncingSteamId] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState(false);

  // Host: Steam Friends Picker
  const [friends, setFriends] = useState<SteamFriendItem[]>([]);
  const [loadingFriends, setLoadingFriends] = useState(false);
  const [friendsLoaded, setFriendsLoaded] = useState(false);
  const [friendsError, setFriendsError] = useState<string | null>(null);
  const [friendSearch, setFriendSearch] = useState("");
  const [selectedFriends, setSelectedFriends] = useState<Set<string>>(new Set());

  // Host: Paste SteamID64 / URL
  const [pasteInput, setPasteInput] = useState("");

  // Host: Optional JWT Token
  const [jwtToken, setJwtToken] = useState("");

  const isHost = myRole === "head" || user?.familyRole === "head";

  const loadFamily = useCallback(async () => {
    setLoadingFamily(true);
    try {
      const res = await fetch("/api/family", { cache: "no-store" });
      if (!res.ok) {
        setFamily(null);
        setMyRole(null);
        return;
      }
      const data = await res.json();
      setFamily(data.family ?? null);
      setMyRole(data.myRole ?? null);

      const members: FamilyMemberItem[] = data.family?.members || [];
      const firstWithSteam =
        (user?.steamId && members.find((m) => m.steamId === user.steamId)) ||
        members.find((m) => m.steamId);
      if (firstWithSteam?.steamId) {
        setSelectedSteamId((cur) => cur || firstWithSteam.steamId!);
        setSelectedLabel(
          (cur) => cur || firstWithSteam.steamDisplayName || firstWithSteam.displayName
        );
      } else if (user?.steamId && user.familyId) {
        setSelectedSteamId((cur) => cur || user.steamId!);
        setSelectedLabel((cur) => cur || user.steamDisplayName || user.displayName);
      }
    } finally {
      setLoadingFamily(false);
    }
  }, [user]);

  useEffect(() => {
    if (authLoading) return;
    if (!user || user.isPending) {
      setFamily(null);
      return;
    }
    loadFamily();
  }, [authLoading, user, loadFamily]);

  useEffect(() => {
    if (!selectedSteamId || !user?.familyId) {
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
  }, [selectedSteamId, search, user?.familyId]);

  const filteredFriends = useMemo(() => {
    const q = friendSearch.trim().toLowerCase();
    if (!q) return friends;
    return friends.filter(
      (f) =>
        f.displayName.toLowerCase().includes(q) ||
        f.steamId.includes(q)
    );
  }, [friends, friendSearch]);

  const handleCopySteamId = async (steamId: string) => {
    try {
      await navigator.clipboard.writeText(steamId);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleSyncSelf = async () => {
    if (!user?.steamId) return;
    setSyncingSteamId(user.steamId);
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
      setSyncingSteamId(null);
    }
  };

  const handleSyncMember = async (member: FamilyMemberItem) => {
    if (!member.steamId) return;
    setSyncingSteamId(member.steamId);
    setNotice(null);
    try {
      const res = await fetch("/api/family/members", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "sync", steamId: member.steamId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setNotice({
          type: "err",
          text: data.warning || data.error || "Could not sync member games.",
        });
        return;
      }
      setNotice({
        type: "ok",
        text: `Synced ${data.syncedCount} games for ${data.displayName || member.displayName}.`,
      });
      await loadFamily();
    } finally {
      setSyncingSteamId(null);
    }
  };

  const handleLoadFriends = async () => {
    setLoadingFriends(true);
    setFriendsError(null);
    try {
      const res = await fetch("/api/steam/friends", { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFriendsError(data.error || "Could not load Steam Friends.");
        return;
      }
      setFriends(data.friends || []);
      setFriendsLoaded(true);
      setSelectedFriends(new Set());
    } finally {
      setLoadingFriends(false);
    }
  };

  const toggleFriend = (steamId: string) => {
    setSelectedFriends((prev) => {
      const next = new Set(prev);
      if (next.has(steamId)) next.delete(steamId);
      else next.add(steamId);
      return next;
    });
  };

  const handleAddSelectedFriends = async () => {
    if (selectedFriends.size === 0) return;
    setBusyAction(true);
    setNotice(null);
    try {
      const res = await fetch("/api/family/members", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inputs: Array.from(selectedFriends) }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNotice({ type: "err", text: data.error || "Could not add selected friends." });
        return;
      }
      const addedCount = Array.isArray(data.added) ? data.added.length : 0;
      const totalGames = Array.isArray(data.added)
        ? data.added.reduce((s: number, a: { syncedCount?: number }) => s + (a.syncedCount || 0), 0)
        : 0;
      setNotice({
        type: "ok",
        text: `Added ${addedCount} friend(s) and synced ${totalGames} games.`,
      });
      setSelectedFriends(new Set());
      await refreshAuth();
      await loadFamily();
      if (friendsLoaded) handleLoadFriends();
    } finally {
      setBusyAction(false);
    }
  };

  const handleAddByPaste = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pasteInput.trim()) return;
    setBusyAction(true);
    setNotice(null);
    try {
      const res = await fetch("/api/family/members", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ input: pasteInput.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNotice({ type: "err", text: data.error || "Could not add member." });
        return;
      }
      const addedCount = Array.isArray(data.added) ? data.added.length : 0;
      const totalGames = Array.isArray(data.added)
        ? data.added.reduce((s: number, a: { syncedCount?: number }) => s + (a.syncedCount || 0), 0)
        : 0;
      const errSuffix =
        Array.isArray(data.errors) && data.errors.length > 0
          ? ` (${data.errors.length} failed)`
          : "";
      setNotice({
        type: "ok",
        text: `Added ${addedCount} member(s) and synced ${totalGames} games${errSuffix}.`,
      });
      setPasteInput("");
      await refreshAuth();
      await loadFamily();
    } finally {
      setBusyAction(false);
    }
  };

  const handleJwtSync = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!jwtToken.trim()) return;
    setBusyAction(true);
    setNotice(null);
    try {
      const res = await fetch("/api/steam/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "family", webapiToken: jwtToken.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNotice({ type: "err", text: data.error || "Steam Family JWT sync failed." });
        return;
      }
      setJwtToken("");
      setNotice({
        type: "ok",
        text: `Steam Family sync complete (${data.syncedCount ?? 0} apps).`,
      });
      await loadFamily();
    } finally {
      setBusyAction(false);
    }
  };

  const handleRemoveMember = async (member: FamilyMemberItem) => {
    if (
      !window.confirm(
        `Remove ${member.displayName} from the family? Games owned only by them will be removed.`
      )
    ) {
      return;
    }
    setBusyAction(true);
    setNotice(null);
    try {
      const qs = member.steamId
        ? `steamId=${encodeURIComponent(member.steamId)}`
        : `userId=${encodeURIComponent(member.userId || "")}`;
      const res = await fetch(`/api/family/members?${qs}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNotice({ type: "err", text: data.error || "Failed to remove member." });
        return;
      }
      if (member.steamId && selectedSteamId === member.steamId) {
        setSelectedSteamId(user?.steamId || "");
      }
      setNotice({
        type: "ok",
        text: `Removed ${member.displayName} (${data.removedGames ?? 0} exclusive games pruned).`,
      });
      await loadFamily();
      if (friendsLoaded) handleLoadFriends();
    } finally {
      setBusyAction(false);
    }
  };

  const roleBadge = (role: "head" | "member" | "guest" | "pending") => {
    if (role === "head") {
      return (
        <span className="inline-flex h-5 shrink-0 items-center justify-center gap-1 rounded-md border border-amber-500/25 bg-amber-500/15 px-2 font-mono text-[10px] font-semibold leading-none uppercase text-amber-600 dark:text-amber-400">
          <Crown className="h-3 w-3" />
          HOST
        </span>
      );
    }
    if (role === "pending") {
      return (
        <span className="inline-flex h-5 shrink-0 items-center justify-center gap-1 rounded-md bg-amber-500/12 px-2 font-mono text-[10px] font-semibold leading-none uppercase text-amber-700 dark:text-amber-400">
          PENDING
        </span>
      );
    }
    if (role === "guest") {
      return (
        <span className="inline-flex h-5 shrink-0 items-center justify-center gap-1 rounded-md border border-[#e2e5ea] bg-[#f3f4f6] px-2 font-mono text-[10px] font-semibold leading-none uppercase text-[#6b7280] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2]">
          GUEST &middot; READ-ONLY
        </span>
      );
    }
    return (
      <span className="inline-flex h-5 shrink-0 items-center justify-center gap-1 rounded-md border border-[#e2e5ea] bg-[#f3f4f6] px-2 font-mono text-[10px] font-semibold leading-none uppercase text-[#4b5563] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2]">
        MEMBER
      </span>
    );
  };

  return (
    <div className="min-h-[calc(100dvh-4rem)] bg-[#f8f9fb] pb-24 dark:bg-[#0a0b0e]">
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22, ease: "easeOut" }} className="mx-auto max-w-5xl space-y-6 px-4 pt-8 sm:px-6 lg:px-8">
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

        {/* Loading / Signed Out */}
        {authLoading ? (
          <section className="rounded-2xl border border-[#e2e5ea] bg-white p-6 dark:border-[#252a34] dark:bg-[#111318]">
            <div className="flex items-center gap-3 text-sm text-[#6b7280]">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Loading profile...</span>
            </div>
          </section>
        ) : !user ? (
          <section className="rounded-2xl border border-[#e2e5ea] bg-white p-8 text-center dark:border-[#252a34] dark:bg-[#111318]">
            <h1 className="font-display text-xl font-semibold tracking-tight text-[#0f1115] dark:text-[#f0f2f5]">
              Sign in to view your Profile &amp; Family
            </h1>
            <p className="mt-1.5 text-xs text-[#6b7280] dark:text-[#9aa3b2]">
              Use Steam OpenID 2.0 for one-click sign in, or enter your SteamID in Guest Quick View.
            </p>
            <Link
              href="/login"
              className="mt-5 inline-flex h-10 items-center gap-2 rounded-lg bg-[#3b82f6] px-5 text-sm font-medium leading-none text-white shadow-sm shadow-blue-500/20 transition hover:bg-[#2563eb]"
            >
              <LogIn className="h-4 w-4" />
              <span>Sign in with Steam</span>
            </Link>
          </section>
        ) : user.isPending ? (
          /* Pending Stranger View */
          <section className="overflow-hidden rounded-2xl border border-[#e2e5ea] bg-white p-8 dark:border-[#252a34] dark:bg-[#111318]">
            <div className="flex flex-wrap items-center gap-4">
              {user.steamAvatarUrl ? (
                <img
                  src={user.steamAvatarUrl}
                  alt={user.displayName}
                  className="h-14 w-14 rounded-xl border border-[#e2e5ea] object-cover dark:border-[#252a34]"
                />
              ) : (
                <div className="flex h-14 w-14 items-center justify-center rounded-xl border border-[#e2e5ea] bg-[#f3f4f6] text-[#6b7280] dark:border-[#252a34] dark:bg-[#171a21]">
                  <ShieldAlert className="h-6 w-6 text-amber-500" />
                </div>
              )}
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="truncate font-display text-xl font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
                    {user.displayName}
                  </h1>
                  {roleBadge("pending")}
                </div>
                <p className="text-xs text-[#6b7280] dark:text-[#9aa3b2]">
                  Waiting to Join Family &middot; Ask the Host to add this SteamID to the family.
                </p>
              </div>
            </div>

            {user.steamId ? (
              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e2e5ea] bg-[#f3f4f6] px-4 py-3 dark:border-[#252a34] dark:bg-[#171a21]">
                <div className="min-w-0">
                  <div className="font-mono text-[10px] font-medium uppercase tracking-wider text-[#6b7280]">
                    Your SteamID64
                  </div>
                  <div className="mt-0.5 truncate font-mono text-base font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
                    {user.steamId}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopySteamId(user.steamId!)}
                  className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg bg-[#0f1115] px-4 text-xs font-medium leading-none text-white transition hover:bg-zinc-800 dark:bg-[#f0f2f5] dark:text-[#0a0b0e] dark:hover:bg-white"
                >
                  {copiedId ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  <span>{copiedId ? "Copied SteamID64" : "Copy SteamID64"}</span>
                </button>
              </div>
            ) : null}
          </section>
        ) : (
          /* Signed-in Host / Member / Guest */
          <>
            <section className="overflow-hidden rounded-2xl border border-[#e2e5ea] bg-white p-6 dark:border-[#252a34] dark:bg-[#111318]">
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
                      <Users className="h-6 w-6" />
                    </div>
                  )}
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h1 className="truncate font-display text-xl font-semibold tracking-tight text-[#0f1115] dark:text-[#f0f2f5]">
                        {user.steamDisplayName || user.displayName}
                      </h1>
                      {roleBadge(
                        user.isGuest
                          ? "guest"
                          : user.familyRole === "head"
                            ? "head"
                            : "member"
                      )}
                    </div>
                    <p className="truncate font-mono text-[11px] text-[#6b7280] dark:text-[#9aa3b2]">
                      {user.steamId}
                      {user.familyName ? ` · ${user.familyName}` : ""}
                      {` · ${user.ownedGameCount} games`}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {user.steamVerified ? (
                        <span className="inline-flex h-5 items-center justify-center gap-1 rounded-md bg-emerald-500/12 px-1.5 font-mono text-[10px] font-medium leading-none text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="h-3 w-3" />
                          Verified
                        </span>
                      ) : (
                        <span className="inline-flex h-5 items-center justify-center gap-1 rounded-md bg-amber-500/12 px-1.5 font-mono text-[10px] font-medium leading-none text-amber-700 dark:text-amber-400">
                          <ShieldAlert className="h-3 w-3" />
                          Unverified
                        </span>
                      )}
                      {user.steamVisibilityState !== null && user.steamVisibilityState !== 3 ? (
                        <span className="inline-flex h-5 items-center justify-center gap-1 rounded-md bg-amber-500/12 px-1.5 font-mono text-[10px] font-medium leading-none text-amber-700 dark:text-amber-400">
                          <EyeOff className="h-3 w-3" />
                          Private
                        </span>
                      ) : null}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {user.isGuest ? (
                    <a
                      href="/api/auth/steam/login"
                      className="inline-flex h-10 shrink-0 items-center gap-2 rounded-lg bg-[#0f1115] px-4 text-xs font-medium leading-none text-white transition hover:bg-zinc-800 dark:bg-[#f0f2f5] dark:text-[#0a0b0e] dark:hover:bg-white"
                    >
                      <LogIn className="h-3.5 w-3.5" />
                      <span>Sign in with Steam</span>
                    </a>
                  ) : (
                    <button
                      type="button"
                      disabled={syncingSteamId === user.steamId}
                      onClick={handleSyncSelf}
                      className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg bg-[#3b82f6] px-4 text-xs font-medium leading-none text-white shadow-sm shadow-blue-500/20 transition hover:bg-[#2563eb] disabled:opacity-50"
                    >
                      <RefreshCw
                        className={cn(
                          "h-3.5 w-3.5",
                          syncingSteamId === user.steamId && "animate-spin"
                        )}
                      />
                      <span>
                        {syncingSteamId === user.steamId ? "Syncing..." : "Sync My Games"}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            </section>

            {/* Host Only: Add Family Members (3 methods) */}
            {isHost ? (
              <section className="space-y-5 overflow-hidden rounded-2xl border border-[#e2e5ea] bg-white p-6 dark:border-[#252a34] dark:bg-[#111318]">
                <div>
                  <h2 className="flex items-center gap-2 font-display text-base font-semibold tracking-tight text-[#0f1115] dark:text-[#f0f2f5]">
                    <UserPlus className="h-4 w-4 text-[#6b7280]" />
                    <span>Add Family Members</span>
                  </h2>
                  <p className="mt-0.5 text-xs text-[#6b7280] dark:text-[#9aa3b2]">
                    Add friends from Steam so their games merge into your Family Library immediately. When they sign in with Steam later, they join automatically.
                  </p>
                </div>

                {/* Method 1: Steam Friends Picker */}
                <div className="space-y-3 rounded-xl border border-[#e2e5ea] bg-[#f8f9fb] p-4 dark:border-[#252a34] dark:bg-[#171a21]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
                      1. Pick from Steam Friends
                    </div>
                    <button
                      type="button"
                      disabled={loadingFriends}
                      onClick={handleLoadFriends}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#e2e5ea] bg-white px-3 text-xs font-medium text-[#0f1115] transition hover:bg-[#f3f4f6] disabled:opacity-50 dark:border-[#252a34] dark:bg-[#111318] dark:text-[#f0f2f5] dark:hover:bg-[#1e222b]"
                    >
                      <RefreshCw
                        className={cn("h-3.5 w-3.5", loadingFriends && "animate-spin")}
                      />
                      <span>{friendsLoaded ? "Refresh Friends" : "Load Steam Friends"}</span>
                    </button>
                  </div>

                  {friendsError ? (
                    <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-400">
                      {friendsError}
                    </div>
                  ) : null}

                  {friendsLoaded ? (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="relative min-w-0 flex-1 sm:max-w-xs">
                          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#6b7280]" />
                          <input
                            type="text"
                            value={friendSearch}
                            onChange={(e) => setFriendSearch(e.target.value)}
                            placeholder="Search friends..."
                            className="h-9 w-full rounded-lg border border-[#e2e5ea] bg-white pr-3 pl-8 text-xs text-[#0f1115] focus:border-[#3b82f6] focus:outline-none dark:border-[#252a34] dark:bg-[#0a0b0e] dark:text-[#f0f2f5]"
                          />
                        </div>
                        <button
                          type="button"
                          disabled={busyAction || selectedFriends.size === 0}
                          onClick={handleAddSelectedFriends}
                          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#3b82f6] px-3.5 text-xs font-medium text-white shadow-sm shadow-blue-500/20 transition hover:bg-[#2563eb] disabled:opacity-40"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Add Selected ({selectedFriends.size})</span>
                        </button>
                      </div>

                      <div className="grid max-h-64 gap-2 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
                        {filteredFriends.map((f) => {
                          const checked = selectedFriends.has(f.steamId);
                          return (
                            <label
                              key={f.steamId}
                              className={cn(
                                "flex cursor-pointer items-center gap-2.5 rounded-lg border px-2.5 py-2 text-xs transition",
                                f.alreadyInFamily
                                  ? "cursor-default border-[#e2e5ea] bg-[#f3f4f6]/60 opacity-60 dark:border-[#252a34] dark:bg-[#111318]"
                                  : checked
                                    ? "border-[#0f1115] bg-white dark:border-[#f0f2f5] dark:bg-[#1e222b]"
                                    : "border-[#e2e5ea] bg-white hover:border-[#cfd5de] dark:border-[#252a34] dark:bg-[#111318] dark:hover:border-[#323946]"
                              )}
                            >
                              <input
                                type="checkbox"
                                disabled={f.alreadyInFamily}
                                checked={f.alreadyInFamily || checked}
                                onChange={() => toggleFriend(f.steamId)}
                                className="h-3.5 w-3.5 rounded accent-zinc-900 dark:accent-zinc-100"
                              />
                              {f.avatarUrl ? (
                                <img
                                  src={f.avatarUrl}
                                  alt={f.displayName}
                                  className="h-7 w-7 shrink-0 rounded object-cover"
                                />
                              ) : null}
                              <span className="min-w-0 flex-1">
                                <span className="block truncate font-medium text-[#0f1115] dark:text-[#f0f2f5]">
                                  {f.displayName}
                                </span>
                                <span className="block truncate font-mono text-[10px] text-[#6b7280]">
                                  {f.alreadyInFamily ? "In family" : f.steamId}
                                </span>
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  ) : null}
                </div>

                {/* Method 2: Paste SteamID64 / Profile URL */}
                <form
                  onSubmit={handleAddByPaste}
                  className="space-y-2.5 rounded-xl border border-[#e2e5ea] bg-[#f8f9fb] p-4 dark:border-[#252a34] dark:bg-[#171a21]"
                >
                  <div className="text-xs font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
                    2. Paste SteamID64 or Profile URL
                  </div>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <textarea
                      rows={2}
                      value={pasteInput}
                      onChange={(e) => setPasteInput(e.target.value)}
                      placeholder="One or more SteamID64, steamcommunity.com/profiles/..., or vanity URLs (newline or comma separated)"
                      className="min-h-[40px] flex-1 rounded-lg border border-[#e2e5ea] bg-white px-3 py-2 text-xs text-[#0f1115] placeholder-[#6b7280] focus:border-[#3b82f6] focus:outline-none dark:border-[#252a34] dark:bg-[#0a0b0e] dark:text-[#f0f2f5]"
                    />
                    <button
                      type="submit"
                      disabled={busyAction || !pasteInput.trim()}
                      className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#3b82f6] px-4 text-xs font-medium leading-none text-white shadow-sm shadow-blue-500/20 transition hover:bg-[#2563eb] disabled:opacity-50 sm:self-start"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Add &amp; Sync</span>
                    </button>
                  </div>
                </form>

                {/* Method 3: Optional Steam Family Token (JWT) */}
                <details className="rounded-xl border border-[#e2e5ea] bg-[#f8f9fb] dark:border-[#252a34] dark:bg-[#171a21]">
                  <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-xs font-semibold text-[#4b5563] dark:text-[#9aa3b2]">
                    <span className="flex items-center gap-2">
                      <KeyRound className="h-3.5 w-3.5" />
                      <span>Optional: Sync via Steam Family Token (JWT)</span>
                    </span>
                    <ChevronDown className="h-4 w-4" />
                  </summary>
                  <form
                    onSubmit={handleJwtSync}
                    className="space-y-2.5 border-t border-[#e2e5ea] p-4 dark:border-[#252a34]"
                  >
                    <p className="text-[11px] text-[#6b7280]">
                      Memory-only — token is never logged or persisted to disk.
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <input
                        type="password"
                        value={jwtToken}
                        onChange={(e) => setJwtToken(e.target.value)}
                        placeholder="Paste Steam webapi_token (JWT)"
                        className="h-10 min-w-0 flex-1 rounded-lg border border-[#e2e5ea] bg-white px-3 font-mono text-xs text-[#0f1115] focus:border-[#3b82f6] focus:outline-none dark:border-[#252a34] dark:bg-[#0a0b0e] dark:text-[#f0f2f5]"
                      />
                      <button
                        type="submit"
                        disabled={busyAction || jwtToken.trim().length < 20}
                        className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg border border-[#e2e5ea] bg-white px-4 text-xs font-medium text-[#0f1115] transition hover:bg-[#f3f4f6] disabled:opacity-50 dark:border-[#252a34] dark:bg-[#111318] dark:text-[#f0f2f5]"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        <span>Sync Family</span>
                      </button>
                    </div>
                  </form>
                </details>
              </section>
            ) : null}

            {/* Family Members Roster */}
            <section className="overflow-hidden rounded-2xl border border-[#e2e5ea] bg-white p-6 dark:border-[#252a34] dark:bg-[#111318]">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="flex items-center gap-2 font-display text-base font-semibold tracking-tight text-[#0f1115] dark:text-[#f0f2f5]">
                  <Users className="h-4 w-4 text-[#6b7280]" />
                  <span>{family?.name || "Family Members"}</span>
                  <span className="inline-flex h-5 items-center justify-center rounded-md border border-[#e2e5ea] bg-[#f3f4f6] px-2 font-mono text-[11px] font-medium leading-none text-[#6b7280] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2]">
                    {family?.memberCount ?? 0}
                  </span>
                </h2>
              </div>

              {loadingFamily ? (
                <div className="mt-4 flex items-center gap-2 text-xs text-[#6b7280]">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Loading members...</span>
                </div>
              ) : !family || family.members.length === 0 ? (
                <div className="mt-4 rounded-xl border border-dashed border-[#cfd5de] px-4 py-8 text-center text-xs text-[#6b7280] dark:border-[#323946]">
                  No family members yet.
                </div>
              ) : (
                <div className="mt-4 divide-y divide-[#e2e5ea] overflow-hidden rounded-xl border border-[#e2e5ea] dark:divide-[#252a34] dark:border-[#252a34]">
                  {family.members.map((m) => {
                    const isSelected = Boolean(m.steamId && selectedSteamId === m.steamId);
                    const isSyncing = Boolean(m.steamId && syncingSteamId === m.steamId);
                    return (
                      <div
                        key={m.id}
                        onClick={() => {
                          if (m.steamId) {
                            setSelectedSteamId(m.steamId);
                            setSelectedLabel(m.steamDisplayName || m.displayName);
                          }
                        }}
                        className={cn(
                          "flex flex-wrap items-center justify-between gap-3 bg-white px-4 py-3 transition dark:bg-[#111318]",
                          m.steamId ? "cursor-pointer hover:bg-[#f3f4f6] dark:hover:bg-[#171a21]" : "",
                          isSelected ? "bg-[#f3f4f6] dark:bg-[#171a21]" : ""
                        )}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          {m.steamAvatarUrl ? (
                            <img
                              src={m.steamAvatarUrl}
                              alt={m.displayName}
                              className="h-10 w-10 shrink-0 rounded-lg border border-[#e2e5ea] object-cover dark:border-[#252a34]"
                            />
                          ) : (
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#e2e5ea] bg-[#f3f4f6] text-[#6b7280] dark:border-[#252a34] dark:bg-[#171a21]">
                              <Users className="h-4 w-4" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="truncate font-display text-sm font-medium text-[#0f1115] dark:text-[#f0f2f5]">
                                {m.steamDisplayName || m.displayName}
                              </span>
                              {roleBadge(m.role)}
                              {!m.hasLoggedIn ? (
                                <span className="inline-flex h-[18px] items-center justify-center rounded-md border border-[#e2e5ea] bg-[#f3f4f6] px-1.5 font-mono text-[9px] font-medium leading-none text-[#6b7280] dark:border-[#252a34] dark:bg-[#171a21]">
                                  ADDED BY HOST
                                </span>
                              ) : null}
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-2 font-mono text-[10px] text-[#6b7280] dark:text-[#9aa3b2]">
                              <span>{m.steamId}</span>
                              <span>&middot;</span>
                              <span>{m.ownedGameCount} games</span>
                              {m.isVerified ? (
                                <span className="text-emerald-600 dark:text-emerald-400">
                                  &middot; Verified
                                </span>
                              ) : null}
                            </div>
                          </div>
                        </div>

                        {isHost ? (
                          <div
                            className="flex shrink-0 items-center gap-1.5"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {m.steamId ? (
                              <button
                                type="button"
                                disabled={isSyncing}
                                onClick={() => handleSyncMember(m)}
                                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#e2e5ea] bg-white px-2.5 text-xs font-medium text-[#4b5563] transition hover:border-[#cfd5de] hover:text-[#0f1115] disabled:opacity-50 dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2] dark:hover:text-[#f0f2f5]"
                              >
                                <RefreshCw
                                  className={cn("h-3.5 w-3.5", isSyncing && "animate-spin")}
                                />
                                <span className="hidden sm:inline">
                                  {isSyncing ? "Syncing..." : "Sync Games"}
                                </span>
                              </button>
                            ) : null}
                            {m.role !== "head" ? (
                              <button
                                type="button"
                                disabled={busyAction}
                                onClick={() => handleRemoveMember(m)}
                                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#e2e5ea] bg-white px-2.5 text-xs font-medium text-rose-600 transition hover:border-rose-400/60 hover:bg-rose-500/5 disabled:opacity-50 dark:border-[#252a34] dark:bg-[#171a21] dark:text-rose-400"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span className="hidden sm:inline">Remove</span>
                              </button>
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Selected Member Games (Compact Rows) */}
            {selectedSteamId ? (
              <section className="overflow-hidden rounded-2xl border border-[#e2e5ea] bg-white p-6 dark:border-[#252a34] dark:bg-[#111318]">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="flex flex-wrap items-center gap-2 font-display text-base font-semibold tracking-tight text-[#0f1115] dark:text-[#f0f2f5]">
                    <Gamepad2 className="h-4 w-4 shrink-0 text-[#6b7280]" />
                    <span className="truncate">
                      Games Owned by {selectedLabel || "Member"}
                    </span>
                    <span className="inline-flex h-5 shrink-0 items-center justify-center rounded-md border border-[#e2e5ea] bg-[#f3f4f6] px-2 font-mono text-[11px] font-medium leading-none text-[#6b7280] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2]">
                      {gamesTotal}
                    </span>
                  </h2>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#6b7280]" />
                      <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Filter games..."
                        className="h-10 w-48 rounded-lg border border-[#e2e5ea] bg-[#f8f9fb] pr-3 pl-8 text-xs text-[#0f1115] placeholder-[#6b7280] focus:border-[#3b82f6] focus:outline-none dark:border-[#252a34] dark:bg-[#0a0b0e] dark:text-[#f0f2f5]"
                      />
                    </div>
                    <Link
                      href={`/?owner=${encodeURIComponent(selectedSteamId)}`}
                      className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg border border-[#e2e5ea] bg-white px-3.5 text-xs font-medium text-[#0f1115] transition hover:bg-[#f3f4f6] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#f0f2f5]"
                    >
                      <span>View in Library</span>
                      <ArrowUpRight className="h-3.5 w-3.5 text-[#6b7280]" />
                    </Link>
                  </div>
                </div>

                {loadingGames ? (
                  <div className="mt-5 space-y-2">
                    {[0, 1, 2, 3].map((i) => (
                      <div
                        key={i}
                        className="shimmer h-14 rounded-lg bg-[#f3f4f6] dark:bg-[#171a21]"
                      />
                    ))}
                  </div>
                ) : games.length === 0 ? (
                  <div className="mt-6 rounded-xl border border-dashed border-[#cfd5de] px-4 py-10 text-center text-xs text-[#6b7280] dark:border-[#323946]">
                    No synced games yet. Ensure Steam Game Details are Public and sync games.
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
          </>
        )}
      </motion.div>
    </div>
  );
}

export default function ProfilePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[calc(100dvh-4rem)] bg-[#f8f9fb] px-4 py-10 dark:bg-[#0a0b0e]">
          <div className="mx-auto max-w-5xl">
            <div className="shimmer h-32 rounded-2xl border border-[#e2e5ea] bg-white dark:border-[#252a34] dark:bg-[#111318]" />
          </div>
        </div>
      }
    >
      <ProfileContent />
    </Suspense>
  );
}
