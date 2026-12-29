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
import { useI18n, type I18nKey } from "@/lib/i18n";
import { APP_CONFIG } from "@/lib/config";
import { cn } from "@/lib/utils";

const NAV_ITEMS: Array<{ href: string; labelKey: I18nKey; icon: typeof Library }> = [
  { href: "/", labelKey: "nav.library", icon: Library },
  { href: "/discover", labelKey: "nav.discover", icon: Compass },
  { href: "/free", labelKey: "nav.free", icon: Gift },
  { href: "/status", labelKey: "nav.status", icon: Activity },
  { href: "/servers", labelKey: "nav.servers", icon: Server },
  { href: "/settings", labelKey: "nav.sync", icon: Settings },
];

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const { user, loading, logout } = useAuth();
  const { lang, toggleLang, t } = useI18n();
  const isTh = lang === "th";

  const handleLogout = async () => {
    await logout();
    router.refresh();
  };

  const roleBadgeLabel =
    user?.familyRole === "head"
      ? isTh
        ? "HEAD"
        : "HEAD"
      : user?.familyRole === "member"
        ? isTh
          ? "MEMBER"
          : "MEMBER"
        : isTh
          ? "ไม่มีบ้าน"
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
          className="group flex shrink-0 items-center gap-2.5 text-slate-900 dark:text-white"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-emerald-500 text-white shadow-sm shadow-indigo-500/25 transition group-hover:scale-105">
            <Gamepad2 className="h-5 w-5" />
          </span>
          <div className="flex flex-col">
            <div className="flex items-center gap-1.5">
              <span className="font-display text-base font-bold leading-tight tracking-tight">
                {APP_CONFIG.APP_NAME}
              </span>
              <span className="hidden rounded-md bg-indigo-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-indigo-600 sm:inline dark:bg-indigo-400/15 dark:text-indigo-300">
                v{APP_CONFIG.APP_VERSION}
              </span>
            </div>
            <span className="hidden text-[11px] leading-tight text-slate-500 sm:block dark:text-slate-400">
              {isTh ? "คลังเกมครอบครัว Steam & เซิร์ฟเวอร์" : "Steam Family Library & Server Deck"}
            </span>
          </div>
        </Link>

        <nav className="flex items-center gap-1 rounded-2xl border border-slate-200/80 bg-slate-100/70 p-1 dark:border-slate-800 dark:bg-slate-900/70">
          {NAV_ITEMS.map((item) => {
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
                  "flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-sm font-medium transition sm:px-3",
                  active
                    ? "bg-white text-indigo-600 shadow-xs dark:bg-slate-800 dark:text-indigo-300"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                )}
              >
                <Icon className="h-4 w-4" />
                <span className="hidden lg:inline">{t(item.labelKey)}</span>
              </Link>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-1.5">
          {!loading && user ? (
            <div className="flex items-center gap-1">
              <Link
                href="/profile"
                className={cn(
                  "inline-flex h-9 items-center gap-2 rounded-xl border px-2.5 text-xs font-semibold transition",
                  pathname.startsWith("/profile")
                    ? "border-indigo-500/60 bg-indigo-500/10 text-indigo-600 dark:text-indigo-300"
                    : "border-slate-200/90 bg-white/80 text-slate-700 hover:border-indigo-400/60 dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-200"
                )}
              >
                {user.steamAvatarUrl ? (
                  <img
                    src={user.steamAvatarUrl}
                    alt={user.displayName}
                    className="h-5 w-5 rounded-md object-cover"
                  />
                ) : user.familyRole === "head" ? (
                  <Crown className="h-3.5 w-3.5 text-amber-500" />
                ) : (
                  <UserIcon className="h-3.5 w-3.5" />
                )}
                <span className="hidden max-w-[100px] truncate sm:inline">
                  {user.displayName}
                </span>
                <span
                  className={cn(
                    "hidden rounded px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase sm:inline",
                    roleBadgeClass
                  )}
                >
                  {roleBadgeLabel}
                </span>
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                title={isTh ? "ออกจากระบบ" : "Sign out"}
                aria-label={isTh ? "ออกจากระบบ" : "Sign out"}
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200/90 bg-white/80 text-slate-600 transition hover:border-rose-400/60 hover:text-rose-500 dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-400 dark:hover:text-rose-400"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : !loading ? (
            <Link
              href="/login"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white/80 px-3 text-xs font-semibold text-slate-700 transition hover:border-indigo-400/60 hover:text-indigo-600 dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-200"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t("nav.login")}</span>
            </Link>
          ) : null}

          <button
            type="button"
            onClick={toggleLang}
            aria-label={isTh ? "สลับภาษาไทยและอังกฤษ" : "Toggle Thai and English language"}
            className="inline-flex h-9 items-center justify-center rounded-xl border border-slate-200/90 bg-white/80 px-2.5 font-mono text-xs font-bold text-slate-700 transition hover:border-indigo-400/60 hover:text-indigo-600 dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-300"
          >
            {lang === "th" ? "TH" : "EN"}
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isTh ? "สลับโหมดสว่างและมืด" : "Toggle Dark and Light Mode"}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200/90 bg-white/80 text-slate-700 transition hover:border-indigo-400/60 hover:text-indigo-600 dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-300 dark:hover:text-amber-300"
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
