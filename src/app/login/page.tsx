"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Crown, KeyRound, Loader2, LogIn, ShieldCheck, UserPlus } from "lucide-react";
import { MeshGradientBackdrop } from "@/components/visuals/MeshGradientBackdrop";
import { useAuth } from "@/components/AuthProvider";
import { useI18n } from "@/lib/i18n";

interface SteamAccountOption {
  steamId: string;
  displayName: string;
  isPrimary: boolean;
  gameCount: number;
}

export default function LoginPage() {
  const router = useRouter();
  const { lang } = useI18n();
  const isTh = lang === "th";
  const { user, hasUsers, adminPinConfigured, loading, refreshAuth } = useAuth();

  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [adminPin, setAdminPin] = useState("");
  const [steamId, setSteamId] = useState("");
  const [accounts, setAccounts] = useState<SteamAccountOption[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!hasUsers) {
      fetch("/api/steam/accounts")
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (Array.isArray(d?.accounts)) {
            setAccounts(d.accounts);
            const primary = d.accounts.find((a: SteamAccountOption) => a.isPrimary);
            if (primary) setSteamId(primary.steamId);
          }
        })
        .catch(() => {});
    }
  }, [hasUsers]);

  const handleLogin = async (e: React.FormEvent) => {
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
      router.push("/profile");
    } finally {
      setBusy(false);
    }
  };

  const handleSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password !== confirmPassword) {
      setError(isTh ? "รหัสผ่านไม่ตรงกัน" : "Passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/auth/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username,
          displayName,
          password,
          adminPin: adminPin || undefined,
          steamId: steamId || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || (isTh ? "สร้างบัญชีหัวหน้าบ้านไม่สำเร็จ" : "Host setup failed."));
        return;
      }
      await refreshAuth();
      router.push("/profile");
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
    return (
      <div className="relative min-h-[calc(100vh-4rem)] pb-20">
        <MeshGradientBackdrop intensity="subtle" />
        <div className="relative z-10 mx-auto max-w-md px-4 pt-16">
          <div className="bento-card rounded-3xl p-8 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-500">
              {user.role === "host" ? (
                <Crown className="h-7 w-7 text-amber-500" />
              ) : (
                <ShieldCheck className="h-7 w-7" />
              )}
            </div>
            <h1 className="mt-4 font-display text-2xl font-bold text-slate-900 dark:text-white">
              {user.displayName}
            </h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              @{user.username} · {user.role === "host" ? (isTh ? "หัวหน้าบ้าน (Host)" : "Family Host") : (isTh ? "สมาชิก (Member)" : "Family Member")}
            </p>
            <div className="mt-6 flex flex-col gap-2.5">
              <Link
                href="/profile"
                className="inline-flex h-10 items-center justify-center rounded-xl bg-indigo-600 text-sm font-semibold text-white transition hover:bg-indigo-500"
              >
                {isTh ? "ไปที่หน้าโปรไฟล์ & เกมของฉัน" : "Open Profile & My Games"}
              </Link>
              <Link
                href="/"
                className="inline-flex h-10 items-center justify-center rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                {isTh ? "กลับไปหน้าคลังเกม" : "Back to Library"}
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
      <div className="relative z-10 mx-auto max-w-md px-4 pt-12">
        <div className="bento-card rounded-3xl p-7 shadow-sm">
          <div className="mb-6 flex items-center gap-3">
            <div
              className={`flex h-11 w-11 items-center justify-center rounded-2xl ${
                !hasUsers
                  ? "bg-amber-500/15 text-amber-500"
                  : "bg-indigo-500/15 text-indigo-500"
              }`}
            >
              {!hasUsers ? <Crown className="h-5 w-5" /> : <LogIn className="h-5 w-5" />}
            </div>
            <div>
              <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                {!hasUsers
                  ? isTh
                    ? "ตั้งค่าบัญชีหัวหน้าบ้าน (Host)"
                    : "Create Host Account"
                  : isTh
                    ? "เข้าสู่ระบบ Squad Deck"
                    : "Sign In to Squad Deck"}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {!hasUsers
                  ? isTh
                    ? "ครั้งแรกเท่านั้น — หลังสร้างแล้วจะปิดรับสมัครสาธารณะ"
                    : "First-run setup — public registration closes afterwards."
                  : isTh
                    ? "ใช้บัญชีที่หัวหน้าบ้านสร้างให้เพื่อเข้าใช้งาน"
                    : "Use your family account credentials."}
              </p>
            </div>
          </div>

          {error ? (
            <div className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300">
              {error}
            </div>
          ) : null}

          <form onSubmit={!hasUsers ? handleSetup : handleLogin} className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Username
              </label>
              <input
                type="text"
                required
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder={isTh ? "เช่น mayo" : "e.g. mayo"}
                className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>

            {!hasUsers ? (
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {isTh ? "ชื่อที่แสดง" : "Display Name"}
                </label>
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder={isTh ? "เช่น น้องบอง" : "e.g. Alex"}
                  className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
            ) : null}

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                {isTh ? "รหัสผ่าน" : "Password"}
              </label>
              <input
                type="password"
                required
                autoComplete={!hasUsers ? "new-password" : "current-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={!hasUsers ? (isTh ? "อย่างน้อย 8 ตัวอักษร" : "Minimum 8 characters") : "••••••••"}
                className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>

            {!hasUsers ? (
              <>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {isTh ? "ยืนยันรหัสผ่าน" : "Confirm Password"}
                  </label>
                  <input
                    type="password"
                    required
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>

                {accounts.length > 0 ? (
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {isTh ? "เชื่อมกับบัญชี Steam (ตั้งเป็นหัวหน้าบ้าน)" : "Map to Steam Account (set as Family Head)"}
                    </label>
                    <select
                      value={steamId}
                      onChange={(e) => setSteamId(e.target.value)}
                      className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    >
                      <option value="">
                        {isTh ? "-- ยังไม่เชื่อมตอนนี้ --" : "-- Map later --"}
                      </option>
                      {accounts.map((a) => (
                        <option key={a.steamId} value={a.steamId}>
                          {a.displayName} ({a.gameCount} {isTh ? "เกม" : "games"})
                          {a.isPrimary ? " ★ Head" : ""}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : null}

                {adminPinConfigured ? (
                  <div>
                    <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                      <KeyRound className="h-3.5 w-3.5 text-amber-500" />
                      <span>
                        {isTh ? "Admin PIN (ยืนยันสิทธิ์สร้าง Host)" : "Admin PIN (verify Host setup)"}
                      </span>
                    </label>
                    <input
                      type="password"
                      required
                      value={adminPin}
                      onChange={(e) => setAdminPin(e.target.value)}
                      placeholder="SQUAD_DECK_ADMIN_PIN"
                      className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 font-mono text-sm text-slate-900 focus:border-amber-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>
                ) : null}
              </>
            ) : null}

            <button
              type="submit"
              disabled={busy}
              className={`mt-2 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl text-sm font-bold transition disabled:opacity-50 ${
                !hasUsers
                  ? "bg-amber-500 text-slate-950 hover:bg-amber-400"
                  : "bg-indigo-600 text-white hover:bg-indigo-500"
              }`}
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : !hasUsers ? (
                <UserPlus className="h-4 w-4" />
              ) : (
                <LogIn className="h-4 w-4" />
              )}
              <span>
                {!hasUsers
                  ? isTh
                    ? "สร้างบัญชีหัวหน้าบ้าน"
                    : "Create Host Account"
                  : isTh
                    ? "เข้าสู่ระบบ"
                    : "Sign In"}
              </span>
            </button>
          </form>

          <p className="mt-5 text-center text-[11px] text-slate-500 dark:text-slate-400">
            {isTh
              ? "รหัสผ่านถูกแฮชด้วย salted scrypt และเก็บ session แบบ opaque token hash ใน SQLite"
              : "Passwords use salted scrypt hashing with DB-backed hashed opaque session tokens."}
          </p>
        </div>
      </div>
    </div>
  );
}
