"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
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
  Sun,
  User as UserIcon,
} from "lucide-react";
import { useTheme } from "@/components/ThemeProvider";
import { useAuth } from "@/components/AuthProvider";
import { DecryptedText } from "@/components/motion/DecryptedText";
import { APP_CONFIG } from "@/lib/config";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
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

  const navRef = useRef<HTMLElement | null>(null);
  const itemRefs = useRef<Record<string, HTMLAnchorElement | null>>({});
  const [pill, setPill] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false,
  });

  const handleLogout = async () => {
    await logout();
    router.refresh();
  };

  const activeHref =
    NAV_ITEMS.find((item) =>
      item.href === "/"
        ? pathname === "/" || pathname.startsWith("/games/")
        : pathname.startsWith(item.href)
    )?.href ?? null;

  const measurePill = useCallback(() => {
    if (!activeHref || !navRef.current) {
      setPill((p) => (p.ready ? { ...p, ready: false } : p));
      return;
    }
    const el = itemRefs.current[activeHref];
    if (!el) return;
    setPill({
      left: el.offsetLeft,
      width: el.offsetWidth,
      ready: true,
    });
  }, [activeHref]);

  useLayoutEffect(() => {
    measurePill();
  }, [measurePill]);

  useEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const ro = new ResizeObserver(() => measurePill());
    ro.observe(nav);
    window.addEventListener("resize", measurePill);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measurePill);
    };
  }, [measurePill]);

  const roleBadgeLabel = user?.isGuest
    ? "GUEST"
    : user?.isPending
      ? "PENDING"
      : user?.familyRole === "head"
        ? "HOST"
        : user?.familyRole === "member"
          ? "MEMBER"
          : "PENDING";

  const roleBadgeClass = user?.isGuest
    ? "bg-sky-500/15 text-sky-600 border border-sky-500/30 dark:text-sky-300"
    : user?.familyRole === "head"
      ? "bg-amber-500/15 text-amber-600 border border-amber-500/30 dark:text-amber-300"
      : user?.familyRole === "member"
        ? "bg-emerald-500/15 text-emerald-600 border border-emerald-500/30 dark:text-emerald-300"
        : "bg-[#f3f4f6] text-[#4b5563] border border-[#e2e5ea] dark:bg-[#1e222b] dark:text-[#9aa3b2] dark:border-[#323946]";

  return (
    <header className="sticky top-0 z-50 flex h-16 items-center px-3 sm:px-5 lg:px-8">
      <div className="mx-auto flex h-12 w-full max-w-7xl items-center justify-between gap-2 rounded-2xl border border-[#e2e5ea]/90 bg-white/80 px-2.5 shadow-[0_8px_30px_rgb(15,17,21,0.06)] backdrop-blur-xl transition-colors sm:gap-3 sm:px-3 dark:border-[#252a34]/90 dark:bg-[#0e1015]/80 dark:shadow-[0_10px_34px_rgb(0,0,0,0.42)]">
        {/* Brand */}
        <Link
          href="/"
          className="group flex min-w-0 shrink-0 items-center gap-2 pl-0.5 text-[#0f1115] dark:text-[#f0f2f5]"
        >
          <span className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 via-blue-500 to-cyan-400 text-white shadow-sm shadow-blue-500/30 transition-transform duration-200 group-hover:scale-105 group-hover:-rotate-3">
            <Gamepad2 className="h-[18px] w-[18px]" strokeWidth={2} />
          </span>
          <div className="flex min-w-0 items-center gap-2">
            <span className="truncate font-display text-[15px] font-bold leading-none tracking-tight">
              {APP_CONFIG.APP_NAME}
            </span>
            <span className="hidden h-[18px] items-center justify-center rounded-md border border-blue-500/25 bg-blue-500/10 px-1.5 font-mono text-[10px] font-semibold leading-none text-blue-600 sm:inline-flex dark:text-blue-400">
              <DecryptedText
                text={`v${APP_CONFIG.APP_VERSION}`}
                trigger="hover"
                intervalMs={35}
              />
            </span>
          </div>
        </Link>

        {/* Floating Dock Navigation */}
        <nav
          ref={navRef}
          aria-label="Primary navigation"
          className="relative flex min-w-0 items-center gap-0.5 overflow-x-auto rounded-xl border border-[#e2e5ea]/80 bg-[#f3f4f6]/80 p-1 [scrollbar-width:none] sm:gap-1 dark:border-[#222732] dark:bg-[#151821]/85"
        >
          {pill.ready ? (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-1 bottom-1 left-0 rounded-lg border border-blue-500/25 bg-white shadow-sm shadow-blue-500/10 transition-[transform,width] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform dark:border-blue-400/25 dark:bg-[#1f2430] dark:shadow-black/30"
              style={{
                width: `${pill.width}px`,
                transform: `translate3d(${pill.left}px, 0, 0)`,
              }}
            />
          ) : null}
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeHref === item.href;
            return (
              <Link
                key={item.href}
                ref={(el) => {
                  itemRefs.current[item.href] = el;
                }}
                href={item.href}
                prefetch
                className={cn(
                  "group/nav relative z-10 flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium leading-none transition-colors duration-150 sm:px-3",
                  active
                    ? "text-[#0f1115] dark:text-[#f0f2f5]"
                    : "text-[#4b5563] hover:text-blue-600 dark:text-[#9aa3b2] dark:hover:text-blue-400"
                )}
              >
                <Icon
                  className={cn(
                    "h-3.5 w-3.5 shrink-0 transition-all duration-150 group-hover/nav:scale-110",
                    active ? "text-blue-500 dark:text-blue-400" : ""
                  )}
                  strokeWidth={active ? 2.1 : 1.8}
                />
                <span className="hidden lg:inline">{item.label}</span>
                {active ? (
                  <span
                    aria-hidden="true"
                    className="hidden h-1 w-1 rounded-full bg-blue-500 shadow-[0_0_6px_#3b82f6] lg:inline-block"
                  />
                ) : null}
              </Link>
            );
          })}
        </nav>

        {/* Trailing Controls */}
        <div className="flex shrink-0 items-center gap-1.5">
          {!loading && user ? (
            <>
              <Link
                href="/profile"
                className={cn(
                  "inline-flex h-8 min-w-0 items-center gap-2 rounded-xl border px-2 text-xs font-medium leading-none transition-all duration-150 sm:px-2.5",
                  pathname.startsWith("/profile")
                    ? "border-blue-500/40 bg-blue-500/10 text-[#0f1115] shadow-sm shadow-blue-500/10 dark:text-[#f0f2f5]"
                    : "border-[#e2e5ea] bg-[#f8f9fb] text-[#4b5563] hover:border-[#cfd5de] hover:bg-white hover:text-[#0f1115] dark:border-[#252a34] dark:bg-[#151821] dark:text-[#9aa3b2] dark:hover:border-[#323946] dark:hover:text-[#f0f2f5]"
                )}
              >
                {user.steamAvatarUrl ? (
                  <img
                    src={user.steamAvatarUrl}
                    alt={user.displayName}
                    className="h-5 w-5 shrink-0 rounded-md object-cover ring-1 ring-black/10 dark:ring-white/10"
                  />
                ) : user.familyRole === "head" ? (
                  <Crown className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                ) : (
                  <UserIcon className="h-3.5 w-3.5 shrink-0" />
                )}
                <span className="hidden max-w-[108px] truncate leading-[1.3] sm:inline">
                  {user.displayName}
                </span>
                <span
                  className={cn(
                    "hidden h-[18px] shrink-0 items-center justify-center rounded px-1.5 font-mono text-[9px] font-semibold leading-none uppercase sm:inline-flex",
                    roleBadgeClass
                  )}
                >
                  {roleBadgeLabel}
                </span>
              </Link>
              <div className="flex items-center rounded-xl border border-[#e2e5ea] bg-[#f8f9fb] p-0.5 dark:border-[#252a34] dark:bg-[#151821]">
                <button
                  type="button"
                  onClick={toggleTheme}
                  aria-label="Toggle dark and light mode"
                  title="Toggle theme"
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#4b5563] transition hover:bg-white hover:text-amber-500 dark:text-[#9aa3b2] dark:hover:bg-[#1f2430] dark:hover:text-amber-400"
                >
                  {theme === "dark" ? (
                    <Sun className="h-3.5 w-3.5" strokeWidth={1.9} />
                  ) : (
                    <Moon className="h-3.5 w-3.5" strokeWidth={1.9} />
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  title="Sign out"
                  aria-label="Sign out"
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#4b5563] transition hover:bg-white hover:text-rose-600 dark:text-[#9aa3b2] dark:hover:bg-[#1f2430] dark:hover:text-rose-400"
                >
                  <LogOut className="h-3.5 w-3.5" strokeWidth={1.9} />
                </button>
              </div>
            </>
          ) : (
            <div className="flex items-center gap-1.5">
              {!loading ? (
                <Link
                  href="/login"
                  className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-xl bg-[#3b82f6] px-3 text-xs font-semibold leading-none text-white shadow-sm shadow-blue-500/25 transition hover:bg-[#2563eb] active:scale-[0.98]"
                >
                  <LogIn className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
                  <span className="hidden sm:inline">Sign In</span>
                </Link>
              ) : null}
              <button
                type="button"
                onClick={toggleTheme}
                aria-label="Toggle dark and light mode"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#e2e5ea] bg-[#f8f9fb] text-[#4b5563] transition hover:border-[#cfd5de] hover:text-amber-500 dark:border-[#252a34] dark:bg-[#151821] dark:text-[#9aa3b2] dark:hover:border-[#323946] dark:hover:text-amber-400"
              >
                {theme === "dark" ? (
                  <Sun className="h-3.5 w-3.5" strokeWidth={1.9} />
                ) : (
                  <Moon className="h-3.5 w-3.5" strokeWidth={1.9} />
                )}
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
