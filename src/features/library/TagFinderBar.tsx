"use client";

import React from "react";
import { Ban, Plus, Tag as TagIcon } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { TagCloudItem } from "./types";

interface TagFinderBarProps {
  tagCloud: TagCloudItem[];
  includeTags: string[];
  excludeTags: string[];
  tagMode: "and" | "or";
  onSetTagMode: (mode: "and" | "or") => void;
  onToggleInclude: (name: string) => void;
  onToggleExclude: (name: string) => void;
}

export function TagFinderBar({
  tagCloud,
  includeTags,
  excludeTags,
  tagMode,
  onSetTagMode,
  onToggleInclude,
  onToggleExclude,
}: TagFinderBarProps) {
  const { lang } = useI18n();
  const isTh = lang === "th";

  if (tagCloud.length === 0) return null;

  return (
    <div className="mt-3.5 border-t border-slate-200/70 pt-3.5 dark:border-slate-800/70">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
          <TagIcon className="h-3.5 w-3.5 text-indigo-500" />
          <span>{isTh ? "ค้นหาตามแท็ก" : "Tag Finder"}</span>
          <span className="font-normal text-slate-400">
            {isTh
              ? "(คลิกเพื่อรวม · Shift+คลิก หรือกดไอคอนห้ามเพื่อยกเว้น)"
              : "(Click to include · Shift+Click or Ban icon to exclude)"}
          </span>
        </div>
        {includeTags.length > 1 ? (
          <div className="inline-flex items-center rounded-lg border border-slate-200 p-0.5 text-[11px] font-semibold dark:border-slate-700">
            <button
              type="button"
              onClick={() => onSetTagMode("and")}
              className={cn(
                "rounded-md px-2 py-0.5 transition",
                tagMode === "and"
                  ? "bg-indigo-600 text-white"
                  : "text-slate-500 dark:text-slate-400"
              )}
            >
              {isTh ? "ตรงทุกแท็ก (AND)" : "Match ALL (AND)"}
            </button>
            <button
              type="button"
              onClick={() => onSetTagMode("or")}
              className={cn(
                "rounded-md px-2 py-0.5 transition",
                tagMode === "or"
                  ? "bg-indigo-600 text-white"
                  : "text-slate-500 dark:text-slate-400"
              )}
            >
              {isTh ? "ตรงบางแท็ก (OR)" : "Match ANY (OR)"}
            </button>
          </div>
        ) : null}
      </div>

      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {tagCloud.slice(0, 18).map((tag) => {
          const isInc = includeTags.includes(tag.name);
          const isExc = excludeTags.includes(tag.name);
          return (
            <div
              key={tag.id}
              className={cn(
                "inline-flex items-center overflow-hidden rounded-full border text-xs font-medium transition",
                isInc
                  ? "border-indigo-500 bg-indigo-500/15 text-indigo-700 dark:text-indigo-200"
                  : isExc
                    ? "border-rose-500/60 bg-rose-500/15 text-rose-700 line-through dark:text-rose-300"
                    : "border-slate-200/90 bg-white/75 text-slate-700 hover:border-indigo-400/60 dark:border-slate-700/70 dark:bg-slate-900/60 dark:text-slate-300"
              )}
            >
              <button
                type="button"
                aria-pressed={isInc}
                onClick={(e) =>
                  e.shiftKey ? onToggleExclude(tag.name) : onToggleInclude(tag.name)
                }
                className="inline-flex items-center gap-1.5 py-1 pr-1.5 pl-2.5"
              >
                {isInc ? <Plus className="h-3 w-3" /> : null}
                <span>{tag.name}</span>
                <span className="font-mono text-[10px] opacity-60">{tag.gameCount}</span>
              </button>
              <button
                type="button"
                aria-pressed={isExc}
                title={isTh ? `ยกเว้นแท็ก ${tag.name}` : `Exclude ${tag.name}`}
                aria-label={isTh ? `ยกเว้นแท็ก ${tag.name}` : `Exclude ${tag.name}`}
                onClick={() => onToggleExclude(tag.name)}
                className="border-l border-current/15 px-1.5 py-1 opacity-55 transition hover:opacity-100"
              >
                <Ban className="h-3 w-3" />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
