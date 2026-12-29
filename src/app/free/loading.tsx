import React from "react";

export default function RouteLoading() {
  return (
    <div className="mx-auto min-h-[70vh] max-w-6xl px-4 pt-10 pb-24 sm:px-6 lg:px-8">
      <div className="space-y-3">
        <div className="h-6 w-40 animate-pulse rounded-full bg-slate-200/70 dark:bg-slate-800/70" />
        <div className="h-10 w-full max-w-lg animate-pulse rounded-2xl bg-slate-200/70 dark:bg-slate-800/70" />
        <div className="h-4 w-full max-w-md animate-pulse rounded-xl bg-slate-200/50 dark:bg-slate-800/50" />
      </div>
      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className="h-48 animate-pulse rounded-2xl border border-slate-200/60 bg-slate-200/40 dark:border-slate-800/60 dark:bg-slate-800/35"
          />
        ))}
      </div>
    </div>
  );
}
