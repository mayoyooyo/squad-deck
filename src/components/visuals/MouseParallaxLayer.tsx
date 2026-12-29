"use client";

import React, { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

interface MouseParallaxLayerProps {
  children: React.ReactNode;
  depth?: number;
  invert?: boolean;
  className?: string;
}

/**
 * Smooth lerp-interpolated mouse parallax wrapper.
 * Automatically disables motion when `prefers-reduced-motion: reduce` is active.
 */
export function MouseParallaxLayer({
  children,
  depth = 16,
  invert = false,
  className,
}: MouseParallaxLayerProps) {
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    const isCoarsePointer = window.matchMedia("(pointer: coarse)").matches;
    if (prefersReducedMotion || isCoarsePointer) return;

    const dir = invert ? -1 : 1;
    let targetX = 0;
    let targetY = 0;
    let currentX = 0;
    let currentY = 0;
    let rafId = 0;

    const tick = () => {
      const dx = targetX - currentX;
      const dy = targetY - currentY;
      currentX += dx * 0.08;
      currentY += dy * 0.08;
      el.style.transform = `translate3d(${currentX.toFixed(2)}px, ${currentY.toFixed(2)}px, 0)`;

      if (Math.abs(targetX - currentX) > 0.05 || Math.abs(targetY - currentY) > 0.05) {
        rafId = requestAnimationFrame(tick);
      } else {
        rafId = 0;
      }
    };

    const onMove = (e: MouseEvent) => {
      const nx = (e.clientX / window.innerWidth - 0.5) * 2;
      const ny = (e.clientY / window.innerHeight - 0.5) * 2;
      targetX = nx * depth * dir;
      targetY = ny * depth * 0.7 * dir;
      if (rafId === 0) {
        rafId = requestAnimationFrame(tick);
      }
    };

    window.addEventListener("mousemove", onMove, { passive: true });

    return () => {
      window.removeEventListener("mousemove", onMove);
      if (rafId !== 0) cancelAnimationFrame(rafId);
      el.style.transform = "";
    };
  }, [depth, invert]);

  return (
    <div ref={ref} className={cn("will-change-transform", className)}>
      {children}
    </div>
  );
}
