"use client";

import React, { useMemo, useState } from "react";
import { Cpu, HardDrive, Plus, Sparkles, Trash2, Wrench } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { CatalogEntry } from "./types";

const READY_IDS = ["core-keeper"];

interface CatalogSectionProps {
  catalog: CatalogEntry[];
  loading?: boolean;
  onConfigure: (entry: CatalogEntry) => void;
  onAddCustom: () => void;
  onDeleteCustom: (id: string, name: string) => void;
}

export function CatalogSection({
  catalog,
  loading = false,
  onConfigure,
  onAddCustom,
  onDeleteCustom,
}: CatalogSectionProps) {
  const { lang } = useI18n();
  const isTh = lang === "th";
  const [tab, setTab] = useState<"ready" | "other">("ready");

  const { readyList, otherList } = useMemo(() => {
    const ready: CatalogEntry[] = [];
    const other: CatalogEntry[] = [];
    for (const id of READY_IDS) {
      const found = catalog.find((c) => c.id === id);
      if (found) ready.push(found);
    }
    for (const c of catalog) {
      if (!READY_IDS.includes(c.id)) other.push(c);
    }
    return { readyList: ready, otherList: other };
  }, [catalog]);

  const visible = tab === "ready" ? readyList : otherList;

  return (
    <div className="mt-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            {isTh ? "เทมเพลตเซิร์ฟเวอร์เกม" : "Game Server Templates"}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {isTh
              ? "เลือกเกมที่ปรับจูนพร้อมใช้งานแล้ว (แนะนำ Core Keeper) หรือเลือกเทมเพลตอื่น ๆ — ระบบดึงแท็กเวอร์ชันจาก Docker Hub อัตโนมัติ"
              : "Pick an optimized template (Core Keeper featured first) or explore other game templates with live Docker Hub tags."}
          </p>
        </div>

        <button
          type="button"
          onClick={onAddCustom}
          className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-500/35 bg-indigo-500/10 px-3.5 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-500/20 dark:text-indigo-300"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{isTh ? "เพิ่ม Docker Image เอง" : "Add Custom Game"}</span>
        </button>
      </div>

      {/* Tabs */}
      <div className="mt-4 inline-flex rounded-2xl border border-slate-200/90 bg-slate-100/80 p-1 dark:border-slate-800 dark:bg-slate-900/70">
        <button
          type="button"
          onClick={() => setTab("ready")}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition",
            tab === "ready"
              ? "bg-white text-indigo-600 shadow-xs dark:bg-slate-800 dark:text-indigo-300"
              : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
          )}
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span>
            {isTh
              ? `พร้อมใช้งาน / จูนแล้ว (${readyList.length})`
              : `Ready & Optimized (${readyList.length})`}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setTab("other")}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition",
            tab === "other"
              ? "bg-white text-indigo-600 shadow-xs dark:bg-slate-800 dark:text-indigo-300"
              : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
          )}
        >
          <Wrench className="h-3.5 w-3.5" />
          <span>
            {isTh
              ? `เทมเพลตอื่น (${otherList.length})`
              : `More Templates (${otherList.length})`}
          </span>
        </button>
      </div>

      {loading ? (
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div
              key={i}
              className="h-44 animate-pulse rounded-2xl border border-slate-200/60 bg-slate-200/40 dark:border-slate-800/60 dark:bg-slate-800/35"
            />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <div className="bento-card mt-4 rounded-2xl p-6 text-center text-xs text-slate-500 dark:text-slate-400">
          {isTh ? "ยังไม่มีเทมเพลตในหมวดนี้" : "No templates available in this category."}
        </div>
      ) : (
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((item) => {
            const isFeatured = item.id === "core-keeper";
            return (
              <div
                key={item.id}
                className={cn(
                  "bento-card flex flex-col justify-between rounded-2xl p-5 transition",
                  isFeatured &&
                    "border-emerald-500/45 bg-gradient-to-br from-emerald-500/[0.07] via-transparent to-indigo-500/[0.06] ring-1 ring-emerald-500/20"
                )}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="truncate font-display text-base font-bold text-slate-900 dark:text-white">
                        {item.name}
                      </h3>
                      <div className="mt-0.5 truncate font-mono text-[10px] text-slate-500 dark:text-slate-400">
                        {item.image}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      {isFeatured ? (
                        <span className="shrink-0 rounded-full bg-emerald-500 px-2 py-0.5 font-mono text-[10px] font-bold text-slate-950">
                          {isTh ? "พร้อมสุด" : "Optimized"}
                        </span>
                      ) : item.isCustom ? (
                        <span className="shrink-0 rounded-full bg-purple-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-purple-700 dark:text-purple-300">
                          {isTh ? "กำหนดเอง" : "Custom"}
                        </span>
                      ) : item.ownedInLibrary ? (
                        <span className="shrink-0 rounded-full bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                          {isTh ? `มีในคลัง (${item.copyCount}x)` : `In Library (${item.copyCount}x)`}
                        </span>
                      ) : null}
                      {item.isCustom ? (
                        <button
                          type="button"
                          title={isTh ? "ลบเทมเพลตนี้" : "Remove custom template"}
                          onClick={() => onDeleteCustom(item.id, item.name)}
                          className="rounded p-1 text-slate-400 transition hover:text-rose-500"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      ) : null}
                    </div>
                  </div>
                  <p className="mt-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {item.shortDesc}
                  </p>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-3 dark:border-slate-800/80">
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <HardDrive className="h-3 w-3" />
                      {(item.recommendedRamMb / 1024).toFixed(1).replace(/\.0$/, "")} GB
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Cpu className="h-3 w-3" />
                      {item.defaultCpu} vCPU
                    </span>
                    <span>:{item.suggestedPort ?? item.defaultPort}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onConfigure(item)}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition",
                      isFeatured
                        ? "bg-emerald-500 text-slate-950 hover:bg-emerald-400"
                        : "bg-slate-900 text-white hover:bg-indigo-600 dark:bg-white dark:text-slate-950 dark:hover:bg-indigo-400"
                    )}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{isTh ? "สร้างเซิร์ฟ" : "Configure"}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
