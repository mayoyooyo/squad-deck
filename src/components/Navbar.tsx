"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  Compass,
  Dices,
  Gamepad2,
  Gift,
  Library,
  Moon,
  Server,
  Settings,
  Sun,
} from "lucide-react";
import { useTheme } from "@/components/ThemeProvider";
import { useI18n, type I18nKey } from "@/lib/i18n";
import { APP_CONFIG } from "@/lib/config";
import { cn } from "@/lib/utils";

const NAV_ITEMS: Array<{ href: string; labelKey: I18nKey; icon: typeof Library }> = [
  { href: "/", labelKey: "nav.library", icon: Library },
  { href: "/discover", labelKey: "nav.discover", icon: Compass },
  { href: "/free", labelKey: "nav.free", icon: Gift },
  { href: "/picker", labelKey: "nav.picker", icon: Dices },
  { href: "/status", labelKey: "nav.status", icon: Activity },
  { href: "/servers", labelKey: "nav.servers", icon: Server },
  { href: "/settings", labelKey: "nav.sync", icon: Settings },
];

export function Navbar() {
  const pathname = usePathname();
  const { theme, toggleTheme } = useTheme();
  const { lang, toggleLang, t } = useI18n();

  return (
    <header className="sticky top-0 z-50 border-b border-slate-200/70 bg-white/75 backdrop-blur-xl dark:border-slate-800/80 dark:bg-[#07090f]/75">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="group flex items-center gap-2.5 text-slate-900 dark:text-white"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-emerald-500 text-white shadow-sm shadow-indigo-500/25 transition group-hover:scale-105">
            <Gamepad2 className="h-5 w-5" />
          </span>
          <div className="flex flex-col">
            <div className="flex items-center gap-1.5">
              <span className="font-display text-base font-bold leading-tight tracking-tight">
                {APP_CONFIG.APP_NAME}
              </span>
              <span className="rounded-md border border-indigo-500/25 bg-indigo-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-indigo-600 dark:text-indigo-300">
                v{APP_CONFIG.APP_VERSION}
              </span>
            </div>
            <span className="hidden font-mono text-[10px] uppercase tracking-widest text-slate-500 dark:text-slate-400 sm:block">
              Pick · Vote · Host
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
                  "inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition sm:text-sm",
                  active
                    ? "bg-white text-indigo-600 shadow-xs dark:bg-slate-800 dark:text-indigo-300"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                )}
              >
                <Icon className="h-4 w-4" />
                <span className="hidden md:inline">{t(item.labelKey)}</span>
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={toggleLang}
            aria-label="Toggle Thai and English language"
            className="inline-flex h-9 items-center justify-center rounded-xl border border-slate-200/90 bg-white/80 px-2.5 font-mono text-xs font-bold text-slate-700 transition hover:border-indigo-400/60 hover:text-indigo-600 dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-300"
          >
            {lang === "th" ? "TH" : "EN"}
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle Dark and Light Mode"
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
