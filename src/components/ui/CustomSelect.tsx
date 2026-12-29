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
  disabled?: boolean;
  id?: string;
}

/**
 * Standardized h-10 dropdown with custom SVG chevron and generous right padding.
 */
export function CustomSelect({
  value,
  onChange,
  options,
  label,
  className,
  ariaLabel,
  disabled,
  id,
}: CustomSelectProps) {
  return (
    <div className={cn("relative inline-flex min-w-0 flex-col gap-1", className)}>
      {label ? (
        <label
          htmlFor={id}
          className="truncate text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400"
        >
          {label}
        </label>
      ) : null}
      <div className="relative min-w-0">
        <select
          id={id}
          aria-label={ariaLabel || label}
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
          className="h-10 w-full min-w-0 appearance-none truncate rounded-xl border border-slate-200/90 bg-white/90 pl-3.5 pr-10 text-sm font-medium leading-none text-slate-900 shadow-xs transition hover:border-indigo-400/60 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700/70 dark:bg-slate-900/80 dark:text-slate-100 dark:hover:border-indigo-400/50"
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
