import React from "react";
import Link from "next/link";
import { Compass, Home } from "lucide-react";

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-[70vh] max-w-xl items-center justify-center px-4 py-20">
      <div className="bento-card w-full rounded-3xl p-8 text-center shadow-lg">
        <div className="font-mono text-xs font-bold uppercase tracking-widest text-indigo-500">
          404 · Not Found
        </div>
        <h1 className="mt-2 font-display text-3xl font-bold text-slate-900 dark:text-white">
          Page not found
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          This route does not exist or the vote room may have expired.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500"
          >
            <Home className="h-4 w-4" />
            <span>Go to Library</span>
          </Link>
          <Link
            href="/discover"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 transition hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          >
            <Compass className="h-4 w-4" />
            <span>Discover Games</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
