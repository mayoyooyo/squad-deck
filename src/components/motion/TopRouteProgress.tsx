"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";

export function TopRouteProgress() {
  const pathname = usePathname();
  const [visible, setVisible] = useState(false);
  const [progress, setProgress] = useState(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const trickleRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const lastPathRef = useRef(pathname);

  const clearTimers = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    if (trickleRef.current) clearInterval(trickleRef.current);
    timerRef.current = null;
    trickleRef.current = null;
  };

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
        return;
      }
      const target = e.target as HTMLElement | null;
      const anchor = target?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;
      if (anchor.target && anchor.target !== "_self") return;
      if (anchor.hasAttribute("download")) return;
      const rawHref = anchor.getAttribute("href") || "";
      if (!rawHref.startsWith("/") || rawHref.startsWith("//") || rawHref.startsWith("/api/")) {
        return;
      }
      const nextPath = rawHref.split("?")[0].split("#")[0];
      if (nextPath === window.location.pathname) return;

      clearTimers();
      setVisible(true);
      setProgress(18);
      trickleRef.current = setInterval(() => {
        setProgress((p) => (p >= 86 ? p : p + Math.max(2, (88 - p) * 0.14)));
      }, 140);
      // Safety auto-finish if navigation cancels
      timerRef.current = setTimeout(() => {
        clearTimers();
        setProgress(100);
        timerRef.current = setTimeout(() => {
          setVisible(false);
          setProgress(0);
        }, 180);
      }, 8000);
    };

    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      clearTimers();
    };
  }, []);

  useEffect(() => {
    if (lastPathRef.current === pathname) return;
    lastPathRef.current = pathname;
    if (!visible) return;
    clearTimers();
    setProgress(100);
    timerRef.current = setTimeout(() => {
      setVisible(false);
      setProgress(0);
    }, 180);
  }, [pathname, visible]);

  if (!visible) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-[100] h-[2px] bg-transparent"
    >
      <div
        className="h-full bg-[#3b82f6] transition-[width,opacity] duration-150 ease-out"
        style={{
          width: `${Math.min(100, Math.max(0, progress))}%`,
          opacity: progress >= 100 ? 0.85 : 1,
        }}
      />
    </div>
  );
}
