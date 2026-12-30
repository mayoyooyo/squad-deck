"use client";

import React, { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowRight,
  Crown,
  Gamepad2,
  Loader2,
  LogIn,
  Server,
  ShieldCheck,
  Users,
} from "lucide-react";
import { motion } from "framer-motion";
import { MeshGradientBackdrop } from "@/components/visuals/MeshGradientBackdrop";
import { useAuth } from "@/components/AuthProvider";
import { ColorSwipeHeading } from "@/components/motion/ColorSwipeHeading";
import { DecryptedText } from "@/components/motion/DecryptedText";
import { APP_CONFIG } from "@/lib/config";

const FEATURES = [
  {
    icon: ShieldCheck,
    title: "Steam OpenID 2.0",
    description: "One-click verified sign in. No passwords to create or remember.",
  },
  {
    icon: Users,
    title: "Family Library Sharing",
    description: "Combine games across your squad and browse who owns what.",
  },
  {
    icon: Server,
    title: "PIN-Protected Server Deck",
    description: "Server management is secured separately from Steam sign-in.",
  },
] as const;

function SteamGlyph({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M11.979 0C5.678 0 .511 4.86.022 11.037l6.432 2.658c.545-.371 1.203-.59 1.912-.59.063 0 .125.004.188.006l2.861-4.142V8.91c0-2.495 2.028-4.524 4.524-4.524 2.494 0 4.524 2.031 4.524 4.527s-2.03 4.525-4.524 4.525h-.105l-4.076 2.911c0 .052.004.105.004.159 0 1.875-1.515 3.396-3.39 3.396-1.635 0-3.016-1.173-3.331-2.727L.436 15.27C1.862 20.307 6.486 24 11.979 24c6.627 0 11.999-5.373 11.999-12S18.605 0 11.979 0zM7.54 18.21l-1.473-.61c.262.543.714.999 1.314 1.25 1.297.539 2.793-.076 3.332-1.375.263-.63.264-1.319.005-1.949s-.75-1.121-1.377-1.383c-.624-.26-1.29-.249-1.878-.03l1.523.63c.956.4 1.409 1.5 1.009 2.455-.397.957-1.497 1.41-2.454 1.012H7.54zm11.415-9.303c0-1.662-1.353-3.015-3.015-3.015-1.665 0-3.015 1.353-3.015 3.015 0 1.665 1.35 3.015 3.015 3.015 1.663 0 3.015-1.35 3.015-3.015zm-5.273-.005c0-1.252 1.013-2.266 2.265-2.266 1.249 0 2.266 1.014 2.266 2.266 0 1.251-1.017 2.265-2.266 2.265-1.253 0-2.265-1.014-2.265-2.265z" />
    </svg>
  );
}

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, loading, hasHost, refreshAuth } = useAuth();
  const errorParam = searchParams.get("error");

  const [guestInput, setGuestInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(
    errorParam === "cancelled"
      ? "Steam sign-in was cancelled."
      : errorParam === "callback_failed"
        ? "Steam sign-in failed while saving your account. Please try again."
        : null
  );

  const handleGuestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!guestInput.trim()) return;
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/auth/guest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ input: guestInput.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Could not open Guest Quick View.");
        return;
      }
      await refreshAuth();
      router.push("/");
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[calc(100dvh-4rem)] items-center justify-center bg-[#f8f9fb] dark:bg-[#0a0b0e]">
        <Loader2 className="h-5 w-5 animate-spin text-[#6b7280]" />
      </div>
    );
  }

  if (user) {
    const roleLabel = user.isGuest
      ? "Guest (Read-Only)"
      : user.isPending
        ? "Pending Host Approval"
        : user.familyRole === "head"
          ? "Family Host"
          : "Family Member";

    return (
      <div className="flex min-h-[calc(100dvh-4rem)] items-center justify-center bg-[#f8f9fb] px-4 py-16 dark:bg-[#0a0b0e]">
        <div className="w-full max-w-sm overflow-hidden rounded-2xl border border-[#e2e5ea] bg-white p-8 text-center dark:border-[#252a34] dark:bg-[#111318]">
          {user.steamAvatarUrl ? (
            <img
              src={user.steamAvatarUrl}
              alt={user.displayName}
              className="mx-auto h-14 w-14 rounded-xl border border-[#e2e5ea] object-cover dark:border-[#252a34]"
            />
          ) : (
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-[#e2e5ea] bg-[#f3f4f6] text-[#0f1115] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#f0f2f5]">
              {user.familyRole === "head" ? (
                <Crown className="h-5 w-5 text-amber-500" />
              ) : (
                <ShieldCheck className="h-5 w-5 text-emerald-500" />
              )}
            </div>
          )}
          <h1 className="mt-4 truncate font-display text-xl font-semibold tracking-tight text-[#0f1115] dark:text-[#f0f2f5]">
            {user.displayName}
          </h1>
          <p className="mt-1 truncate text-xs text-[#6b7280] dark:text-[#9aa3b2]">
            {roleLabel}
          </p>
          <div className="mt-6 flex flex-col gap-2.5">
            <Link
              href={user.isPending ? "/profile" : "/"}
              className="inline-flex h-10 items-center justify-center rounded-lg bg-[#0f1115] text-sm font-medium leading-none text-white transition hover:bg-zinc-800 dark:bg-[#f0f2f5] dark:text-[#0a0b0e] dark:hover:bg-white"
            >
              {user.isPending ? "View Profile & SteamID" : "Open Family Library"}
            </Link>
            <Link
              href="/profile"
              className="inline-flex h-10 items-center justify-center rounded-lg border border-[#e2e5ea] bg-white text-sm font-medium leading-none text-[#0f1115] transition hover:bg-[#f3f4f6] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#f0f2f5] dark:hover:bg-[#1e222b]"
            >
              Manage Profile &amp; Family
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100dvh-4rem)] bg-[#f8f9fb] lg:grid lg:grid-cols-12 dark:bg-[#0a0b0e]">
      {/* Left Column: Editorial Brand Panel */}
      <section className="relative hidden flex-col justify-between overflow-hidden border-r border-[#e2e5ea] bg-[#f3f4f6] p-12 lg:col-span-6 lg:flex xl:p-16 dark:border-[#252a34] dark:bg-[#0d0f13]">
        <MeshGradientBackdrop />

        <div className="relative z-10 flex items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#3b82f6] text-white shadow-sm shadow-blue-500/25">
            <Gamepad2 className="h-5 w-5" />
          </span>
          <span className="font-display text-base font-semibold tracking-tight text-[#0f1115] dark:text-[#f0f2f5]">
            {APP_CONFIG.APP_NAME}
          </span>
        </div>

        <div className="relative z-10 my-auto max-w-md py-12">
          <ColorSwipeHeading
            as="h1"
            accent="gradient"
            className="font-display text-4xl font-semibold leading-[1.12] tracking-tight text-[#0f1115] xl:text-[42px] dark:text-[#f0f2f5]"
          >
            Your squad&apos;s library and servers, in one place.
          </ColorSwipeHeading>
          <p className="mt-4 text-sm leading-relaxed text-[#4b5563] dark:text-[#9aa3b2]">
            Sign in with Steam in one click. No passwords to manage.
          </p>

          <div className="mt-10 divide-y divide-[#e2e5ea] border-y border-[#e2e5ea] dark:divide-[#252a34] dark:border-[#252a34]">
            {FEATURES.map((item, idx) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="flex items-start gap-3.5 py-4">
                  <span className={idx === 1 ? "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400" : "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-blue-500/25 bg-blue-500/10 text-blue-600 dark:text-blue-400"}>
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
          <span>Self-hosted &middot; Steam OpenID 2.0</span>
        </div>
      </section>

      {/* Right Column: Steam Sign In + Guest Quick View */}
      <section className="flex min-h-[calc(100dvh-4rem)] flex-col items-center justify-center px-4 py-10 sm:px-8 lg:col-span-6">
        <div className="w-full max-w-sm">
          {/* Mobile Brand Header */}
          <div className="mb-8 lg:hidden">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#3b82f6] text-white shadow-sm shadow-blue-500/25">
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

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.24, ease: "easeOut" }}
            className="overflow-hidden rounded-2xl border border-[#e2e5ea] bg-white p-6 sm:p-7 dark:border-[#252a34] dark:bg-[#111318]"
          >
            <div>
              <h2 className="font-display text-lg font-semibold tracking-tight text-[#0f1115] dark:text-[#f0f2f5]">
                {!hasHost ? "Claim Host & Get Started" : "Sign in to Squad Deck"}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#6b7280] dark:text-[#9aa3b2]">
                {!hasHost
                  ? "The first Steam account to sign in becomes the Family Host and syncs automatically."
                  : "Verify ownership securely with Steam OpenID 2.0."}
              </p>
            </div>

            {error ? (
              <div className="mt-4 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300">
                {error}
              </div>
            ) : null}

            <a
              href="/api/auth/steam/login"
              className="mt-5 inline-flex h-11 w-full items-center justify-center gap-2.5 rounded-lg bg-[#0f1115] text-sm font-medium leading-none text-white transition hover:bg-zinc-800 dark:bg-[#f0f2f5] dark:text-[#0a0b0e] dark:hover:bg-white"
            >
              <SteamGlyph className="h-4 w-4 shrink-0" />
              <span>Sign in with Steam</span>
              <ArrowRight className="h-4 w-4 opacity-75" />
            </a>

            <div className="my-5 flex items-center gap-3">
              <div className="h-px flex-1 bg-[#e2e5ea] dark:bg-[#252a34]" />
              <span className="font-mono text-[10px] font-medium uppercase tracking-wider text-[#6b7280]">
                <DecryptedText text="GUEST VIEW" trigger="both" intervalMs={35} />
              </span>
              <div className="h-px flex-1 bg-[#e2e5ea] dark:bg-[#252a34]" />
            </div>

            <form onSubmit={handleGuestSubmit} className="space-y-3">
              <div>
                <label
                  htmlFor="guest-steam-id"
                  className="mb-1.5 block text-xs font-medium text-[#4b5563] dark:text-[#9aa3b2]"
                >
                  Guest Quick View (Read-Only)
                </label>
                <input
                  id="guest-steam-id"
                  type="text"
                  required
                  value={guestInput}
                  onChange={(e) => setGuestInput(e.target.value)}
                  placeholder="SteamID64 or Steam profile URL"
                  className="h-10 w-full rounded-lg border border-[#e2e5ea] bg-[#f8f9fb] px-3 text-sm leading-none text-[#0f1115] placeholder-[#6b7280] transition focus:border-[#3b82f6] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/15 dark:border-[#252a34] dark:bg-[#0a0b0e] dark:text-[#f0f2f5] dark:focus:bg-[#111318]"
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-[#e2e5ea] bg-white text-sm font-medium leading-none text-[#0f1115] transition hover:border-[#cfd5de] hover:bg-[#f3f4f6] disabled:opacity-50 dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#f0f2f5] dark:hover:border-[#323946] dark:hover:bg-[#1e222b]"
              >
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <LogIn className="h-4 w-4" strokeWidth={1.75} />
                )}
                <span>View Library</span>
              </button>
            </form>

            <p className="mt-5 text-center text-[11px] leading-relaxed text-[#6b7280]">
              Guest View is read-only for members already added by the Host.
            </p>
          </motion.div>
        </div>
      </section>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[calc(100dvh-4rem)] items-center justify-center bg-[#f8f9fb] dark:bg-[#0a0b0e]">
          <Loader2 className="h-5 w-5 animate-spin text-[#6b7280]" />
        </div>
      }
    >
      <LoginContent />
    </Suspense>
  );
}
