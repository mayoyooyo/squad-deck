"use client";

import React from "react";
import { Ban, Plus, Tag as TagIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import type { TagCloudItem } from "./types";

interface TagFinderBarProps {
  tagCloud: TagCloudItem[];
  includeTags: string[];
  excludeTags: string[];
  tagMode: "and" | "or";
  loading?: boolean;
  onSetTagMode: (mode: "and" | "or") => void;
  onToggleInclude: (name: string) => void;
  onToggleExclude: (name: string) => void;
}

const SKELETON_WIDTHS = [
  "w-28",
  "w-20",
  "w-24",
  "w-28",
  "w-28",
  "w-20",
  "w-16",
  "w-24",
  "w-24",
  "w-20",
];

export function TagFinderBar({
  tagCloud,
  includeTags,
  excludeTags,
  tagMode,
  loading = false,
  onSetTagMode,
  onToggleInclude,
  onToggleExclude,
}: TagFinderBarProps) {
  if (!loading && tagCloud.length === 0) return null;

  return (
    <div className="mt-3.5 min-w-0 overflow-hidden border-t border-[#e2e5ea] pt-3.5 dark:border-[#252a34]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2 text-xs leading-none text-[#4b5563] dark:text-[#9aa3b2]">
          <TagIcon className="h-3.5 w-3.5 shrink-0 text-[#6b7280]" />
          <span className="font-medium leading-none text-[#0f1115] dark:text-[#f0f2f5]">
            Tag Finder
          </span>
          <span className="font-normal leading-none text-[#6b7280]">
            (Click to include · Shift+Click or Ban icon to exclude)
          </span>
        </div>
        {!loading && includeTags.length > 1 ? (
          <div className="inline-flex h-8 shrink-0 items-center rounded-lg border border-[#e2e5ea] bg-[#f8f9fb] p-0.5 text-[11px] font-medium dark:border-[#252a34] dark:bg-[#0d0f13]">
            <button
              type="button"
              onClick={() => onSetTagMode("and")}
              className={cn(
                "inline-flex h-full items-center rounded-md px-2.5 leading-none transition-colors",
                tagMode === "and"
                  ? "bg-[#0f1115] text-white dark:bg-[#f0f2f5] dark:text-[#0a0b0e]"
                  : "text-[#6b7280] hover:text-[#0f1115] dark:text-[#9aa3b2] dark:hover:text-[#f0f2f5]"
              )}
            >
              Match ALL (AND)
            </button>
            <button
              type="button"
              onClick={() => onSetTagMode("or")}
              className={cn(
                "inline-flex h-full items-center rounded-md px-2.5 leading-none transition-colors",
                tagMode === "or"
                  ? "bg-[#0f1115] text-white dark:bg-[#f0f2f5] dark:text-[#0a0b0e]"
                  : "text-[#6b7280] hover:text-[#0f1115] dark:text-[#9aa3b2] dark:hover:text-[#f0f2f5]"
              )}
            >
              Match ANY (OR)
            </button>
          </div>
        ) : null}
      </div>

      {loading ? (
        <div className="mt-2.5 flex min-w-0 flex-wrap gap-1.5" aria-hidden="true">
          {SKELETON_WIDTHS.map((w, idx) => (
            <span
              key={idx}
              className={cn(
                "shimmer inline-block h-7 rounded-md border border-[#e2e5ea] dark:border-[#252a34]",
                w
              )}
            />
          ))}
        </div>
      ) : (
        <div className="mt-2.5 flex min-w-0 flex-wrap gap-1.5">
          {tagCloud.slice(0, 18).map((tag) => {
            const isInc = includeTags.includes(tag.name);
            const isExc = excludeTags.includes(tag.name);
            return (
              <div
                key={tag.id}
                className={cn(
                  "inline-flex h-7 max-w-full items-stretch overflow-hidden rounded-md border text-xs font-medium leading-none transition-colors",
                  isInc
                    ? "border-[#0f1115] bg-[#0f1115] text-white dark:border-[#f0f2f5] dark:bg-[#f0f2f5] dark:text-[#0a0b0e]"
                    : isExc
                      ? "border-rose-500/40 bg-rose-500/10 text-rose-700 line-through dark:text-rose-400"
                      : "border-[#e2e5ea] bg-[#f8f9fb] text-[#4b5563] hover:border-[#cfd5de] hover:text-[#0f1115] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2] dark:hover:border-[#323946] dark:hover:text-[#f0f2f5]"
                )}
              >
                <button
                  type="button"
                  aria-pressed={isInc}
                  onClick={(e) =>
                    e.shiftKey ? onToggleExclude(tag.name) : onToggleInclude(tag.name)
                  }
                  className="inline-flex h-full min-w-0 items-center gap-1.5 pr-2 pl-2.5 leading-none"
                >
                  {isInc ? <Plus className="h-3 w-3 shrink-0" /> : null}
                  <span className="inline-flex min-w-0 items-baseline gap-1.5 leading-none">
                    <span className="truncate leading-none">{tag.name}</span>
                    <span className="shrink-0 font-mono text-[10px] leading-none tabular-nums opacity-65">
                      {tag.gameCount}
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  aria-pressed={isExc}
                  title={`Exclude ${tag.name}`}
                  aria-label={`Exclude ${tag.name}`}
                  onClick={() => onToggleExclude(tag.name)}
                  className="inline-flex h-full w-7 shrink-0 items-center justify-center border-l border-current/15 opacity-55 transition-opacity hover:opacity-100"
                >
                  <Ban className="h-3 w-3 shrink-0" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
