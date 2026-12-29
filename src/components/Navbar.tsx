"use client";

import React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  Activity,
  Compass,
  Crown,
  Gamepad2,
  Gift,
  Library,
  LogIn,
  LogOut,
  Moon,
  Server,
  Settings,
  Sun,
  User as UserIcon,
} from "lucide-react";
import { useTheme } from "@/components/ThemeProvider";
import { useAuth } from "@/components/AuthProvider";
import { APP_CONFIG } from "@/lib/config";
import { cn } from "@/lib/utils";

const PUBLIC_NAV_ITEMS = [
  { href: "/", label: "Library", icon: Library },
  { href: "/discover", label: "Discover", icon: Compass },
  { href: "/free", label: "Free", icon: Gift },
  { href: "/status", label: "Status", icon: Activity },
  { href: "/servers", label: "Servers", icon: Server },
] as const;

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const { user, loading, logout } = useAuth();

  const handleLogout = async () => {
    await logout();
    router.refresh();
  };

  const navItems =
    user?.familyRole === "head"
      ? [...PUBLIC_NAV_ITEMS, { href: "/settings", label: "Settings", icon: Settings }]
      : [...PUBLIC_NAV_ITEMS];

  const roleBadgeLabel = user?.isGuest
    ? "GUEST"
    : user?.isPending
      ? "PENDING"
      : user?.familyRole === "head"
        ? "HOST"
        : "MEMBER";

  const roleBadgeClass = user?.isGuest
    ? "border border-[#e2e5ea] bg-[#f3f4f6] text-[#6b7280] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2]"
    : user?.isPending
      ? "border border-amber-500/25 bg-amber-500/15 text-amber-600 dark:text-amber-400"
      : user?.familyRole === "head"
        ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
        : "bg-[#e2e5ea] text-[#4b5563] dark:bg-[#252a34] dark:text-[#9aa3b2]";

  return (
    <header className="sticky top-0 z-50 border-b border-[#e2e5ea] bg-[#f8f9fb]/92 backdrop-blur-md dark:border-[#252a34] dark:bg-[#0a0b0e]/92">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="group flex min-w-0 shrink-0 items-center gap-2.5 text-[#0f1115] dark:text-[#f0f2f5]"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#3b82f6] text-white shadow-sm shadow-blue-500/25 transition group-hover:bg-[#2563eb]">
            <Gamepad2 className="h-5 w-5" />
          </span>
          <div className="flex min-w-0 flex-col">
            <div className="flex items-center gap-1.5">
              <span className="truncate font-display text-base font-semibold leading-tight tracking-tight">
                {APP_CONFIG.APP_NAME}
              </span>
              <span className="hidden shrink-0 rounded-md border border-[#e2e5ea] bg-[#f3f4f6] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#6b7280] sm:inline dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2]">
                v{APP_CONFIG.APP_VERSION}
              </span>
            </div>
            <span className="hidden truncate text-[11px] leading-tight text-[#6b7280] sm:block dark:text-[#9aa3b2]">
              Steam Family Library &amp; Server Deck
            </span>
          </div>
        </Link>

        <nav className="flex min-w-0 items-center gap-0.5 overflow-x-auto rounded-xl border border-[#e2e5ea] bg-[#f3f4f6] p-1 dark:border-[#252a34] dark:bg-[#111318]">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/"
                ? pathname === "/" || pathname.startsWith("/games/")
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "relative flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium leading-none transition sm:px-3",
                  active
                    ? "text-[#0f1115] dark:text-[#f0f2f5]"
                    : "text-[#4b5563] hover:text-blue-600 dark:text-[#9aa3b2] dark:hover:text-blue-400"
                )}
              >
                {active ? (
                  <motion.span
                    layoutId="navbar-active-pill"
                    transition={{ type: "spring", stiffness: 460, damping: 34 }}
                    className="absolute inset-0 rounded-lg border border-[#e2e5ea]/80 bg-white shadow-xs dark:border-[#323946]/70 dark:bg-[#1e222b]"
                  />
                ) : null}
                <Icon className="relative z-10 h-4 w-4 shrink-0" strokeWidth={1.75} />
                <span className="relative z-10 hidden lg:inline">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-1.5">
          {!loading && user ? (
            <div className="flex items-center gap-1.5">
              <Link
                href="/profile"
                className={cn(
                  "inline-flex h-9 min-w-0 items-center gap-2 rounded-lg border px-2.5 text-xs font-medium leading-none transition",
                  pathname.startsWith("/profile")
                    ? "border-[#cfd5de] bg-[#f3f4f6] text-[#0f1115] dark:border-[#323946] dark:bg-[#1e222b] dark:text-[#f0f2f5]"
                    : "border-[#e2e5ea] bg-white text-[#4b5563] hover:border-[#cfd5de] hover:text-[#0f1115] dark:border-[#252a34] dark:bg-[#111318] dark:text-[#9aa3b2] dark:hover:border-[#323946] dark:hover:text-[#f0f2f5]"
                )}
              >
                {user.steamAvatarUrl ? (
                  <img
                    src={user.steamAvatarUrl}
                    alt={user.displayName}
                    className="h-5 w-5 shrink-0 rounded object-cover"
                  />
                ) : user.familyRole === "head" ? (
                  <Crown className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                ) : (
                  <UserIcon className="h-3.5 w-3.5 shrink-0" />
                )}
                <span className="hidden max-w-[110px] truncate sm:inline">
                  {user.displayName}
                </span>
                <span
                  className={cn(
                    "hidden shrink-0 rounded px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase sm:inline",
                    roleBadgeClass
                  )}
                >
                  {roleBadgeLabel}
                </span>
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                title="Sign out"
                aria-label="Sign out"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#e2e5ea] bg-white text-[#4b5563] transition hover:border-rose-400/60 hover:text-rose-600 dark:border-[#252a34] dark:bg-[#111318] dark:text-[#9aa3b2] dark:hover:border-rose-500/40 dark:hover:text-rose-400"
              >
                <LogOut className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>
          ) : !loading ? (
            <Link
              href="/login"
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-[#3b82f6] px-3 text-xs font-medium leading-none text-white shadow-sm shadow-blue-500/20 transition hover:bg-[#2563eb]"
            >
              <LogIn className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
              <span className="hidden sm:inline">Sign In</span>
            </Link>
          ) : null}

          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle dark and light mode"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#e2e5ea] bg-white text-[#4b5563] transition hover:border-[#cfd5de] hover:text-[#0f1115] dark:border-[#252a34] dark:bg-[#111318] dark:text-[#9aa3b2] dark:hover:border-[#323946] dark:hover:text-[#f0f2f5]"
          >
            {theme === "dark" ? (
              <Sun className="h-4 w-4" strokeWidth={1.75} />
            ) : (
              <Moon className="h-4 w-4" strokeWidth={1.75} />
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
