import React from "react";
import { Plus, Trash2 } from "lucide-react";
import type { CatalogEntry } from "./types";

interface CatalogSectionProps {
  catalog: CatalogEntry[];
  onConfigure: (entry: CatalogEntry) => void;
  onAddCustom: () => void;
  onDeleteCustom: (id: string, name: string) => void;
}

export function CatalogSection({
  catalog,
  onConfigure,
  onAddCustom,
  onDeleteCustom,
}: CatalogSectionProps) {
  return (
    <div className="mt-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Self-Hostable Game Catalog ({catalog.length})
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Pick a built-in template or add your own Docker image. Next free ports
            are pre-allocated automatically.
          </p>
        </div>
        <button
          type="button"
          onClick={onAddCustom}
          className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-500/35 bg-indigo-500/10 px-3.5 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-500/20 dark:text-indigo-300"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Add Custom Game</span>
        </button>
      </div>

      <div className="mt-4 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
        {catalog.map((item) => (
          <div key={item.id} className="bento-card flex flex-col justify-between rounded-2xl p-4">
            <div>
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  {item.name}
                </h3>
                <div className="flex items-center gap-1">
                  {item.isCustom ? (
                    <span className="shrink-0 rounded-full bg-purple-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-purple-700 dark:text-purple-300">
                      Custom
                    </span>
                  ) : item.ownedInLibrary ? (
                    <span className="shrink-0 rounded-full bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                      In Library ({item.copyCount}x)
                    </span>
                  ) : item.appid === null ? (
                    <span className="shrink-0 rounded-full bg-indigo-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-indigo-700 dark:text-indigo-300">
                      Non-Steam
                    </span>
                  ) : null}
                  {item.isCustom ? (
                    <button
                      type="button"
                      title="Remove custom template"
                      onClick={() => onDeleteCustom(item.id, item.name)}
                      className="rounded p-1 text-slate-400 hover:text-rose-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </div>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {item.shortDesc}
              </p>
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-slate-200/70 pt-3 dark:border-slate-800/80">
              <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                Rec: {(item.recommendedRamMb / 1024).toFixed(0)} GB · Next {item.suggestedPort ?? item.defaultPort}
              </div>
              <button
                type="button"
                onClick={() => onConfigure(item)}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-600 dark:bg-white dark:text-slate-950 dark:hover:bg-indigo-400"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Configure</span>
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
