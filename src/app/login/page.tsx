"use client";

import React, { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  Crown,
  Eye,
  EyeOff,
  Gamepad2,
  Loader2,
  Server,
  ShieldCheck,
  Users,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { APP_CONFIG } from "@/lib/config";
import { cn } from "@/lib/utils";

type AuthTab = "signin" | "register";

const FEATURES = [
  {
    icon: ShieldCheck,
    title: "Steam OpenID Sync",
    description: "Verify ownership securely with Steam and sync your games in one click.",
  },
  {
    icon: Users,
    title: "Family Library Sharing",
    description: "Combine games across your squad and filter by who owns what.",
  },
  {
    icon: Server,
    title: "Dedicated Server Control",
    description: "Start, monitor, and auto-sleep game servers with live telemetry.",
  },
] as const;

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, loading, refreshAuth } = useAuth();

  const nextPath = searchParams.get("next") || "/profile";
  const safeNext =
    nextPath.startsWith("/") && !nextPath.startsWith("//") ? nextPath : "/profile";
  const errorParam = searchParams.get("error");

  const [tab, setTab] = useState<AuthTab>("signin");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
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
      <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center bg-[#f8f9fb] dark:bg-[#0a0b0e]">
        <Loader2 className="h-5 w-5 animate-spin text-[#6b7280]" />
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
      <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center bg-[#f8f9fb] px-4 py-16 dark:bg-[#0a0b0e]">
        <div className="w-full max-w-sm overflow-hidden rounded-2xl border border-[#e2e5ea] bg-white p-8 text-center dark:border-[#252a34] dark:bg-[#111318]">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-[#e2e5ea] bg-[#f3f4f6] text-[#0f1115] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#f0f2f5]">
            {user.familyRole === "head" ? (
              <Crown className="h-5 w-5 text-amber-500" />
            ) : (
              <ShieldCheck className="h-5 w-5 text-emerald-500" />
            )}
          </div>
          <h1 className="mt-4 truncate font-display text-xl font-semibold tracking-tight text-[#0f1115] dark:text-[#f0f2f5]">
            {user.displayName}
          </h1>
          <p className="mt-1 truncate text-xs text-[#6b7280] dark:text-[#9aa3b2]">
            @{user.username} &middot; {roleLabel}
          </p>
          <div className="mt-6 flex flex-col gap-2.5">
            <Link
              href="/profile"
              className="inline-flex h-10 items-center justify-center rounded-lg bg-[#0f1115] text-sm font-medium leading-none text-white transition hover:bg-zinc-800 dark:bg-[#f0f2f5] dark:text-[#0a0b0e] dark:hover:bg-white"
            >
              Go to Profile &amp; Family
            </Link>
            <Link
              href="/servers"
              className="inline-flex h-10 items-center justify-center rounded-lg border border-[#e2e5ea] bg-white text-sm font-medium leading-none text-[#0f1115] transition hover:bg-[#f3f4f6] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#f0f2f5] dark:hover:bg-[#1e222b]"
            >
              Open Server Deck
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-[#f8f9fb] lg:grid lg:grid-cols-12 dark:bg-[#0a0b0e]">
      {/* Left Column: Editorial Brand Panel */}
      <section className="relative hidden flex-col justify-between overflow-hidden border-r border-[#e2e5ea] bg-[#f3f4f6] p-12 lg:col-span-6 lg:flex xl:p-16 dark:border-[#252a34] dark:bg-[#0d0f13]">
        {/* Subtle monochrome hairline grid */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.45] dark:opacity-[0.22]"
          style={{
            backgroundImage:
              "linear-gradient(to right, rgba(120,130,145,0.16) 1px, transparent 1px), linear-gradient(to bottom, rgba(120,130,145,0.16) 1px, transparent 1px)",
            backgroundSize: "36px 36px",
          }}
        />

        <div className="relative z-10 flex items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#0f1115] text-white dark:bg-[#f0f2f5] dark:text-[#0a0b0e]">
            <Gamepad2 className="h-5 w-5" />
          </span>
          <span className="font-display text-base font-semibold tracking-tight text-[#0f1115] dark:text-[#f0f2f5]">
            {APP_CONFIG.APP_NAME}
          </span>
        </div>

        <div className="relative z-10 my-auto max-w-md py-12">
          <h1 className="font-display text-4xl font-semibold leading-[1.12] tracking-tight text-[#0f1115] xl:text-[42px] dark:text-[#f0f2f5]">
            Your squad&apos;s library and servers, in one place.
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-[#4b5563] dark:text-[#9aa3b2]">
            A quiet, self-hosted workspace for Steam Family libraries and dedicated game servers.
          </p>

          <div className="mt-10 divide-y divide-[#e2e5ea] border-y border-[#e2e5ea] dark:divide-[#252a34] dark:border-[#252a34]">
            {FEATURES.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="flex items-start gap-3.5 py-4">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[#cfd5de] bg-white text-[#0f1115] dark:border-[#323946] dark:bg-[#111318] dark:text-[#f0f2f5]">
                    <Icon className="h-4 w-4" strokeWidth={1.75} />
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[#0f1115] dark:text-[#f0f2f5]">
                      {item.title}
                    </div>
                    <div className="mt-0.5 text-xs leading-relaxed text-[#4b5563] dark:text-[#9aa3b2]">
                      {item.description}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between text-xs text-[#6b7280]">
          <span className="font-mono">v{APP_CONFIG.APP_VERSION}</span>
          <span>Self-hosted &middot; OpenID 2.0</span>
        </div>
      </section>

      {/* Right Column: Crisp Bordered Auth Form */}
      <section className="flex min-h-[calc(100vh-4rem)] flex-col items-center justify-center px-4 py-10 sm:px-8 lg:col-span-6">
        <div className="w-full max-w-sm">
          {/* Compact mobile brand header */}
          <div className="mb-8 lg:hidden">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0f1115] text-white dark:bg-[#f0f2f5] dark:text-[#0a0b0e]">
                <Gamepad2 className="h-4 w-4" />
              </span>
              <span className="font-display text-sm font-semibold tracking-tight text-[#0f1115] dark:text-[#f0f2f5]">
                {APP_CONFIG.APP_NAME}
              </span>
            </div>
            <h1 className="mt-4 font-display text-2xl font-semibold tracking-tight text-[#0f1115] dark:text-[#f0f2f5]">
              Your squad&apos;s library and servers, in one place.
            </h1>
          </div>

          <div className="overflow-hidden rounded-2xl border border-[#e2e5ea] bg-white p-6 sm:p-7 dark:border-[#252a34] dark:bg-[#111318]">
            {/* Underline Segmented Tabs */}
            <div className="mb-6 grid grid-cols-2 border-b border-[#e2e5ea] dark:border-[#252a34]">
              <button
                type="button"
                onClick={() => {
                  setTab("signin");
                  setError(null);
                }}
                className={cn(
                  "relative -mb-px h-10 border-b-2 text-sm font-medium leading-none transition",
                  tab === "signin"
                    ? "border-[#0f1115] text-[#0f1115] dark:border-[#f0f2f5] dark:text-[#f0f2f5]"
                    : "border-transparent text-[#6b7280] hover:text-[#0f1115] dark:text-[#9aa3b2] dark:hover:text-[#f0f2f5]"
                )}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab("register");
                  setError(null);
                }}
                className={cn(
                  "relative -mb-px h-10 border-b-2 text-sm font-medium leading-none transition",
                  tab === "register"
                    ? "border-[#0f1115] text-[#0f1115] dark:border-[#f0f2f5] dark:text-[#f0f2f5]"
                    : "border-transparent text-[#6b7280] hover:text-[#0f1115] dark:text-[#9aa3b2] dark:hover:text-[#f0f2f5]"
                )}
              >
                Create Account
              </button>
            </div>

            <div className="mb-5">
              <h2 className="font-display text-lg font-semibold tracking-tight text-[#0f1115] dark:text-[#f0f2f5]">
                {tab === "signin" ? "Welcome back" : "Create your account"}
              </h2>
              <p className="mt-1 text-xs text-[#6b7280] dark:text-[#9aa3b2]">
                {tab === "signin"
                  ? "Enter your credentials to continue."
                  : "Pick a username and password to get started."}
              </p>
            </div>

            {error ? (
              <div className="mb-4 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300">
                {error}
              </div>
            ) : null}

            <form
              onSubmit={tab === "register" ? handleRegister : handleSignIn}
              className="space-y-4"
            >
              <div className="min-w-0">
                <label
                  htmlFor="auth-username"
                  className="mb-1.5 block text-xs font-medium text-[#4b5563] dark:text-[#9aa3b2]"
                >
                  Username
                </label>
                <input
                  id="auth-username"
                  type="text"
                  required
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="player_one"
                  className="h-10 w-full rounded-lg border border-[#e2e5ea] bg-[#f8f9fb] px-3 text-sm leading-none text-[#0f1115] placeholder-[#6b7280] transition focus:border-[#3b82f6] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/15 dark:border-[#252a34] dark:bg-[#0a0b0e] dark:text-[#f0f2f5] dark:placeholder-[#6b7280] dark:focus:border-[#3b82f6] dark:focus:bg-[#111318]"
                />
              </div>

              <div className="min-w-0">
                <label
                  htmlFor="auth-password"
                  className="mb-1.5 block text-xs font-medium text-[#4b5563] dark:text-[#9aa3b2]"
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    id="auth-password"
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={tab === "register" ? 8 : 1}
                    autoComplete={tab === "register" ? "new-password" : "current-password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={tab === "register" ? "At least 8 characters" : "Enter password"}
                    className="h-10 w-full rounded-lg border border-[#e2e5ea] bg-[#f8f9fb] pr-10 pl-3 text-sm leading-none text-[#0f1115] placeholder-[#6b7280] transition focus:border-[#3b82f6] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/15 dark:border-[#252a34] dark:bg-[#0a0b0e] dark:text-[#f0f2f5] dark:placeholder-[#6b7280] dark:focus:border-[#3b82f6] dark:focus:bg-[#111318]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute top-1/2 right-2.5 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-[#6b7280] transition hover:text-[#0f1115] dark:hover:text-[#f0f2f5]"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              {tab === "register" ? (
                <div className="min-w-0">
                  <label
                    htmlFor="auth-confirm-password"
                    className="mb-1.5 block text-xs font-medium text-[#4b5563] dark:text-[#9aa3b2]"
                  >
                    Confirm Password
                  </label>
                  <div className="relative">
                    <input
                      id="auth-confirm-password"
                      type={showConfirmPassword ? "text" : "password"}
                      required
                      minLength={8}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter password"
                      className="h-10 w-full rounded-lg border border-[#e2e5ea] bg-[#f8f9fb] pr-10 pl-3 text-sm leading-none text-[#0f1115] placeholder-[#6b7280] transition focus:border-[#3b82f6] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/15 dark:border-[#252a34] dark:bg-[#0a0b0e] dark:text-[#f0f2f5] dark:placeholder-[#6b7280] dark:focus:border-[#3b82f6] dark:focus:bg-[#111318]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((v) => !v)}
                      aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
                      className="absolute top-1/2 right-2.5 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-[#6b7280] transition hover:text-[#0f1115] dark:hover:text-[#f0f2f5]"
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>
              ) : null}

              <button
                type="submit"
                disabled={busy}
                className="mt-2 inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#0f1115] text-sm font-medium leading-none text-white transition hover:bg-zinc-800 disabled:opacity-50 dark:bg-[#f0f2f5] dark:text-[#0a0b0e] dark:hover:bg-white"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                <span>{tab === "register" ? "Create Account" : "Sign In"}</span>
              </button>
            </form>

            <p className="mt-5 text-center text-[11px] leading-relaxed text-[#6b7280]">
              Register with just a username and password. Link Steam anytime after signing in.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center bg-[#f8f9fb] dark:bg-[#0a0b0e]">
          <Loader2 className="h-5 w-5 animate-spin text-[#6b7280]" />
        </div>
      }
    >
      <LoginContent />
    </Suspense>
  );
}
