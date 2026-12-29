"use client";

import React from "react";
import { cn } from "@/lib/utils";

interface MeshGradientBackdropProps {
  className?: string;
  intensity?: "hero" | "subtle";
}

/**
 * GPU-accelerated animated mesh gradient backdrop adapting cleanly to Dark & Light mode.
 * Uses soft multi-stop radial gradients instead of costly large CSS blur() filters.
 */
export function MeshGradientBackdrop({
  className,
  intensity = "hero",
}: MeshGradientBackdropProps) {
  return (
    <div
      aria-hidden="true"
      style={{ contain: "strict" }}
      className={cn(
        "pointer-events-none absolute inset-0 overflow-hidden select-none",
        className
      )}
    >
      <div
        className={cn(
          "animate-mesh-a will-change-transform absolute -top-44 -left-40 h-[620px] w-[720px] rounded-full",
          intensity === "subtle" ? "opacity-60" : "opacity-95"
        )}
        style={{
          background:
            "radial-gradient(circle at 38% 38%, var(--mesh-1) 0%, transparent 64%)",
        }}
      />
      <div
        className={cn(
          "animate-mesh-b will-change-transform absolute -top-12 -right-40 h-[600px] w-[720px] rounded-full",
          intensity === "subtle" ? "opacity-55" : "opacity-90"
        )}
        style={{
          background:
            "radial-gradient(circle at 62% 42%, var(--mesh-2) 0%, transparent 64%)",
        }}
      />
      <div
        className={cn(
          "animate-mesh-c will-change-transform absolute -bottom-44 left-1/4 h-[560px] w-[680px] rounded-full",
          intensity === "subtle" ? "opacity-50" : "opacity-85"
        )}
        style={{
          background:
            "radial-gradient(circle at 50% 50%, var(--mesh-4) 0%, var(--mesh-3) 38%, transparent 66%)",
        }}
      />
      {/* Subtle architectural dot grain */}
      <div
        className="absolute inset-0 opacity-[0.04] dark:opacity-[0.06]"
        style={{
          backgroundImage:
            "radial-gradient(currentColor 1px, transparent 1px)",
          backgroundSize: "24px 24px",
        }}
      />
    </div>
  );
}
