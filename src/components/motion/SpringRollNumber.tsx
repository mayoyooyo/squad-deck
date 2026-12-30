"use client";

import React, { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
const ROW_H_EM = 1.15;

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
  durationMs = 700,
  staggerMs = 40,
  formatNumber = false,
}: SpringRollNumberProps) {
  const formatted =
    typeof value === "number"
      ? formatNumber
        ? value.toLocaleString("en-US")
        : String(value)
      : value;

  const [ready, setReady] = useState(false);

  useEffect(() => {
    const mq =
      typeof window !== "undefined"
        ? window.matchMedia("(prefers-reduced-motion: reduce)")
        : null;
    if (mq?.matches) {
      setReady(true);
      return;
    }
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => setReady(true));
    });
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  }, []);

  const chars = formatted.split("");
  let digitIndex = 0;

  return (
    <span
      className={cn("inline-flex items-center tabular-nums", className)}
      aria-label={formatted}
    >
      {chars.map((char, i) => {
        const isDigit = char >= "0" && char <= "9";
        if (!isDigit) {
          return (
            <span
              key={`sep-${i}-${char}`}
              className="inline-flex items-center justify-center leading-none"
              style={{ height: `${ROW_H_EM}em` }}
              aria-hidden="true"
            >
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
            className="relative inline-block overflow-hidden align-middle leading-none"
            style={{ height: `${ROW_H_EM}em` }}
          >
            <span
              className="block will-change-transform"
              style={{
                height: `${ROW_H_EM * 10}em`,
                transform: `translate3d(0, -${ready ? target * ROW_H_EM : 0}em, 0)`,
                transitionProperty: "transform",
                transitionDuration: `${durationMs}ms`,
                transitionTimingFunction: "cubic-bezier(0.34, 1.56, 0.64, 1)",
                transitionDelay: `${colDelay}ms`,
              }}
            >
              {DIGITS.map((d) => (
                <span
                  key={d}
                  className="flex items-center justify-center leading-none"
                  style={{ height: `${ROW_H_EM}em` }}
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
