"use client";

import React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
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

  const navItems = user
    ? [...PUBLIC_NAV_ITEMS, { href: "/settings", label: "Settings", icon: Settings }]
    : [...PUBLIC_NAV_ITEMS];

  const roleBadgeLabel =
    user?.familyRole === "head"
      ? "HEAD"
      : user?.familyRole === "member"
        ? "MEMBER"
        : "NO FAMILY";

  const roleBadgeClass =
    user?.familyRole === "head"
      ? "bg-amber-500/15 text-amber-600 dark:text-amber-300"
      : user?.familyRole === "member"
        ? "bg-indigo-500/15 text-indigo-600 dark:text-indigo-300"
        : "bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400";

  return (
    <header className="sticky top-0 z-50 border-b border-slate-200/70 bg-white/75 backdrop-blur-xl dark:border-slate-800/80 dark:bg-[#07090f]/75">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="group flex min-w-0 shrink-0 items-center gap-2.5 text-slate-900 dark:text-white"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-emerald-500 text-white shadow-sm shadow-indigo-500/25 transition group-hover:scale-105">
            <Gamepad2 className="h-5 w-5" />
          </span>
          <div className="flex min-w-0 flex-col">
            <div className="flex items-center gap-1.5">
              <span className="truncate font-display text-base font-bold leading-tight tracking-tight">
                {APP_CONFIG.APP_NAME}
              </span>
              <span className="hidden shrink-0 rounded-md bg-indigo-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-indigo-600 sm:inline dark:bg-indigo-400/15 dark:text-indigo-300">
                v{APP_CONFIG.APP_VERSION}
              </span>
            </div>
            <span className="hidden truncate text-[11px] leading-tight text-slate-500 sm:block dark:text-slate-400">
              Steam Family Library &amp; Server Deck
            </span>
          </div>
        </Link>

        <nav className="flex min-w-0 items-center gap-1 overflow-x-auto rounded-2xl border border-slate-200/80 bg-slate-100/70 p-1 dark:border-slate-800 dark:bg-slate-900/70">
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
                  "flex h-9 shrink-0 items-center gap-1.5 rounded-xl px-2.5 text-sm font-medium leading-none transition sm:px-3",
                  active
                    ? "bg-white text-indigo-600 shadow-xs dark:bg-slate-800 dark:text-indigo-300"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="hidden lg:inline">{item.label}</span>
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
                  "inline-flex h-9 min-w-0 items-center gap-2 rounded-xl border px-2.5 text-xs font-semibold leading-none transition",
                  pathname.startsWith("/profile")
                    ? "border-indigo-500/60 bg-indigo-500/10 text-indigo-600 dark:text-indigo-300"
                    : "border-slate-200/90 bg-white/80 text-slate-700 hover:border-indigo-400/60 dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-200"
                )}
              >
                {user.steamAvatarUrl ? (
                  <img
                    src={user.steamAvatarUrl}
                    alt={user.displayName}
                    className="h-5 w-5 shrink-0 rounded-md object-cover"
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
                    "hidden shrink-0 rounded px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase sm:inline",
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
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200/90 bg-white/80 text-slate-600 transition hover:border-rose-400/60 hover:text-rose-500 dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-400 dark:hover:text-rose-400"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : !loading ? (
            <Link
              href="/login"
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white/80 px-3 text-xs font-semibold leading-none text-slate-700 transition hover:border-indigo-400/60 hover:text-indigo-600 dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-200"
            >
              <LogIn className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline">Sign In</span>
            </Link>
          ) : null}

          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle dark and light mode"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200/90 bg-white/80 text-slate-700 transition hover:border-indigo-400/60 hover:text-indigo-600 dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-300 dark:hover:text-amber-300"
          >
            {theme === "dark" ? (
              <Sun className="h-4 w-4" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
