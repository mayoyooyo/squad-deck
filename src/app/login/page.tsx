"use client";

import React, { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Crown, Loader2, LogIn, ShieldCheck, UserPlus } from "lucide-react";
import { MeshGradientBackdrop } from "@/components/visuals/MeshGradientBackdrop";
import { useAuth } from "@/components/AuthProvider";
import { cn } from "@/lib/utils";

type AuthTab = "signin" | "register";

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, loading, refreshAuth } = useAuth();

  const nextPath = searchParams.get("next") || "/profile";
  const safeNext = nextPath.startsWith("/") && !nextPath.startsWith("//") ? nextPath : "/profile";
  const errorParam = searchParams.get("error");

  const [tab, setTab] = useState<AuthTab>("signin");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(
    errorParam === "auth_required"
      ? "Please sign in before linking your Steam account."
      : null
  );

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
        setError(data.error || "Sign in failed.");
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
      setError("Passwords do not match.");
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Registration failed.");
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
        ? "Family Head"
        : user.familyRole === "member"
          ? "Family Member"
          : "No Family Yet";

    return (
      <div className="relative min-h-[calc(100vh-4rem)] pb-20">
        <MeshGradientBackdrop intensity="subtle" />
        <div className="relative z-10 mx-auto max-w-md px-4 pt-16">
          <div className="bento-card overflow-hidden rounded-3xl p-8 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-500">
              {user.familyRole === "head" ? (
                <Crown className="h-7 w-7 text-amber-500" />
              ) : (
                <ShieldCheck className="h-7 w-7" />
              )}
            </div>
            <h1 className="mt-4 truncate font-display text-2xl font-bold text-slate-900 dark:text-white">
              {user.displayName}
            </h1>
            <p className="mt-1 truncate text-sm text-slate-500 dark:text-slate-400">
              @{user.username} &middot; {roleLabel}
            </p>
            <div className="mt-6 flex flex-col gap-2.5">
              <Link
                href="/profile"
                className="inline-flex h-10 items-center justify-center rounded-xl bg-indigo-600 text-sm font-semibold leading-none text-white transition hover:bg-indigo-500"
              >
                Go to Profile &amp; Family
              </Link>
              <Link
                href="/servers"
                className="inline-flex h-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-sm font-semibold leading-none text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                Open Server Deck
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
        <div className="bento-card overflow-hidden rounded-3xl p-6 sm:p-8">
          <div className="mb-5 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-500">
              {tab === "register" ? (
                <UserPlus className="h-6 w-6" />
              ) : (
                <LogIn className="h-6 w-6" />
              )}
            </div>
            <h1 className="mt-3 font-display text-2xl font-bold text-slate-900 dark:text-white">
              {tab === "register" ? "Create Account" : "Sign In"}
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              {tab === "register"
                ? "Pick a username and password. You can link Steam and join a Family right after."
                : "Sign in to view your Family Library, link Steam, and manage servers."}
            </p>
          </div>

          <div className="mb-5 grid grid-cols-2 gap-1 rounded-2xl border border-slate-200/80 bg-slate-100/80 p-1 dark:border-slate-800 dark:bg-slate-900/70">
            <button
              type="button"
              onClick={() => {
                setTab("signin");
                setError(null);
              }}
              className={cn(
                "inline-flex h-10 items-center justify-center gap-1.5 rounded-xl text-xs font-bold leading-none transition",
                tab === "signin"
                  ? "bg-white text-indigo-600 shadow-xs dark:bg-slate-800 dark:text-indigo-300"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
              )}
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>Sign In</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTab("register");
                setError(null);
              }}
              className={cn(
                "inline-flex h-10 items-center justify-center gap-1.5 rounded-xl text-xs font-bold leading-none transition",
                tab === "register"
                  ? "bg-white text-indigo-600 shadow-xs dark:bg-slate-800 dark:text-indigo-300"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
              )}
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>Create Account</span>
            </button>
          </div>

          {error ? (
            <div className="mb-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300">
              {error}
            </div>
          ) : null}

          <form
            onSubmit={tab === "register" ? handleRegister : handleSignIn}
            className="space-y-4"
          >
            <div className="min-w-0">
              <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Username
              </label>
              <input
                type="text"
                required
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="player_one"
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm leading-none text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>

            <div className="min-w-0">
              <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Password
              </label>
              <input
                type="password"
                required
                minLength={tab === "register" ? 8 : 1}
                autoComplete={tab === "register" ? "new-password" : "current-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={tab === "register" ? "At least 8 characters" : "Enter password"}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm leading-none text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>

            {tab === "register" ? (
              <div className="min-w-0">
                <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Confirm Password
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm leading-none text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
            ) : null}

            <button
              type="submit"
              disabled={busy}
              className="mt-1 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 text-sm font-bold leading-none text-white transition hover:bg-indigo-500 disabled:opacity-50"
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : tab === "register" ? (
                <UserPlus className="h-4 w-4" />
              ) : (
                <LogIn className="h-4 w-4" />
              )}
              <span>{tab === "register" ? "Create Account" : "Sign In"}</span>
            </button>
          </form>

          <p className="mt-5 text-center text-[11px] text-slate-500 dark:text-slate-400">
            Passwords use salted scrypt hashing with opaque DB session tokens.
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
