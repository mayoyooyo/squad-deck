"use client";

import React, { useMemo } from "react";
import { Box, Cpu, Gamepad2, HardDrive, Pickaxe, Plus, Wrench } from "lucide-react";
import type { CatalogEntry } from "./types";

const READY_IDS = ["core-keeper", "minecraft"];

interface CatalogSectionProps {
  catalog: CatalogEntry[];
  loading?: boolean;
  onConfigure: (entry: CatalogEntry) => void;
}

function getGameIcon(id: string) {
  if (id === "core-keeper") return Pickaxe;
  if (id === "minecraft") return Box;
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
      {/* Section 1: Ready (Core Keeper & Minecraft) */}
      <section>
        <div className="min-w-0">
          <h2 className="font-display text-lg font-semibold tracking-tight text-[#0f1115] dark:text-[#f0f2f5]">
            Ready to Deploy
          </h2>
          <p className="mt-0.5 text-xs text-[#6b7280] dark:text-[#9aa3b2]">
            Verified dedicated server profiles with tailored tuning, JVM/RAM sizing, auto-sleep, backups, and mod compatibility checks.
          </p>
        </div>

        {loading ? (
          <div className="shimmer mt-4 h-36 rounded-2xl border border-[#e2e5ea] bg-[#f3f4f6] dark:border-[#252a34] dark:bg-[#171a21]" />
        ) : (
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {readyList.map((item) => {
              const Icon = getGameIcon(item.id);
              return (
                <div
                  key={item.id}
                  className="flex min-w-0 flex-col justify-between overflow-hidden rounded-2xl border border-blue-500/35 bg-white p-5 transition duration-200 hover:-translate-y-0.5 hover:border-blue-500/60 dark:bg-[#111318]"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#e2e5ea] bg-[#f3f4f6] text-[#0f1115] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#f0f2f5]">
                        <Icon className="h-5 w-5" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="truncate font-display text-base font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
                            {item.name}
                          </h3>
                          <span className="inline-flex h-5 shrink-0 items-center gap-1 rounded-full border border-amber-500/25 bg-amber-500/15 px-2 font-mono text-[10px] font-semibold leading-none text-amber-600 dark:text-amber-400">
                            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                            Ready
                          </span>
                        </div>
                        <div className="mt-0.5 truncate font-mono text-[11px] text-[#6b7280] dark:text-[#9aa3b2]">
                          {item.image}
                        </div>
                      </div>
                    </div>
                  </div>

                  <p className="mt-3 text-xs leading-relaxed text-[#4b5563] dark:text-[#9aa3b2]">
                    {item.shortDesc}
                  </p>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#e2e5ea] pt-3.5 dark:border-[#252a34]">
                    <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-[#6b7280] dark:text-[#9aa3b2]">
                      <span className="inline-flex items-center gap-1">
                        <HardDrive className="h-3.5 w-3.5" />
                        {(item.recommendedRamMb / 1024).toFixed(1).replace(/\.0$/, "")} GB RAM
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Cpu className="h-3.5 w-3.5" />
                        {item.defaultCpu} vCPU
                      </span>
                      <span>
                        :{item.suggestedPort ?? item.defaultPort}/{item.protocol.toUpperCase()}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onConfigure(item)}
                      className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#3b82f6] px-4 text-xs font-semibold leading-none text-white shadow-sm shadow-blue-500/20 transition hover:bg-[#2563eb]"
                    >
                      <Plus className="h-3.5 w-3.5" />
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
            <h3 className="font-display text-sm font-semibold text-[#4b5563] dark:text-[#9aa3b2]">
              Not Tuned Yet
            </h3>
            <p className="mt-0.5 text-xs text-[#6b7280]">
              Additional built-in game profiles awaiting tuning and live verification.
            </p>
          </div>

          <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {notTunedList.map((item) => {
              const Icon = getGameIcon(item.id);
              return (
                <div
                  key={item.id}
                  className="flex min-w-0 items-center justify-between gap-3 overflow-hidden rounded-xl border border-[#e2e5ea] bg-white px-4 py-3 dark:border-[#252a34] dark:bg-[#111318]"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#e2e5ea] bg-[#f3f4f6] text-[#6b7280] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2]">
                      <Icon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="truncate font-display text-sm font-medium text-[#0f1115] dark:text-[#f0f2f5]">
                        {item.name}
                      </div>
                      <div className="mt-0.5 truncate font-mono text-[10px] text-[#6b7280]">
                        {(item.recommendedRamMb / 1024).toFixed(1).replace(/\.0$/, "")} GB · :
                        {item.suggestedPort ?? item.defaultPort}/{item.protocol.toUpperCase()}
                      </div>
                    </div>
                  </div>
                  <span className="inline-flex h-5 shrink-0 items-center rounded-full border border-[#e2e5ea] bg-[#f3f4f6] px-2 font-mono text-[10px] font-medium leading-none text-[#6b7280] dark:border-[#252a34] dark:bg-[#171a21] dark:text-[#9aa3b2]">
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
