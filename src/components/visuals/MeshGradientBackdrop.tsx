"use client";

import React from "react";
import { cn } from "@/lib/utils";

interface MeshGradientBackdropProps {
  className?: string;
  intensity?: "hero" | "subtle";
}

/**
 * Subtle spotlight dot grid with slow GPU-only Steam Cobalt & Crisp Amber aurora accents.
 */
export function MeshGradientBackdrop({
  className,
  intensity = "hero",
}: MeshGradientBackdropProps) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute inset-0 overflow-hidden select-none",
        className
      )}
    >
      {/* Top-left Steam Cobalt aurora */}
      <div
        className={cn(
          "aurora-layer absolute -top-36 -left-32 h-[460px] w-[560px] rounded-full",
          intensity === "subtle" ? "opacity-[0.09]" : "opacity-[0.14]"
        )}
        style={{
          background:
            "radial-gradient(closest-side, #3b82f6 0%, rgba(59,130,246,0.28) 45%, transparent 100%)",
        }}
      />
      {/* Bottom-right Crisp Amber aurora */}
      <div
        className={cn(
          "aurora-layer absolute -right-32 -bottom-40 h-[420px] w-[520px] rounded-full",
          intensity === "subtle" ? "opacity-[0.04]" : "opacity-[0.07]"
        )}
        style={{
          background:
            "radial-gradient(closest-side, #f59e0b 0%, rgba(245,158,11,0.22) 45%, transparent 100%)",
          animationDelay: "-11s",
        }}
      />
      {/* Monochrome hairline dot grid */}
      <div
        className={cn(
          "absolute inset-0",
          intensity === "subtle" ? "opacity-20" : "opacity-30"
        )}
        style={{
          backgroundImage:
            "radial-gradient(circle, var(--border-strong) 1px, transparent 1px)",
          backgroundSize: "24px 24px",
          maskImage:
            "linear-gradient(to bottom, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.35) 60%, transparent 100%)",
          WebkitMaskImage:
            "linear-gradient(to bottom, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.35) 60%, transparent 100%)",
        }}
      />
    </div>
  );
}
