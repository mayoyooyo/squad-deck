"use client";

import React from "react";
import { cn } from "@/lib/utils";

export interface SelectOption {
  value: string;
  label: string;
}

interface CustomSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  label?: string;
  className?: string;
  ariaLabel?: string;
}

/**
 * Clean dropdown with custom SVG chevron and generous right padding (never cramped).
 */
export function CustomSelect({
  value,
  onChange,
  options,
  label,
  className,
  ariaLabel,
}: CustomSelectProps) {
  return (
    <div className={cn("relative inline-flex flex-col gap-1", className)}>
      {label ? (
        <span className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {label}
        </span>
      ) : null}
      <div className="relative">
        <select
          aria-label={ariaLabel || label}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-full appearance-none rounded-xl border border-slate-200/90 bg-white/90 py-2.5 pl-3.5 pr-10 text-sm font-medium text-slate-900 shadow-xs transition hover:border-indigo-400/60 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700/70 dark:bg-slate-900/80 dark:text-slate-100 dark:hover:border-indigo-400/50"
        >
          {options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        <svg
          aria-hidden="true"
          viewBox="0 0 20 20"
          fill="none"
          className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-slate-500 dark:text-slate-400"
        >
          <path
            d="M5.5 7.5L10 12L14.5 7.5"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    </div>
  );
}
