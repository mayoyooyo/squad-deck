"use client";

import React from "react";
import { cn } from "@/lib/utils";

type HeadingTag = "h1" | "h2" | "h3" | "span";

interface ColorSwipeHeadingProps {
  as?: HeadingTag;
  accent?: "cobalt" | "amber" | "gradient";
  delayMs?: number;
  durationMs?: number;
  className?: string;
  children: React.ReactNode;
}

const ACCENT_CLASSES: Record<NonNullable<ColorSwipeHeadingProps["accent"]>, string> = {
  cobalt: "bg-[#3b82f6]",
  amber: "bg-[#f59e0b]",
  gradient: "bg-gradient-to-r from-[#3b82f6] via-cyan-400 to-[#f59e0b]",
};

/**
 * MotionKit-inspired Color Swipe Heading:
 * Expands a solid accent block across the text (scaleX 0->1 from left),
 * reveals the text at 50%, then collapses scaleX 1->0 to the right.
 */
export function ColorSwipeHeading({
  as: Tag = "h1",
  accent = "cobalt",
  delayMs = 40,
  durationMs = 720,
  className,
  children,
}: ColorSwipeHeadingProps) {
  const vars = {
    "--swipe-duration": `${durationMs}ms`,
    "--swipe-delay": `${delayMs}ms`,
  } as React.CSSProperties;

  return (
    <Tag className={cn(className)}>
      <span className="swipe-heading-wrap relative inline-block overflow-hidden align-top" style={vars}>
        <span className="swipe-heading-text inline-block">{children}</span>
        <span
          aria-hidden="true"
          className={cn(
            "swipe-heading-block pointer-events-none absolute inset-0 rounded-[3px]",
            ACCENT_CLASSES[accent]
          )}
        />
      </span>
    </Tag>
  );
}
