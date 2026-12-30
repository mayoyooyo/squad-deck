"use client";

import React, { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
const ROW_H_EM = 1.15;

interface DigitColumnProps {
  target: number;
  durationMs: number;
  delayMs: number;
}

function DigitColumn({ target, durationMs, delayMs }: DigitColumnProps) {
  const [displayed, setDisplayed] = useState(0);

  useEffect(() => {
    const mq =
      typeof window !== "undefined"
        ? window.matchMedia("(prefers-reduced-motion: reduce)")
        : null;
    if (mq?.matches) {
      setDisplayed(target);
      return;
    }
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => setDisplayed(target));
    });
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  }, [target]);

  return (
    <span
      aria-hidden="true"
      className="relative inline-block overflow-hidden align-middle leading-none"
      style={{ height: `${ROW_H_EM}em` }}
    >
      <span
        className="block will-change-transform"
        style={{
          height: `${ROW_H_EM * 10}em`,
          transform: `translate3d(0, -${displayed * ROW_H_EM}em, 0)`,
          transitionProperty: "transform",
          transitionDuration: `${durationMs}ms`,
          transitionTimingFunction: "cubic-bezier(0.34, 1.56, 0.64, 1)",
          transitionDelay: `${delayMs}ms`,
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
}

interface SpringRollNumberProps {
  value: number | string;
  className?: string;
  durationMs?: number;
  staggerMs?: number;
  formatNumber?: boolean;
}

/**
 * TypeUI-inspired Spring Roll Number:
 * Each digit column manages its own 0-9 strip so newly added digits
 * (e.g. when data loads from 0 -> 1,251) always roll smoothly from 0 to target.
 */
export function SpringRollNumber({
  value,
  className,
  durationMs = 700,
  staggerMs = 45,
  formatNumber = false,
}: SpringRollNumberProps) {
  const formatted =
    typeof value === "number"
      ? formatNumber
        ? value.toLocaleString("en-US")
        : String(value)
      : value;

  const chars = formatted.split("");
  const totalDigits = chars.filter((c) => c >= "0" && c <= "9").length;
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
        // Key by place index from right so digits keep stable identity across changes
        const placeFromRight = totalDigits - 1 - digitIndex;
        const colDelay = digitIndex * staggerMs;
        digitIndex += 1;

        return (
          <DigitColumn
            key={`place-${placeFromRight}`}
            target={target}
            durationMs={durationMs}
            delayMs={colDelay}
          />
        );
      })}
    </span>
  );
}
