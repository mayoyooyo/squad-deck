"use client";

import React from "react";
import { cn } from "@/lib/utils";

interface MeshGradientBackdropProps {
  className?: string;
  intensity?: "hero" | "subtle";
}

/**
 * Quiet matte backdrop with a subtle monochrome hairline dot grid.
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
            "linear-gradient(to bottom, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.35) 55%, transparent 100%)",
          WebkitMaskImage:
            "linear-gradient(to bottom, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.35) 55%, transparent 100%)",
        }}
      />
    </div>
  );
}
