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

  const navItems =
    user?.familyRole === "head"
      ? [...PUBLIC_NAV_ITEMS, { href: "/settings", label: "Settings", icon: Settings }]
      : [...PUBLIC_NAV_ITEMS];

  const activeHref =
    navItems.find((item) =>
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
  }, [measurePill, navItems.length]);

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
    ? "bg-sky-500/15 text-sky-600 border border-sky-500/25 dark:text-sky-300"
    : user?.familyRole === "head"
      ? "bg-amber-500/15 text-amber-600 border border-amber-500/25 dark:text-amber-300"
      : user?.familyRole === "member"
        ? "bg-emerald-500/15 text-emerald-600 border border-emerald-500/25 dark:text-emerald-300"
        : "bg-[#f3f4f6] text-[#4b5563] border border-[#e2e5ea] dark:bg-[#1e222b] dark:text-[#9aa3b2] dark:border-[#323946]";

  return (
    <header className="sticky top-0 z-50 border-b border-[#e2e5ea] bg-[#f8f9fb]/90 backdrop-blur-md dark:border-[#252a34] dark:bg-[#0a0b0e]/90">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="group flex min-w-0 shrink-0 items-center gap-2.5 text-[#0f1115] dark:text-[#f0f2f5]"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-blue-500 to-cyan-500 text-white shadow-sm shadow-blue-500/25 transition duration-200 group-hover:scale-105">
            <Gamepad2 className="h-5 w-5" strokeWidth={1.9} />
          </span>
          <div className="flex min-w-0 flex-col">
            <div className="flex items-center gap-1.5">
              <span className="truncate font-display text-base font-bold leading-tight tracking-tight">
                {APP_CONFIG.APP_NAME}
              </span>
              <span className="hidden h-[18px] items-center justify-center rounded-md border border-blue-500/25 bg-blue-500/10 px-1.5 font-mono text-[10px] font-semibold leading-none text-blue-600 sm:inline-flex dark:text-blue-400">
                v{APP_CONFIG.APP_VERSION}
              </span>
            </div>
            <span className="hidden truncate text-[11px] leading-tight text-[#6b7280] sm:block">
              Steam Family Library &amp; Server Deck
            </span>
          </div>
        </Link>

        <nav
          ref={navRef}
          className="relative flex items-center gap-1 rounded-xl border border-[#e2e5ea] bg-[#f3f4f6] p-1 dark:border-[#252a34] dark:bg-[#111318]"
        >
          {pill.ready ? (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-1 bottom-1 left-0 rounded-lg border border-blue-500/25 bg-white shadow-xs transition-[transform,width] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform dark:border-blue-400/25 dark:bg-[#1c2230]"
              style={{
                width: `${pill.width}px`,
                transform: `translate3d(${pill.left}px, 0, 0)`,
              }}
            />
          ) : null}
          {navItems.map((item) => {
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
                  "relative z-10 flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium leading-none transition-colors duration-150 sm:px-3",
                  active
                    ? "text-[#0f1115] dark:text-[#f0f2f5]"
                    : "text-[#4b5563] hover:text-blue-600 dark:text-[#9aa3b2] dark:hover:text-blue-400"
                )}
              >
                <Icon
                  className={cn(
                    "h-4 w-4 shrink-0 transition-colors",
                    active ? "text-blue-500 dark:text-blue-400" : ""
                  )}
                  strokeWidth={1.8}
                />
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
                  "inline-flex h-9 min-w-0 items-center gap-2 rounded-lg border px-2.5 text-xs font-medium leading-none transition",
                  pathname.startsWith("/profile")
                    ? "border-blue-500/40 bg-blue-500/10 text-[#0f1115] dark:text-[#f0f2f5]"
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
                <span className="hidden max-w-[110px] truncate leading-[1.3] sm:inline">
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
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#e2e5ea] bg-white text-[#4b5563] transition hover:border-[#cfd5de] hover:text-amber-500 dark:border-[#252a34] dark:bg-[#111318] dark:text-[#9aa3b2] dark:hover:border-[#323946] dark:hover:text-amber-400"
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
