"use client";

import React from "react";
import { cn } from "@/lib/utils";

interface AnimatedSvgWaveProps {
  className?: string;
  flip?: boolean;
}

/**
 * Multi-layered continuous animated SVG wave divider.
 * Uses seamless 200%-width dual-cycle cubic paths so the loop never jumps.
 */
export function AnimatedSvgWave({ className, flip = false }: AnimatedSvgWaveProps) {
  return (
    <div
      aria-hidden="true"
      style={{ contain: "layout paint style" }}
      className={cn(
        "pointer-events-none relative w-full overflow-hidden leading-none select-none",
        flip && "rotate-180",
        className
      )}
    >
      {/* Back wave (indigo mist) */}
      <div className="animate-wave-slow will-change-transform flex w-[200%]">
        <svg
          viewBox="0 0 1440 96"
          preserveAspectRatio="none"
          className="h-14 w-1/2 sm:h-20"
        >
          <path
            d="M0,48 C240,92 480,4 720,48 C960,92 1200,4 1440,48 L1440,96 L0,96 Z"
            fill="currentColor"
            className="text-indigo-500/12 dark:text-indigo-400/14"
          />
        </svg>
        <svg
          viewBox="0 0 1440 96"
          preserveAspectRatio="none"
          className="h-14 w-1/2 sm:h-20"
        >
          <path
            d="M0,48 C240,92 480,4 720,48 C960,92 1200,4 1440,48 L1440,96 L0,96 Z"
            fill="currentColor"
            className="text-indigo-500/12 dark:text-indigo-400/14"
          />
        </svg>
      </div>

      {/* Middle wave (emerald remote-play shimmer) */}
      <div className="animate-wave-medium will-change-transform absolute inset-0 flex w-[200%]">
        <svg
          viewBox="0 0 1440 96"
          preserveAspectRatio="none"
          className="h-14 w-1/2 sm:h-20"
        >
          <path
            d="M0,58 C300,12 600,90 900,46 C1140,12 1320,70 1440,58 L1440,96 L0,96 Z"
            fill="currentColor"
            className="text-emerald-500/10 dark:text-emerald-400/12"
          />
        </svg>
        <svg
          viewBox="0 0 1440 96"
          preserveAspectRatio="none"
          className="h-14 w-1/2 sm:h-20"
        >
          <path
            d="M0,58 C300,12 600,90 900,46 C1140,12 1320,70 1440,58 L1440,96 L0,96 Z"
            fill="currentColor"
            className="text-emerald-500/10 dark:text-emerald-400/12"
          />
        </svg>
      </div>

      {/* Foreground canvas seam wave */}
      <div className="animate-wave-fast will-change-transform absolute inset-0 flex w-[200%]">
        <svg
          viewBox="0 0 1440 96"
          preserveAspectRatio="none"
          className="h-14 w-1/2 sm:h-20"
        >
          <path
            d="M0,72 C360,34 720,96 1080,62 C1260,44 1360,64 1440,72 L1440,96 L0,96 Z"
            fill="var(--bg-canvas)"
          />
        </svg>
        <svg
          viewBox="0 0 1440 96"
          preserveAspectRatio="none"
          className="h-14 w-1/2 sm:h-20"
        >
          <path
            d="M0,72 C360,34 720,96 1080,62 C1260,44 1360,64 1440,72 L1440,96 L0,96 Z"
            fill="var(--bg-canvas)"
          />
        </svg>
      </div>
    </div>
  );
}
