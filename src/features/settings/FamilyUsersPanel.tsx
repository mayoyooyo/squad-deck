"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Crown,
  Gamepad2,
  KeyRound,
  Loader2,
  Lock,
  Plus,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

interface FamilyUserItem {
  id: string;
  username: string;
  displayName: string;
  role: "host" | "member";
  familyGroupId: string | null;
  steamId: string | null;
  steamDisplayName: string | null;
  steamAvatarUrl: string | null;
  steamIsPrimary: boolean;
  ownedGameCount: number;
}

interface SteamAccountItem {
  steamId: string;
  displayName: string;
  avatarUrl: string | null;
  isPrimary: boolean;
  gameCount: number;
}

export function FamilyUsersPanel({ onAccountsChanged }: { onAccountsChanged?: () => void }) {
  const { lang } = useI18n();
  const isTh = lang === "th";
  const { user, isAdmin, hasUsers, refreshAuth } = useAuth();

  const [usersList, setUsersList] = useState<FamilyUserItem[]>([]);
  const [accounts, setAccounts] = useState<SteamAccountItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [locked, setLocked] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Add Member form
  const [newUsername, setNewUsername] = useState("");
  const [newDisplayName, setNewDisplayName] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRole, setNewRole] = useState<"member" | "host">("member");
  const [newSteamId, setNewSteamId] = useState("");
  const [creating, setCreating] = useState(false);

  // Inline password reset
  const [resetId, setResetId] = useState<string | null>(null);
  const [resetPw, setResetPw] = useState("");

  const loadFamily = useCallback(async () => {
    setLoading(true);
    try {
      const r = await fetch("/api/family/users", { cache: "no-store" });
      if (r.status === 401 || r.status === 503) {
        setLocked(true);
        return;
      }
      if (!r.ok) return;
      const d = await r.json();
      setLocked(false);
      setUsersList(d.users || []);
      setAccounts(d.accounts || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadFamily();
  }, [loadFamily, isAdmin, user?.id]);

  const mappedSteamIds = new Set(
    usersList.map((u) => u.steamId).filter((s): s is string => Boolean(s))
  );

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setCreating(true);
    try {
      const r = await fetch("/api/family/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: newUsername,
          displayName: newDisplayName,
          password: newPassword,
          role: newRole,
          steamId: newSteamId || null,
        }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setNotice({ type: "err", text: d.error || "Failed to add member" });
        return;
      }
      setNewUsername("");
      setNewDisplayName("");
      setNewPassword("");
      setNewRole("member");
      setNewSteamId("");
      setNotice({
        type: "ok",
        text: isTh ? `เพิ่มสมาชิก "${d.username}" สำเร็จ` : `Added member "${d.username}".`,
      });
      await loadFamily();
      await refreshAuth();
      onAccountsChanged?.();
    } finally {
      setCreating(false);
    }
  };

  const handleUpdateUser = async (
    id: string,
    patch: { steamId?: string | null; role?: "host" | "member"; newPassword?: string }
  ) => {
    setBusyId(id);
    setNotice(null);
    try {
      const r = await fetch(`/api/family/users/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setNotice({ type: "err", text: d.error || "Update failed" });
        return;
      }
      setResetId(null);
      setResetPw("");
      setNotice({ type: "ok", text: isTh ? "อัปเดตข้อมูลสมาชิกแล้ว" : "Member updated." });
      await loadFamily();
      await refreshAuth();
      onAccountsChanged?.();
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteUser = async (item: FamilyUserItem) => {
    setBusyId(item.id);
    setNotice(null);
    try {
      const r = await fetch(`/api/family/users/${encodeURIComponent(item.id)}`, {
        method: "DELETE",
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setNotice({ type: "err", text: d.error || "Delete failed" });
        return;
      }
      setNotice({
        type: "ok",
        text: isTh ? `ลบ "${item.username}" เรียบร้อย` : `Removed "${item.username}".`,
      });
      await loadFamily();
      onAccountsChanged?.();
    } finally {
      setBusyId(null);
    }
  };

  const handleSetPrimary = async (steamId: string) => {
    setBusyId(steamId);
    setNotice(null);
    try {
      const r = await fetch("/api/steam/accounts", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ steamId, isPrimary: true }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setNotice({ type: "err", text: d.error || "Failed to set Family Head" });
        return;
      }
      setNotice({
        type: "ok",
        text: isTh ? "ตั้งเป็นบัญชีหัวหน้าบ้าน (Family Head) แล้ว" : "Updated Family Head account.",
      });
      await loadFamily();
      await refreshAuth();
      onAccountsChanged?.();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section id="family-users" className="bento-card rounded-3xl p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 text-amber-500">
            <Crown className="h-5 w-5" />
          </span>
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              {isTh
                ? "สมาชิกในบ้าน & เชื่อมบัญชี Steam (v1.0 Auth)"
                : "Family Members & Steam Account Mapping"}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isTh
                ? "หัวหน้าบ้าน (Host) สามารถเพิ่มสมาชิก, ผูกบัญชี SteamID64 และกำหนดบัญชีหัวหน้าบ้านได้"
                : "Hosts can add family members, map each user to a SteamID64, and choose the Family Head."}
            </p>
          </div>
        </div>
        <Link
          href="/profile"
          className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
        >
          <Gamepad2 className="h-3.5 w-3.5" />
          <span>{isTh ? "ดูหน้าโปรไฟล์ & เกมของแต่ละคน" : "View Accounts & Games"}</span>
        </Link>
      </div>

      {locked ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-900 dark:text-amber-200">
          <span className="flex items-center gap-2">
            <Lock className="h-4 w-4 shrink-0" />
            {!hasUsers
              ? isTh
                ? "ยังไม่มีบัญชี Host — กรุณาสร้างบัญชีหัวหน้าบ้านที่หน้าเข้าสู่ระบบก่อน"
                : "No Host account yet — create your first Host account to manage family members."
              : isTh
                ? "ต้องเข้าสู่ระบบด้วยบัญชี Host (หรือปลดล็อก Admin PIN) เพื่อจัดการสมาชิก"
                : "Sign in as a Host (or unlock Admin PIN) to manage family members."}
          </span>
          <Link
            href="/login"
            className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400"
          >
            {!hasUsers
              ? isTh
                ? "สร้าง Host"
                : "Setup Host"
              : isTh
                ? "เข้าสู่ระบบ"
                : "Sign In"}
          </Link>
        </div>
      ) : loading ? (
        <div className="mt-4 flex items-center gap-2 text-xs text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>{isTh ? "กำลังโหลดข้อมูลสมาชิก..." : "Loading family users..."}</span>
        </div>
      ) : (
        <div className="mt-5 space-y-5">
          {notice ? (
            <div
              className={cn(
                "rounded-xl border px-3.5 py-2 text-xs font-medium",
                notice.type === "ok"
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                  : "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300"
              )}
            >
              {notice.text}
            </div>
          ) : null}

          {/* Users Table */}
          {usersList.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 px-4 py-6 text-center text-xs text-slate-500 dark:border-slate-700">
              {isTh
                ? "ยังไม่มีสมาชิกในระบบ กดเพิ่มสมาชิกด้านล่างได้เลย"
                : "No users yet. Use the form below to add the first family member."}
            </div>
          ) : (
            <div className="space-y-2.5">
              {usersList.map((item) => {
                const isSelf = user?.id === item.id;
                return (
                  <div
                    key={item.id}
                    className="rounded-2xl border border-slate-200/80 bg-white/75 p-3.5 dark:border-slate-800 dark:bg-slate-900/60"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        {item.steamAvatarUrl ? (
                          <img
                            src={item.steamAvatarUrl}
                            alt={item.displayName}
                            className="h-9 w-9 rounded-xl object-cover"
                          />
                        ) : (
                          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-200 dark:bg-slate-800">
                            {item.role === "host" ? (
                              <Crown className="h-4 w-4 text-amber-500" />
                            ) : (
                              <Users className="h-4 w-4 text-slate-500" />
                            )}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-display text-sm font-bold text-slate-900 dark:text-white">
                              {item.displayName}
                            </span>
                            <span className="font-mono text-[11px] text-slate-500">
                              @{item.username}
                            </span>
                            <span
                              className={cn(
                                "rounded px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase",
                                item.role === "host"
                                  ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                                  : "bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                              )}
                            >
                              {item.role}
                            </span>
                            {item.steamIsPrimary ? (
                              <span className="inline-flex items-center gap-0.5 rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                                <Crown className="h-2.5 w-2.5" />
                                HEAD
                              </span>
                            ) : null}
                            {item.steamId ? (
                              <Link
                                href={`/?owner=${encodeURIComponent(item.steamId)}`}
                                className="font-mono text-[10px] text-indigo-600 hover:underline dark:text-indigo-300"
                              >
                                {item.ownedGameCount} {isTh ? "เกม" : "games"}
                              </Link>
                            ) : null}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          aria-label={`Map Steam account for ${item.username}`}
                          disabled={busyId === item.id}
                          value={item.steamId || ""}
                          onChange={(e) =>
                            handleUpdateUser(item.id, {
                              steamId: e.target.value || null,
                            })
                          }
                          className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        >
                          <option value="">
                            {isTh ? "-- ยังไม่เชื่อม Steam --" : "-- Unmapped --"}
                          </option>
                          {accounts.map((acc) => {
                            const takenByOther =
                              mappedSteamIds.has(acc.steamId) && item.steamId !== acc.steamId;
                            return (
                              <option
                                key={acc.steamId}
                                value={acc.steamId}
                                disabled={takenByOther}
                              >
                                {acc.displayName} ({acc.gameCount})
                                {acc.isPrimary ? " ★" : ""}
                                {takenByOther ? " (mapped)" : ""}
                              </option>
                            );
                          })}
                        </select>

                        {item.steamId && !item.steamIsPrimary ? (
                          <button
                            type="button"
                            disabled={busyId === item.steamId}
                            onClick={() => handleSetPrimary(item.steamId!)}
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 text-[11px] font-semibold text-amber-700 hover:bg-amber-500/20 disabled:opacity-50 dark:text-amber-300"
                          >
                            <Crown className="h-3 w-3" />
                            <span>{isTh ? "ตั้งเป็นหัว" : "Set Head"}</span>
                          </button>
                        ) : null}

                        <select
                          aria-label={`Role for ${item.username}`}
                          disabled={busyId === item.id}
                          value={item.role}
                          onChange={(e) =>
                            handleUpdateUser(item.id, {
                              role: e.target.value as "host" | "member",
                            })
                          }
                          className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        >
                          <option value="member">member</option>
                          <option value="host">host</option>
                        </select>

                        <button
                          type="button"
                          onClick={() => {
                            setResetId(resetId === item.id ? null : item.id);
                            setResetPw("");
                          }}
                          title={isTh ? "รีเซ็ตรหัสผ่าน" : "Reset password"}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:border-indigo-400 hover:text-indigo-500 dark:border-slate-700 dark:text-slate-400"
                        >
                          <KeyRound className="h-3.5 w-3.5" />
                        </button>

                        {!isSelf ? (
                          <button
                            type="button"
                            disabled={busyId === item.id}
                            onClick={() => handleDeleteUser(item)}
                            title={isTh ? "ลบสมาชิก" : "Remove member"}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:border-rose-400 hover:text-rose-500 disabled:opacity-40 dark:border-slate-700 dark:text-slate-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        ) : null}
                      </div>
                    </div>

                    {resetId === item.id ? (
                      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-200/70 pt-3 dark:border-slate-800">
                        <input
                          type="password"
                          value={resetPw}
                          onChange={(e) => setResetPw(e.target.value)}
                          placeholder={isTh ? "รหัสผ่านใหม่ (≥ 8 ตัว)" : "New password (min 8 chars)"}
                          className="h-8 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                        />
                        <button
                          type="button"
                          disabled={resetPw.length < 8 || busyId === item.id}
                          onClick={() => handleUpdateUser(item.id, { newPassword: resetPw })}
                          className="h-8 rounded-lg bg-indigo-600 px-3 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
                        >
                          {isTh ? "บันทึกรหัสผ่านใหม่" : "Save Password"}
                        </button>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}

          {/* Add New Member Form */}
          <form
            onSubmit={handleCreate}
            className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/40"
          >
            <div className="mb-3 flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-200">
              <UserPlus className="h-4 w-4 text-emerald-500" />
              <span>{isTh ? "เพิ่มสมาชิกใหม่เข้า Family" : "Add Member to Family"}</span>
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
              <input
                type="text"
                required
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                placeholder="username"
                className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
              <input
                type="text"
                required
                value={newDisplayName}
                onChange={(e) => setNewDisplayName(e.target.value)}
                placeholder={isTh ? "ชื่อที่แสดง" : "Display Name"}
                className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder={isTh ? "รหัสผ่าน (≥ 8 ตัว)" : "Password (≥ 8 chars)"}
                className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
              <select
                value={newSteamId}
                onChange={(e) => setNewSteamId(e.target.value)}
                className="h-9 rounded-xl border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              >
                <option value="">
                  {isTh ? "-- เชื่อม Steam (ไม่บังคับ) --" : "-- Map Steam (optional) --"}
                </option>
                {accounts.map((acc) => {
                  const taken = mappedSteamIds.has(acc.steamId);
                  return (
                    <option key={acc.steamId} value={acc.steamId} disabled={taken}>
                      {acc.displayName} ({acc.gameCount})
                      {taken ? " (mapped)" : ""}
                    </option>
                  );
                })}
              </select>
              <div className="flex gap-2">
                <select
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value as "member" | "host")}
                  className="h-9 w-24 rounded-xl border border-slate-200 bg-white px-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                >
                  <option value="member">member</option>
                  <option value="host">host</option>
                </select>
                <button
                  type="submit"
                  disabled={creating}
                  className="inline-flex h-9 flex-1 items-center justify-center gap-1 rounded-xl bg-emerald-500 px-3 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
                >
                  {creating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                  <span>{isTh ? "เพิ่ม" : "Add"}</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
