"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowUpRight,
  Check,
  CheckCircle2,
  Copy,
  Crown,
  Edit3,
  ExternalLink,
  EyeOff,
  Gamepad2,
  KeyRound,
  Link2,
  Loader2,
  LogIn,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  Settings,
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
import { useI18n } from "@/lib/i18n";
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
  steamFamilyGroupId: string | null;
  inviteCode: string | null;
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
  const { lang } = useI18n();
  const isTh = lang === "th";
  const { user, loading: authLoading, refreshAuth } = useAuth();

  const steamParam = searchParams.get("steam");
  const steamReason = searchParams.get("reason");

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

  // Action feedback
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(
    steamParam === "linked"
      ? {
          type: "ok",
          text: isTh
            ? "เชื่อมต่อและยืนยันบัญชี Steam สำเร็จแล้ว!"
            : "Steam account linked and verified via OpenID!",
        }
      : steamParam === "cancelled"
        ? {
            type: "err",
            text: isTh ? "ยกเลิกการเชื่อมต่อ Steam" : "Steam linking was cancelled.",
          }
        : steamParam === "error"
          ? {
              type: "err",
              text:
                steamReason === "already_linked"
                  ? isTh
                    ? "บัญชี Steam นี้ถูกยืนยันและผูกกับผู้ใช้อื่นแล้ว"
                    : "This Steam account is already verified and linked to another user."
                  : isTh
                    ? "ไม่สามารถเชื่อมต่อบัญชี Steam ได้"
                    : "Could not link Steam account.",
            }
          : null
  );
  const [busyAction, setBusyAction] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Create / Join family forms
  const [newFamilyName, setNewFamilyName] = useState("");
  const [joinCode, setJoinCode] = useState("");

  // Head controls
  const [showAddMember, setShowAddMember] = useState(false);
  const [mUsername, setMUsername] = useState("");
  const [mDisplayName, setMDisplayName] = useState("");
  const [mPassword, setMPassword] = useState("");
  const [mSteamId, setMSteamId] = useState("");

  const [editingMember, setEditingMember] = useState<FamilyMemberItem | null>(null);
  const [editSteamId, setEditSteamId] = useState("");
  const [editDisplayName, setEditDisplayName] = useState("");
  const [editNewPassword, setEditNewPassword] = useState("");

  const [renamingFamily, setRenamingFamily] = useState(false);
  const [renameValue, setRenameValue] = useState("");

  const isHead = myRole === "head" || isPinAdmin;

  const loadFamily = useCallback(async () => {
    if (!user && !authLoading) {
      // Still check if Admin PIN session is active
    }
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
      if (data.family?.name) setRenameValue(data.family.name);

      // Default selected Steam account for games preview
      const members: FamilyMemberItem[] = data.family?.members || [];
      const firstWithSteam =
        (user?.steamId && members.find((m) => m.steamId === user.steamId)) ||
        members.find((m) => m.steamId);
      if (firstWithSteam?.steamId) {
        setSelectedSteamId((cur) => cur || firstWithSteam.steamId!);
        setSelectedLabel((cur) => cur || firstWithSteam.steamDisplayName || firstWithSteam.displayName);
      } else if (user?.steamId) {
        setSelectedSteamId((cur) => cur || user.steamId!);
        setSelectedLabel((cur) => cur || user.steamDisplayName || user.displayName);
      }
    } finally {
      setLoadingFamily(false);
    }
  }, [user, authLoading]);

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

  const copyText = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((c) => (c === key ? null : c)), 1800);
    } catch {
      // ignore clipboard errors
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
        setNotice({ type: "err", text: data.error || (isTh ? "สร้างครอบครัวไม่สำเร็จ" : "Failed to create family.") });
        return;
      }
      setNewFamilyName("");
      setNotice({ type: "ok", text: isTh ? "สร้างครอบครัวเรียบร้อยแล้ว! คุณคือหัวหน้าบ้าน" : "Family created! You are now the Head." });
      await refreshAuth();
      await loadFamily();
    } finally {
      setBusyAction(false);
    }
  };

  const handleJoinFamily = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCode.trim()) return;
    setBusyAction(true);
    setNotice(null);
    try {
      const res = await fetch("/api/family/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inviteCode: joinCode.trim().toUpperCase() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNotice({ type: "err", text: data.error || (isTh ? "เข้าร่วมครอบครัวไม่สำเร็จ" : "Failed to join family.") });
        return;
      }
      setJoinCode("");
      setNotice({ type: "ok", text: isTh ? "เข้าร่วมครอบครัวสำเร็จแล้ว!" : "Joined family successfully!" });
      await refreshAuth();
      await loadFamily();
    } finally {
      setBusyAction(false);
    }
  };

  const handleLeaveFamily = async () => {
    const confirmMsg =
      myRole === "head"
        ? isTh
          ? "ต้องการยุบครอบครัวนี้ใช่ไหม? (ต้องไม่มีสมาชิกอื่นเหลืออยู่)"
          : "Dissolve this family? (Only allowed when no other members remain)"
        : isTh
          ? "ต้องการออกจากครอบครัวนี้ใช่ไหม?"
          : "Leave this family?";
    if (!window.confirm(confirmMsg)) return;
    setBusyAction(true);
    setNotice(null);
    try {
      const res = await fetch("/api/family", { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNotice({ type: "err", text: data.error || (isTh ? "ดำเนินการไม่สำเร็จ" : "Action failed.") });
        return;
      }
      setNotice({ type: "ok", text: isTh ? "ออกจากครอบครัวแล้ว" : "Left family." });
      await refreshAuth();
      await loadFamily();
    } finally {
      setBusyAction(false);
    }
  };

  const handleRegenerateInvite = async () => {
    setBusyAction(true);
    setNotice(null);
    try {
      const res = await fetch("/api/family", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ regenerateInvite: true }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNotice({ type: "err", text: data.error || "Failed to regenerate invite code." });
        return;
      }
      setFamily(data.family);
      setNotice({
        type: "ok",
        text: isTh ? "สร้างรหัสเชิญใหม่แล้ว" : "Invite code regenerated.",
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleRenameFamily = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renameValue.trim()) return;
    setBusyAction(true);
    setNotice(null);
    try {
      const res = await fetch("/api/family", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: renameValue.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNotice({ type: "err", text: data.error || "Failed to rename family." });
        return;
      }
      setFamily(data.family);
      setRenamingFamily(false);
      await refreshAuth();
    } finally {
      setBusyAction(false);
    }
  };

  const handleUnlinkSteam = async () => {
    if (
      !window.confirm(
        isTh ? "ต้องการยกเลิกการเชื่อมบัญชี Steam นี้ใช่ไหม?" : "Unlink your Steam account?"
      )
    ) {
      return;
    }
    setBusyAction(true);
    setNotice(null);
    try {
      const res = await fetch("/api/auth/steam/unlink", { method: "POST" });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setNotice({ type: "err", text: d.error || "Failed to unlink Steam." });
        return;
      }
      setNotice({
        type: "ok",
        text: isTh ? "ยกเลิกการเชื่อมบัญชี Steam แล้ว" : "Steam account unlinked.",
      });
      await refreshAuth();
      await loadFamily();
    } finally {
      setBusyAction(false);
    }
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction(true);
    setNotice(null);
    try {
      const res = await fetch("/api/family/members", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: mUsername,
          displayName: mDisplayName,
          password: mPassword,
          steamId: mSteamId.trim() || null,
          familyId: family?.id,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNotice({ type: "err", text: data.error || "Failed to add member." });
        return;
      }
      setMUsername("");
      setMDisplayName("");
      setMPassword("");
      setMSteamId("");
      setShowAddMember(false);
      setNotice({
        type: "ok",
        text: isTh
          ? "เพิ่มสมาชิกเรียบร้อยแล้ว (หากระบุ SteamID64 จะขึ้นสถานะ Unverified จนกว่าสมาชิกจะยืนยันผ่าน OpenID)"
          : "Member added! Manual SteamID64 stays Unverified until they verify via Steam OpenID.",
      });
      await loadFamily();
    } finally {
      setBusyAction(false);
    }
  };

  const handleSaveMemberEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMember) return;
    setBusyAction(true);
    setNotice(null);
    try {
      const payload: Record<string, unknown> = {
        userId: editingMember.userId,
        displayName: editDisplayName.trim() || undefined,
        steamId: editSteamId.trim() ? editSteamId.trim() : null,
      };
      if (editNewPassword.trim()) payload.newPassword = editNewPassword.trim();

      const res = await fetch("/api/family/members", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNotice({ type: "err", text: data.error || "Failed to update member." });
        return;
      }
      setEditingMember(null);
      setEditNewPassword("");
      setNotice({
        type: "ok",
        text: isTh ? "อัปเดตข้อมูลสมาชิกแล้ว" : "Member updated.",
      });
      await refreshAuth();
      await loadFamily();
    } finally {
      setBusyAction(false);
    }
  };

  const handleTransferHead = async (member: FamilyMemberItem) => {
    if (
      !window.confirm(
        isTh
          ? `ต้องการโอนสิทธิ์หัวหน้าบ้าน (HEAD) ให้ "${member.displayName}" ใช่ไหม?`
          : `Transfer Family Head role to "${member.displayName}"?`
      )
    ) {
      return;
    }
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
      setNotice({
        type: "ok",
        text: isTh
          ? `โอนสิทธิ์หัวหน้าบ้านให้ ${member.displayName} แล้ว`
          : `Transferred Family Head role to ${member.displayName}.`,
      });
      await refreshAuth();
      await loadFamily();
    } finally {
      setBusyAction(false);
    }
  };

  const handleRemoveMember = async (member: FamilyMemberItem) => {
    if (
      !window.confirm(
        isTh
          ? `ต้องการนำ "${member.displayName}" ออกจากครอบครัวใช่ไหม?`
          : `Remove "${member.displayName}" from this family?`
      )
    ) {
      return;
    }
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
      setNotice({
        type: "ok",
        text: isTh ? `นำ ${member.displayName} ออกจากครอบครัวแล้ว` : `Removed ${member.displayName}.`,
      });
      await loadFamily();
    } finally {
      setBusyAction(false);
    }
  };

  const inviteUrl =
    family?.inviteCode && typeof window !== "undefined"
      ? `${window.location.origin}/login?invite=${family.inviteCode}`
      : family?.inviteCode
        ? `/login?invite=${family.inviteCode}`
        : "";

  const roleBadge = (role: "head" | "member" | null) => {
    if (role === "head") {
      return (
        <span className="inline-flex items-center gap-1 rounded-lg bg-amber-500/15 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-amber-700 dark:text-amber-300">
          <Crown className="h-3 w-3" />
          HEAD
        </span>
      );
    }
    if (role === "member") {
      return (
        <span className="inline-flex items-center gap-1 rounded-lg bg-indigo-500/15 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-indigo-700 dark:text-indigo-300">
          MEMBER
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-lg bg-slate-200 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-slate-600 dark:bg-slate-800 dark:text-slate-400">
        {isTh ? "ไม่มีครอบครัว" : "NO FAMILY"}
      </span>
    );
  };

  const steamStatusBadges = (
    steamId: string | null,
    isVerified: boolean,
    visibilityState: number | null
  ) => {
    if (!steamId) {
      return (
        <span className="inline-flex items-center gap-1 rounded-md bg-slate-200/70 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
          {isTh ? "ยังไม่เชื่อม Steam" : "Not linked"}
        </span>
      );
    }
    return (
      <span className="inline-flex flex-wrap items-center gap-1">
        {isVerified ? (
          <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="h-3 w-3" />
            {isTh ? "ยืนยันแล้ว" : "Verified"}
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-700 dark:text-amber-300">
            <ShieldAlert className="h-3 w-3" />
            {isTh ? "ยังไม่ยืนยัน" : "Unverified"}
          </span>
        )}
        {visibilityState !== null && visibilityState !== 3 ? (
          <span className="inline-flex items-center gap-1 rounded-md bg-rose-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-rose-700 dark:text-rose-300">
            <EyeOff className="h-3 w-3" />
            {isTh ? "โปรไฟล์ส่วนตัว" : "Private"}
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
              "flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs font-medium",
              notice.type === "ok"
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                : "border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300"
            )}
          >
            <span>{notice.text}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="opacity-70 hover:opacity-100"
              aria-label="Dismiss"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ) : null}

        {/* My Account Section */}
        <section className="bento-card rounded-3xl p-6">
          {authLoading ? (
            <div className="flex items-center gap-3 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>{isTh ? "กำลังโหลดโปรไฟล์..." : "Loading profile..."}</span>
            </div>
          ) : user ? (
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                {user.steamAvatarUrl ? (
                  <img
                    src={user.steamAvatarUrl}
                    alt={user.displayName}
                    className="h-16 w-16 rounded-2xl border border-slate-200 object-cover dark:border-slate-700"
                  />
                ) : (
                  <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-500">
                    {user.familyRole === "head" ? (
                      <Crown className="h-8 w-8 text-amber-500" />
                    ) : (
                      <Users className="h-8 w-8" />
                    )}
                  </div>
                )}
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                      {user.displayName}
                    </h1>
                    {roleBadge(user.familyRole)}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    @{user.username}
                    {user.familyName ? ` · ${user.familyName}` : ""}
                    {user.steamId ? ` · SteamID64: ${user.steamId}` : ""}
                  </p>
                  <div>
                    {steamStatusBadges(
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
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-bold text-white transition hover:bg-emerald-500"
                >
                  <Link2 className="h-3.5 w-3.5" />
                  <span>
                    {user.steamId
                      ? user.steamVerified
                        ? isTh
                          ? "เชื่อม Steam ใหม่"
                          : "Re-link Steam"
                        : isTh
                          ? "ยืนยัน Steam ด้วย OpenID"
                          : "Verify with Steam"
                      : isTh
                        ? "เชื่อมต่อด้วย Steam"
                        : "Link with Steam"}
                  </span>
                  <ExternalLink className="h-3 w-3 opacity-80" />
                </a>

                {user.steamId ? (
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={handleUnlinkSteam}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-rose-300 bg-white px-3 text-xs font-semibold text-rose-600 transition hover:bg-rose-50 disabled:opacity-50 dark:border-rose-900/60 dark:bg-slate-900 dark:text-rose-400"
                  >
                    <Unlink className="h-3.5 w-3.5" />
                    <span>{isTh ? "ยกเลิกการเชื่อม" : "Unlink"}</span>
                  </button>
                ) : null}

                <Link
                  href="/settings"
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <Settings className="h-3.5 w-3.5" />
                  <span>{isTh ? "ตั้งค่า / ซิงก์" : "Sync / Settings"}</span>
                </Link>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                  {isTh ? "โปรไฟล์ & ครอบครัว Steam" : "Profile & Steam Family"}
                </h1>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {isTh
                    ? "เข้าสู่ระบบหรือสร้างบัญชีเพื่อเชื่อมต่อ Steam OpenID สร้างหรือเข้าร่วมครอบครัว และจัดการเซิร์ฟเวอร์"
                    : "Sign in or register to link Steam via OpenID, create or join a Family, and manage game servers."}
                </p>
              </div>
              <Link
                href="/login"
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-indigo-600 px-4 text-xs font-bold text-white transition hover:bg-indigo-500"
              >
                <LogIn className="h-4 w-4" />
                <span>{isTh ? "เข้าสู่ระบบ / สมัครสมาชิก" : "Sign In / Register"}</span>
              </Link>
            </div>
          )}
        </section>

        {/* My Family Section */}
        {user || isPinAdmin ? (
          <section className="bento-card rounded-3xl p-6">
            {loadingFamily ? (
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>{isTh ? "กำลังโหลดข้อมูลครอบครัว..." : "Loading family..."}</span>
              </div>
            ) : !family ? (
              <div className="space-y-4">
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                    {isTh ? "คุณยังไม่ได้เข้าร่วมครอบครัว" : "You Are Not in a Family Yet"}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {isTh
                      ? "1 บัญชีอยู่ได้ 1 ครอบครัว — เลือกสร้างครอบครัวใหม่ (เป็น HEAD) หรือกรอกรหัสเชิญ 8 ตัวอักษรจากหัวหน้าบ้าน"
                      : "1 account belongs to 1 Family — create your own (as HEAD) or join with an 8-character invite code."}
                  </p>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <form
                    onSubmit={handleCreateFamily}
                    className="rounded-2xl border border-slate-200/80 bg-white/80 p-4 dark:border-slate-800 dark:bg-slate-900/60"
                  >
                    <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                      <Crown className="h-4 w-4 text-amber-500" />
                      <span>{isTh ? "สร้างครอบครัวใหม่" : "Create a Family"}</span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      {isTh
                        ? "คุณจะได้เป็นหัวหน้าบ้าน (HEAD) พร้อมรหัสเชิญสำหรับส่งให้เพื่อน"
                        : "Become the Family Head with an invite code to share with friends."}
                    </p>
                    <div className="mt-3 flex gap-2">
                      <input
                        type="text"
                        required
                        value={newFamilyName}
                        onChange={(e) => setNewFamilyName(e.target.value)}
                        placeholder={isTh ? "ชื่อครอบครัว..." : "Family name..."}
                        maxLength={60}
                        className="h-9 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                      <button
                        type="submit"
                        disabled={busyAction}
                        className="inline-flex h-9 items-center gap-1 rounded-xl bg-amber-500 px-3 text-xs font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>{isTh ? "สร้าง" : "Create"}</span>
                      </button>
                    </div>
                  </form>

                  <form
                    onSubmit={handleJoinFamily}
                    className="rounded-2xl border border-slate-200/80 bg-white/80 p-4 dark:border-slate-800 dark:bg-slate-900/60"
                  >
                    <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                      <KeyRound className="h-4 w-4 text-indigo-500" />
                      <span>{isTh ? "เข้าร่วมด้วยรหัสเชิญ" : "Join via Invite Code"}</span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      {isTh
                        ? "กรอกรหัสเชิญ 8 ตัวอักษรจากหัวหน้าครอบครัว"
                        : "Enter the 8-character invite code from your Family Head."}
                    </p>
                    <div className="mt-3 flex gap-2">
                      <input
                        type="text"
                        required
                        value={joinCode}
                        onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                        placeholder="ABCD2345"
                        maxLength={16}
                        className="h-9 flex-1 rounded-xl border border-slate-200 bg-white px-3 font-mono text-xs uppercase tracking-wider text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                      <button
                        type="submit"
                        disabled={busyAction}
                        className="inline-flex h-9 items-center gap-1 rounded-xl bg-indigo-600 px-3 text-xs font-bold text-white hover:bg-indigo-500 disabled:opacity-50"
                      >
                        <Users className="h-3.5 w-3.5" />
                        <span>{isTh ? "เข้าร่วม" : "Join"}</span>
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            ) : (
              <div className="space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    {renamingFamily ? (
                      <form onSubmit={handleRenameFamily} className="flex items-center gap-2">
                        <input
                          type="text"
                          value={renameValue}
                          onChange={(e) => setRenameValue(e.target.value)}
                          maxLength={60}
                          className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-sm font-bold text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                        />
                        <button
                          type="submit"
                          disabled={busyAction}
                          className="h-9 rounded-xl bg-indigo-600 px-3 text-xs font-bold text-white hover:bg-indigo-500"
                        >
                          {isTh ? "บันทึก" : "Save"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setRenamingFamily(false)}
                          className="h-9 rounded-xl border border-slate-200 px-2.5 text-xs text-slate-500 dark:border-slate-700"
                        >
                          {isTh ? "ยกเลิก" : "Cancel"}
                        </button>
                      </form>
                    ) : (
                      <h2 className="flex flex-wrap items-center gap-2 font-display text-xl font-bold text-slate-900 dark:text-white">
                        <Users className="h-5 w-5 text-indigo-500" />
                        <span>{family.name}</span>
                        <span className="rounded-lg bg-indigo-500/10 px-2 py-0.5 font-mono text-xs font-semibold text-indigo-600 dark:text-indigo-300">
                          {family.memberCount} {isTh ? "สมาชิก" : "members"}
                        </span>
                        {isHead ? (
                          <button
                            type="button"
                            onClick={() => setRenamingFamily(true)}
                            title={isTh ? "เปลี่ยนชื่อครอบครัว" : "Rename family"}
                            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-indigo-500 dark:hover:bg-slate-800"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                        ) : null}
                      </h2>
                    )}
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {isTh
                        ? "กดที่สมาชิกเพื่อดูรายการเกมที่ครอบครองด้านล่าง"
                        : "Select a member below to browse their owned games."}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {isHead ? (
                      <button
                        type="button"
                        onClick={() => setShowAddMember((v) => !v)}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-indigo-600 px-3 text-xs font-bold text-white transition hover:bg-indigo-500"
                      >
                        <UserPlus className="h-3.5 w-3.5" />
                        <span>{isTh ? "เพิ่มสมาชิก" : "Add Member"}</span>
                      </button>
                    ) : null}
                    {user ? (
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={handleLeaveFamily}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 transition hover:border-rose-400 hover:text-rose-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        <span>
                          {myRole === "head"
                            ? isTh
                              ? "ยุบครอบครัว"
                              : "Dissolve"
                            : isTh
                              ? "ออกจากครอบครัว"
                              : "Leave"}
                        </span>
                      </button>
                    ) : null}
                  </div>
                </div>

                {/* Invite Code Bar (HEAD / Admin PIN only) */}
                {isHead && family.inviteCode ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-200">
                        <KeyRound className="h-4 w-4" />
                        <span>{isTh ? "รหัสเชิญเข้าครอบครัว:" : "Invite Code:"}</span>
                      </span>
                      <code className="rounded-lg bg-white px-2.5 py-1 font-mono text-sm font-bold tracking-widest text-slate-900 shadow-xs dark:bg-slate-900 dark:text-amber-300">
                        {family.inviteCode}
                      </code>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => copyText("code", family.inviteCode!)}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-amber-500/40 bg-white px-2.5 text-xs font-semibold text-slate-800 hover:bg-amber-50 dark:bg-slate-900 dark:text-slate-100"
                      >
                        {copiedKey === "code" ? (
                          <Check className="h-3.5 w-3.5 text-emerald-500" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {copiedKey === "code"
                            ? isTh
                              ? "คัดลอกแล้ว"
                              : "Copied"
                            : isTh
                              ? "คัดลอกรหัส"
                              : "Copy Code"}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => copyText("link", inviteUrl)}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-amber-500/40 bg-white px-2.5 text-xs font-semibold text-slate-800 hover:bg-amber-50 dark:bg-slate-900 dark:text-slate-100"
                      >
                        {copiedKey === "link" ? (
                          <Check className="h-3.5 w-3.5 text-emerald-500" />
                        ) : (
                          <Link2 className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {copiedKey === "link"
                            ? isTh
                              ? "คัดลอกลิงก์แล้ว"
                              : "Link Copied"
                            : isTh
                              ? "คัดลอกลิงก์เชิญ"
                              : "Copy Invite Link"}
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={handleRegenerateInvite}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-amber-500/40 bg-white px-2.5 text-xs font-semibold text-amber-800 hover:bg-amber-50 disabled:opacity-50 dark:bg-slate-900 dark:text-amber-300"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        <span>{isTh ? "สุ่มใหม่" : "Regenerate"}</span>
                      </button>
                    </div>
                  </div>
                ) : null}

                {/* Head Add Member Form */}
                {isHead && showAddMember ? (
                  <form
                    onSubmit={handleAddMember}
                    className="rounded-2xl border border-indigo-500/30 bg-indigo-500/5 p-4"
                  >
                    <div className="mb-3 flex items-center justify-between">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        {isTh
                          ? "เพิ่มบัญชีสมาชิกใหม่ (สามารถแนบ SteamID64 แบบยังไม่ยืนยันได้)"
                          : "Add New Member Account (Optional Manual SteamID64)"}
                      </h3>
                      <button
                        type="button"
                        onClick={() => setShowAddMember(false)}
                        className="text-slate-400 hover:text-slate-600"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      <input
                        type="text"
                        required
                        value={mUsername}
                        onChange={(e) => setMUsername(e.target.value)}
                        placeholder={isTh ? "username" : "Username"}
                        className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                      <input
                        type="text"
                        required
                        value={mDisplayName}
                        onChange={(e) => setMDisplayName(e.target.value)}
                        placeholder={isTh ? "ชื่อที่แสดง" : "Display Name"}
                        className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                      <input
                        type="password"
                        required
                        minLength={8}
                        value={mPassword}
                        onChange={(e) => setMPassword(e.target.value)}
                        placeholder={isTh ? "รหัสผ่าน (8+ ตัว)" : "Password (8+ chars)"}
                        className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                      <input
                        type="text"
                        value={mSteamId}
                        onChange={(e) => setMSteamId(e.target.value)}
                        placeholder={isTh ? "SteamID64 (17 หลัก, เลือกได้)" : "SteamID64 (17 digits, optional)"}
                        className="h-9 rounded-xl border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                    </div>
                    <div className="mt-3 flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowAddMember(false)}
                        className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                      >
                        {isTh ? "ยกเลิก" : "Cancel"}
                      </button>
                      <button
                        type="submit"
                        disabled={busyAction}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-indigo-600 px-4 text-xs font-bold text-white hover:bg-indigo-500 disabled:opacity-50"
                      >
                        {busyAction ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                        <span>{isTh ? "สร้างสมาชิก" : "Create Member"}</span>
                      </button>
                    </div>
                  </form>
                ) : null}

                {/* Members Roster */}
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
                          m.steamId ? "cursor-pointer hover:bg-indigo-50/40 dark:hover:bg-slate-800/60" : "",
                          isSelected ? "bg-indigo-50/70 dark:bg-indigo-950/30" : ""
                        )}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          {m.steamAvatarUrl ? (
                            <img
                              src={m.steamAvatarUrl}
                              alt={m.displayName}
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
                                {m.displayName}
                              </span>
                              {roleBadge(m.role)}
                              <span className="text-[11px] text-slate-400">@{m.username}</span>
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-2">
                              {steamStatusBadges(m.steamId, m.isVerified, m.visibilityState)}
                              {m.steamId ? (
                                <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                                  {m.ownedGameCount} {isTh ? "เกม" : "games"}
                                </span>
                              ) : null}
                            </div>
                          </div>
                        </div>

                        {isHead ? (
                          <div
                            className="flex items-center gap-1.5"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setEditingMember(m);
                                setEditDisplayName(m.displayName);
                                setEditSteamId(m.steamId || "");
                                setEditNewPassword("");
                              }}
                              title={isTh ? "แก้ไข / ผูก SteamID64" : "Edit / Attach SteamID64"}
                              className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-semibold text-slate-700 hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                            >
                              <Edit3 className="h-3 w-3" />
                              <span className="hidden sm:inline">{isTh ? "จัดการ" : "Edit"}</span>
                            </button>
                            {m.role !== "head" ? (
                              <>
                                <button
                                  type="button"
                                  disabled={busyAction}
                                  onClick={() => handleTransferHead(m)}
                                  title={isTh ? "โอนสิทธิ์หัวหน้าบ้าน" : "Transfer Head"}
                                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-amber-300 bg-white px-2 text-[11px] font-semibold text-amber-700 hover:bg-amber-50 dark:border-amber-800/70 dark:bg-slate-900 dark:text-amber-300"
                                >
                                  <Crown className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  disabled={busyAction}
                                  onClick={() => handleRemoveMember(m)}
                                  title={isTh ? "นำออกจากครอบครัว" : "Remove member"}
                                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-rose-300 bg-white px-2 text-[11px] font-semibold text-rose-600 hover:bg-rose-50 dark:border-rose-900/60 dark:bg-slate-900 dark:text-rose-400"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </>
                            ) : null}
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

        {/* Edit Member Modal (Head only) */}
        {editingMember ? (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
            <form
              onSubmit={handleSaveMemberEdit}
              className="w-full max-w-md space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-slate-900"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  {isTh ? `แก้ไขสมาชิก: ${editingMember.displayName}` : `Edit Member: ${editingMember.displayName}`}
                </h3>
                <button
                  type="button"
                  onClick={() => setEditingMember(null)}
                  className="text-slate-400 hover:text-slate-600"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {isTh ? "ชื่อที่แสดง" : "Display Name"}
                  </label>
                  <input
                    type="text"
                    required
                    value={editDisplayName}
                    onChange={(e) => setEditDisplayName(e.target.value)}
                    className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {isTh ? "SteamID64 (แนบด้วยตนเอง — จะเป็น Unverified)" : "SteamID64 (Manual attach — marked Unverified)"}
                  </label>
                  <input
                    type="text"
                    value={editSteamId}
                    onChange={(e) => setEditSteamId(e.target.value)}
                    placeholder="76561198000000000"
                    className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {isTh ? "ตั้งรหัสผ่านใหม่ (เว้นว่างหากไม่เปลี่ยน)" : "Reset Password (leave blank to keep)"}
                  </label>
                  <input
                    type="password"
                    minLength={8}
                    value={editNewPassword}
                    onChange={(e) => setEditNewPassword(e.target.value)}
                    placeholder="••••••••"
                    className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingMember(null)}
                  className="h-9 rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300"
                >
                  {isTh ? "ยกเลิก" : "Cancel"}
                </button>
                <button
                  type="submit"
                  disabled={busyAction}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-indigo-600 px-4 text-xs font-bold text-white hover:bg-indigo-500 disabled:opacity-50"
                >
                  {busyAction ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                  <span>{isTh ? "บันทึก" : "Save Changes"}</span>
                </button>
              </div>
            </form>
          </div>
        ) : null}

        {/* Member Games — Compact Row List with Thumbnail & Review % */}
        {selectedSteamId ? (
          <section className="bento-card rounded-3xl p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="flex flex-wrap items-center gap-2 font-display text-lg font-bold text-slate-900 dark:text-white">
                  <Gamepad2 className="h-5 w-5 text-indigo-500" />
                  <span>
                    {isTh
                      ? `เกมของ ${selectedLabel || selectedSteamId}`
                      : `Games Owned by ${selectedLabel || selectedSteamId}`}
                  </span>
                  <span className="rounded-lg bg-indigo-500/10 px-2 py-0.5 font-mono text-xs font-semibold text-indigo-600 dark:text-indigo-300">
                    {gamesTotal}
                  </span>
                </h2>
                <p className="mt-0.5 font-mono text-xs text-slate-500 dark:text-slate-400">
                  SteamID64: {selectedSteamId}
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
                  href={`/?owner=${encodeURIComponent(selectedSteamId)}`}
                  className="inline-flex h-9 items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <span>{isTh ? "เปิดในคลังเกมเต็ม" : "View in Library"}</span>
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
                {isTh
                  ? "ไม่พบเกมสำหรับบัญชีนี้ (ลองซิงก์คลังเกมในหน้าตั้งค่า หรือตรวจสอบว่า Steam Game Details เปิดเป็น Public)"
                  : "No visible games found for this account yet."}
              </div>
            ) : (
              <div className="mt-5 divide-y divide-slate-200/70 overflow-hidden rounded-2xl border border-slate-200/80 dark:divide-slate-800 dark:border-slate-800">
                {games.map((g) => (
                  <Link
                    key={g.appid}
                    href={`/games/${g.appid}`}
                    className="group flex items-center gap-3 bg-white/80 px-3 py-2 transition hover:bg-indigo-50/60 dark:bg-slate-900/60 dark:hover:bg-slate-800/70"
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
                          {g.copyCount} {isTh ? "ชุด" : g.copyCount === 1 ? "copy" : "copies"}
                        </span>
                        <span>·</span>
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
