"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  Crown,
  KeyRound,
  Loader2,
  LogIn,
  ShieldCheck,
  UserPlus,
  Users,
} from "lucide-react";
import { MeshGradientBackdrop } from "@/components/visuals/MeshGradientBackdrop";
import { useAuth } from "@/components/AuthProvider";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

type AuthTab = "signin" | "register";
type FamilySetupMode = "solo" | "create" | "join";

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { lang } = useI18n();
  const isTh = lang === "th";
  const { user, loading, refreshAuth } = useAuth();

  const inviteFromUrl = (searchParams.get("invite") || "").trim().toUpperCase();
  const nextPath = searchParams.get("next") || "/profile";
  const safeNext = nextPath.startsWith("/") && !nextPath.startsWith("//") ? nextPath : "/profile";
  const errorParam = searchParams.get("error");

  const [tab, setTab] = useState<AuthTab>(inviteFromUrl ? "register" : "signin");
  const [familyMode, setFamilyMode] = useState<FamilySetupMode>(
    inviteFromUrl ? "join" : "solo"
  );

  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [inviteCode, setInviteCode] = useState(inviteFromUrl);
  const [familyName, setFamilyName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(
    errorParam === "auth_required"
      ? isTh
        ? "กรุณาเข้าสู่ระบบก่อนเชื่อมต่อบัญชี Steam"
        : "Please sign in before linking your Steam account."
      : null
  );

  useEffect(() => {
    if (inviteFromUrl) {
      setTab("register");
      setFamilyMode("join");
      setInviteCode(inviteFromUrl);
    }
  }, [inviteFromUrl]);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || (isTh ? "เข้าสู่ระบบไม่สำเร็จ" : "Sign in failed."));
        return;
      }
      await refreshAuth();
      router.push(safeNext);
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password !== confirmPassword) {
      setError(isTh ? "รหัสผ่านไม่ตรงกัน" : "Passwords do not match.");
      return;
    }
    if (familyMode === "join" && inviteCode.trim().length < 4) {
      setError(
        isTh ? "กรุณากรอกรหัสเชิญครอบครัวให้ถูกต้อง" : "Please enter a valid family invite code."
      );
      return;
    }
    if (familyMode === "create" && !familyName.trim()) {
      setError(isTh ? "กรุณากรอกชื่อครอบครัว" : "Please enter a family name.");
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username,
          displayName,
          password,
          inviteCode: familyMode === "join" ? inviteCode.trim().toUpperCase() : undefined,
          familyName: familyMode === "create" ? familyName.trim() : undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || (isTh ? "สร้างบัญชีไม่สำเร็จ" : "Registration failed."));
        return;
      }
      await refreshAuth();
      router.push(safeNext);
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-indigo-500" />
      </div>
    );
  }

  if (user) {
    const roleLabel =
      user.familyRole === "head"
        ? isTh
          ? "หัวหน้าบ้าน (HEAD)"
          : "Family Head (HEAD)"
        : user.familyRole === "member"
          ? isTh
            ? "สมาชิก (MEMBER)"
            : "Family Member (MEMBER)"
          : isTh
            ? "ยังไม่มีครอบครัว (NO FAMILY)"
            : "No Family Yet";

    return (
      <div className="relative min-h-[calc(100vh-4rem)] pb-20">
        <MeshGradientBackdrop intensity="subtle" />
        <div className="relative z-10 mx-auto max-w-md px-4 pt-16">
          <div className="bento-card rounded-3xl p-8 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-500">
              {user.familyRole === "head" ? (
                <Crown className="h-7 w-7 text-amber-500" />
              ) : (
                <ShieldCheck className="h-7 w-7" />
              )}
            </div>
            <h1 className="mt-4 font-display text-2xl font-bold text-slate-900 dark:text-white">
              {user.displayName}
            </h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              @{user.username} · {roleLabel}
            </p>
            <div className="mt-6 flex flex-col gap-2.5">
              <Link
                href="/profile"
                className="inline-flex h-10 items-center justify-center rounded-xl bg-indigo-600 text-sm font-semibold text-white transition hover:bg-indigo-500"
              >
                {isTh ? "ไปที่โปรไฟล์และครอบครัว" : "Go to Profile & Family"}
              </Link>
              <Link
                href="/servers"
                className="inline-flex h-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                {isTh ? "ไปที่จัดการเซิร์ฟเวอร์" : "Open Server Deck"}
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-[calc(100vh-4rem)] pb-20">
      <MeshGradientBackdrop intensity="subtle" />
      <div className="relative z-10 mx-auto max-w-md px-4 pt-12 sm:pt-16">
        <div className="bento-card rounded-3xl p-6 sm:p-8">
          <div className="mb-5 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-500">
              {tab === "register" ? (
                <UserPlus className="h-6 w-6" />
              ) : (
                <LogIn className="h-6 w-6" />
              )}
            </div>
            <h1 className="mt-3 font-display text-2xl font-bold text-slate-900 dark:text-white">
              {tab === "register"
                ? isTh
                  ? "สร้างบัญชี Squad Deck"
                  : "Create Account"
                : isTh
                  ? "เข้าสู่ระบบ"
                  : "Sign In"}
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              {tab === "register"
                ? isTh
                  ? "สมัครใช้งานฟรี แล้วสร้างครอบครัว เข้าร่วมด้วยรหัสเชิญ หรือเชื่อม Steam ภายหลังได้"
                  : "Register your account, then create or join a Family and link Steam anytime."
                : isTh
                  ? "เข้าสู่ระบบเพื่อจัดการเซิร์ฟเวอร์ เชื่อมบัญชี Steam และดูคลังเกมครอบครัว"
                  : "Sign in to manage game servers, link your Steam account, and browse your Family."}
            </p>
          </div>

          {/* 2 Tabs: Sign In | Create Account */}
          <div className="mb-5 grid grid-cols-2 gap-1 rounded-2xl border border-slate-200/80 bg-slate-100/80 p-1 dark:border-slate-800 dark:bg-slate-900/70">
            <button
              type="button"
              onClick={() => {
                setTab("signin");
                setError(null);
              }}
              className={cn(
                "inline-flex h-9 items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition",
                tab === "signin"
                  ? "bg-white text-indigo-600 shadow-xs dark:bg-slate-800 dark:text-indigo-300"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
              )}
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>{isTh ? "เข้าสู่ระบบ" : "Sign In"}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTab("register");
                setError(null);
              }}
              className={cn(
                "inline-flex h-9 items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition",
                tab === "register"
                  ? "bg-white text-indigo-600 shadow-xs dark:bg-slate-800 dark:text-indigo-300"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
              )}
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>{isTh ? "สมัครสมาชิก" : "Create Account"}</span>
            </button>
          </div>

          {inviteFromUrl && tab === "register" ? (
            <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
              <KeyRound className="h-4 w-4 shrink-0" />
              <span>
                {isTh
                  ? `ได้รับคำเชิญเข้าครอบครัวรหัส ${inviteFromUrl}`
                  : `Invited to join Family with code ${inviteFromUrl}`}
              </span>
            </div>
          ) : null}

          {error ? (
            <div className="mb-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2.5 text-xs text-rose-700 dark:text-rose-300">
              {error}
            </div>
          ) : null}

          <form
            onSubmit={tab === "register" ? handleRegister : handleSignIn}
            className="space-y-3.5"
          >
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                {isTh ? "ชื่อผู้ใช้ (Username)" : "Username"}
              </label>
              <input
                type="text"
                required
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="player_one"
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>

            {tab === "register" ? (
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {isTh ? "ชื่อที่แสดง (Display Name)" : "Display Name"}
                </label>
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder={isTh ? "เช่น กาย, บอส" : "e.g. Guy, Boss"}
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
            ) : null}

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                {isTh ? "รหัสผ่าน (Password)" : "Password"}
              </label>
              <input
                type="password"
                required
                minLength={tab === "register" ? 8 : 1}
                autoComplete={tab === "register" ? "new-password" : "current-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={
                  tab === "register"
                    ? isTh
                      ? "อย่างน้อย 8 ตัวอักษร"
                      : "At least 8 characters"
                    : "••••••••"
                }
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>

            {tab === "register" ? (
              <>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {isTh ? "ยืนยันรหัสผ่าน" : "Confirm Password"}
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>

                {/* Optional Family choice */}
                <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/50">
                  <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                    <Users className="h-3.5 w-3.5 text-indigo-500" />
                    <span>{isTh ? "ตั้งค่าครอบครัว (เลือกได้)" : "Family Option (optional)"}</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {(
                      [
                        {
                          key: "solo",
                          label: isTh ? "ภายหลัง" : "Solo",
                        },
                        {
                          key: "join",
                          label: isTh ? "ใส่รหัสเชิญ" : "Join Code",
                        },
                        {
                          key: "create",
                          label: isTh ? "สร้างบ้านใหม่" : "Create New",
                        },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => setFamilyMode(opt.key)}
                        className={cn(
                          "h-8 rounded-lg text-[11px] font-semibold transition",
                          familyMode === opt.key
                            ? "bg-indigo-600 text-white"
                            : "border border-slate-200 bg-white text-slate-600 hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  {familyMode === "join" ? (
                    <div className="mt-2.5">
                      <input
                        type="text"
                        value={inviteCode}
                        onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                        placeholder={isTh ? "รหัสเชิญ 8 ตัวอักษร เช่น ABCD2345" : "8-char invite code (e.g. ABCD2345)"}
                        maxLength={16}
                        className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 font-mono text-sm uppercase tracking-wider text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                    </div>
                  ) : null}

                  {familyMode === "create" ? (
                    <div className="mt-2.5">
                      <input
                        type="text"
                        value={familyName}
                        onChange={(e) => setFamilyName(e.target.value)}
                        placeholder={isTh ? "ชื่อครอบครัว เช่น บ้านสายลุย" : "Family name (e.g. Squad Home)"}
                        maxLength={60}
                        className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                    </div>
                  ) : null}
                </div>
              </>
            ) : null}

            <button
              type="submit"
              disabled={busy}
              className="mt-2 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 text-sm font-bold text-white transition hover:bg-indigo-500 disabled:opacity-50"
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : tab === "register" ? (
                <UserPlus className="h-4 w-4" />
              ) : (
                <LogIn className="h-4 w-4" />
              )}
              <span>
                {tab === "register"
                  ? isTh
                    ? "สร้างบัญชีและเข้าสู่ระบบ"
                    : "Create Account"
                  : isTh
                    ? "เข้าสู่ระบบ"
                    : "Sign In"}
              </span>
            </button>
          </form>

          <p className="mt-5 text-center text-[11px] text-slate-500 dark:text-slate-400">
            {isTh
              ? "รหัสผ่านถูกเข้ารหัสด้วย salted scrypt และเก็บ session แบบ opaque token hash ใน SQLite"
              : "Passwords use salted scrypt hashing with DB-backed hashed opaque session tokens."}
          </p>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[60vh] items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-indigo-500" />
        </div>
      }
    >
      <LoginContent />
    </Suspense>
  );
}
