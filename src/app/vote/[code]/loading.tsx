import React from "react";

export default function VoteRoomLoading() {
  return (
    <div className="mx-auto min-h-[70vh] max-w-5xl px-4 pt-10 pb-24 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-3">
          <div className="h-6 w-44 animate-pulse rounded-full bg-slate-200/70 dark:bg-slate-800/70" />
          <div className="h-10 w-72 animate-pulse rounded-2xl bg-slate-200/70 dark:bg-slate-800/70" />
        </div>
        <div className="h-10 w-36 animate-pulse rounded-xl bg-slate-200/60 dark:bg-slate-800/60" />
      </div>
      <div className="mt-6 h-16 animate-pulse rounded-2xl bg-slate-200/50 dark:bg-slate-800/45" />
      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="h-72 animate-pulse rounded-2xl border border-slate-200/60 bg-slate-200/40 dark:border-slate-800/60 dark:bg-slate-800/35"
          />
        ))}
      </div>
    </div>
  );
}
