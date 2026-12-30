"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

const DEFAULT_GLYPHS = "!<>-_\\/[]{}—=+*^?#ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

interface DecryptedTextProps {
  text: string;
  className?: string;
  intervalMs?: number;
  iterationsPerChar?: number;
  trigger?: "mount" | "hover" | "both";
  glyphs?: string;
}

/**
 * React Bits-inspired Decrypted Text:
 * Cycles unrevealed ASCII characters through random glyphs every 35ms
 * while progressively locking left-to-right.
 */
export function DecryptedText({
  text,
  className,
  intervalMs = 35,
  iterationsPerChar = 2,
  trigger = "both",
  glyphs = DEFAULT_GLYPHS,
}: DecryptedTextProps) {
  const [display, setDisplay] = useState(text);
  const timerRef = useRef<number | null>(null);
  const runningRef = useRef(false);

  const stop = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    runningRef.current = false;
  }, []);

  const scramble = useCallback(() => {
    if (typeof window === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setDisplay(text);
      return;
    }
    if (runningRef.current) return;
    runningRef.current = true;

    let frame = 0;
    const totalChars = text.length;
    const step = 1 / Math.max(1, iterationsPerChar);

    timerRef.current = window.setInterval(() => {
      const lockedCount = Math.floor(frame * step);
      let next = "";
      for (let i = 0; i < totalChars; i++) {
        const ch = text[i];
        const code = ch.charCodeAt(0);
        // Preserve whitespace and non-ASCII characters (e.g., Thai)
        if (i < lockedCount || ch.trim() === "" || code > 127) {
          next += ch;
        } else {
          next += glyphs[Math.floor(Math.random() * glyphs.length)];
        }
      }
      setDisplay(next);
      frame += 1;
      if (lockedCount >= totalChars) {
        stop();
        setDisplay(text);
      }
    }, intervalMs);
  }, [text, glyphs, intervalMs, iterationsPerChar, stop]);

  useEffect(() => {
    setDisplay(text);
    if (trigger === "mount" || trigger === "both") {
      scramble();
    }
    return stop;
  }, [text, trigger, scramble, stop]);

  return (
    <span
      className={cn(className)}
      onMouseEnter={trigger === "hover" || trigger === "both" ? scramble : undefined}
    >
      {display}
    </span>
  );
}
