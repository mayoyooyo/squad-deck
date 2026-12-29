import React from "react";

export default function Loading() {
  return (
    <div className="mx-auto min-h-[70vh] max-w-7xl px-4 pt-12 pb-24 sm:px-6 lg:px-8">
      <div className="space-y-4">
        <div className="h-6 w-48 animate-pulse rounded-full bg-slate-200/70 dark:bg-slate-800/70" />
        <div className="h-11 w-full max-w-xl animate-pulse rounded-2xl bg-slate-200/70 dark:bg-slate-800/70" />
        <div className="h-5 w-full max-w-md animate-pulse rounded-xl bg-slate-200/50 dark:bg-slate-800/50" />
      </div>

      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div
            key={idx}
            className="bento-card h-64 animate-pulse rounded-2xl bg-slate-200/40 dark:bg-slate-800/40"
          />
        ))}
      </div>
    </div>
  );
}
