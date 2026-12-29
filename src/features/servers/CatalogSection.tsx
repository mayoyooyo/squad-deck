"use client";

import React, { useMemo } from "react";
import { Cpu, Gamepad2, HardDrive, Pickaxe, Plus, Sparkles, Wrench } from "lucide-react";
import { cn } from "@/lib/utils";
import type { CatalogEntry } from "./types";

const READY_IDS = ["core-keeper"];

interface CatalogSectionProps {
  catalog: CatalogEntry[];
  loading?: boolean;
  onConfigure: (entry: CatalogEntry) => void;
}

function getGameIcon(id: string) {
  if (id === "core-keeper") return Pickaxe;
  if (id.includes("valheim") || id.includes("terraria") || id.includes("palworld")) {
    return Gamepad2;
  }
  return Wrench;
}

export function CatalogSection({
  catalog,
  loading = false,
  onConfigure,
}: CatalogSectionProps) {
  const { readyList, notTunedList } = useMemo(() => {
    const ready: CatalogEntry[] = [];
    const notTuned: CatalogEntry[] = [];
    for (const c of catalog) {
      if (c.isCustom) continue;
      if (READY_IDS.includes(c.id)) ready.push(c);
      else notTuned.push(c);
    }
    return { readyList: ready, notTunedList: notTuned };
  }, [catalog]);

  return (
    <div className="mt-10 space-y-8">
      {/* Section 1: Ready (Core Keeper) */}
      <section>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-emerald-500" />
              <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                Ready (Core Keeper)
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Verified dedicated server configuration with live Game ID parsing, auto-sleep, backups, and mod.io support.
            </p>
          </div>
        </div>

        {loading ? (
          <div className="mt-4 h-36 animate-pulse rounded-3xl border border-slate-200/60 bg-slate-200/40 dark:border-slate-800/60 dark:bg-slate-800/35" />
        ) : (
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {readyList.map((item) => {
              const Icon = getGameIcon(item.id);
              return (
                <div
                  key={item.id}
                  className="bento-card flex min-w-0 flex-col justify-between overflow-hidden rounded-3xl border-emerald-500/45 bg-gradient-to-br from-emerald-500/[0.08] via-transparent to-indigo-500/[0.05] p-5 ring-1 ring-emerald-500/20"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/20 text-emerald-600 dark:text-emerald-300">
                        <Icon className="h-5 w-5" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="truncate font-display text-lg font-bold text-slate-900 dark:text-white">
                            {item.name}
                          </h3>
                          <span className="inline-flex h-5 shrink-0 items-center rounded-full bg-emerald-500 px-2 font-mono text-[10px] font-bold leading-none text-slate-950">
                            Ready
                          </span>
                        </div>
                        <div className="mt-0.5 truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                          {item.image}
                        </div>
                      </div>
                    </div>
                  </div>

                  <p className="mt-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {item.shortDesc}
                  </p>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-emerald-500/20 pt-3.5">
                    <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                      <span className="inline-flex items-center gap-1">
                        <HardDrive className="h-3.5 w-3.5 text-emerald-500" />
                        {(item.recommendedRamMb / 1024).toFixed(1).replace(/\.0$/, "")} GB RAM
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Cpu className="h-3.5 w-3.5 text-indigo-500" />
                        {item.defaultCpu} vCPU
                      </span>
                      <span>:{item.suggestedPort ?? item.defaultPort}/{item.protocol.toUpperCase()}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onConfigure(item)}
                      className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-4 text-xs font-bold leading-none text-slate-950 transition hover:bg-emerald-400"
                    >
                      <Plus className="h-4 w-4" />
                      <span>Create Server</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Section 2: Not Tuned Yet */}
      {!loading && notTunedList.length > 0 ? (
        <section>
          <div className="min-w-0">
            <h3 className="font-display text-base font-bold text-slate-700 dark:text-slate-200">
              Not Tuned Yet
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Additional built-in game profiles awaiting tuning and live verification.
            </p>
          </div>

          <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {notTunedList.map((item) => {
              const Icon = getGameIcon(item.id);
              return (
                <div
                  key={item.id}
                  className={cn(
                    "flex min-w-0 items-center justify-between gap-3 overflow-hidden rounded-2xl border border-slate-200/80 bg-white/60 px-4 py-3 dark:border-slate-800/80 dark:bg-slate-900/40"
                  )}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-200/70 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                      <Icon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="truncate font-display text-sm font-semibold text-slate-700 dark:text-slate-200">
                        {item.name}
                      </div>
                      <div className="mt-0.5 truncate font-mono text-[10px] text-slate-400">
                        {(item.recommendedRamMb / 1024).toFixed(1).replace(/\.0$/, "")} GB · :
                        {item.suggestedPort ?? item.defaultPort}/{item.protocol.toUpperCase()}
                      </div>
                    </div>
                  </div>
                  <span className="inline-flex h-6 shrink-0 items-center rounded-full border border-slate-300/80 bg-slate-100 px-2.5 font-mono text-[10px] font-semibold leading-none text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
                    Not Tuned
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}
    </div>
  );
}
