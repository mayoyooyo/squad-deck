"use client";

import React, { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

interface SpringRollNumberProps {
  value: number | string;
  className?: string;
  durationMs?: number;
  staggerMs?: number;
  formatNumber?: boolean;
}

/**
 * TypeUI-inspired Spring Roll Number:
 * Renders vertical 0-9 digit strips inside overflow-hidden columns
 * and translates each column with a spring cubic-bezier.
 */
export function SpringRollNumber({
  value,
  className,
  durationMs = 680,
  staggerMs = 36,
  formatNumber = false,
}: SpringRollNumberProps) {
  const formatted =
    typeof value === "number"
      ? formatNumber
        ? value.toLocaleString("en-US")
        : String(value)
      : value;

  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const mq =
      typeof window !== "undefined"
        ? window.matchMedia("(prefers-reduced-motion: reduce)")
        : null;
    if (mq?.matches) {
      setMounted(true);
      return;
    }
    const raf = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  const chars = formatted.split("");
  let digitIndex = 0;

  return (
    <span
      className={cn("inline-flex items-baseline tabular-nums", className)}
      aria-label={formatted}
    >
      {chars.map((char, i) => {
        const isDigit = char >= "0" && char <= "9";
        if (!isDigit) {
          return (
            <span key={`sep-${i}-${char}`} className="inline-block leading-none" aria-hidden="true">
              {char}
            </span>
          );
        }
        const target = Number(char);
        const colDelay = digitIndex * staggerMs;
        digitIndex += 1;

        return (
          <span
            key={`col-${i}`}
            aria-hidden="true"
            className="relative inline-flex h-[1em] overflow-hidden align-baseline leading-none"
          >
            <span
              className="inline-flex flex-col will-change-transform"
              style={{
                transform: `translate3d(0, -${mounted ? target * 10 : 0}%, 0)`,
                transitionProperty: "transform",
                transitionDuration: `${durationMs}ms`,
                transitionTimingFunction: "cubic-bezier(0.34, 1.56, 0.64, 1)",
                transitionDelay: `${colDelay}ms`,
              }}
            >
              {DIGITS.map((d) => (
                <span
                  key={d}
                  className="inline-flex h-[1em] items-center justify-center leading-none"
                >
                  {d}
                </span>
              ))}
            </span>
          </span>
        );
      })}
    </span>
  );
}
