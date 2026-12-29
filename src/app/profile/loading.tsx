export default function ProfileLoading() {
  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-10">
      <div className="h-36 animate-pulse rounded-3xl bg-slate-200/70 dark:bg-slate-800/50" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-28 animate-pulse rounded-2xl bg-slate-200/70 dark:bg-slate-800/50" />
        ))}
      </div>
    </div>
  );
}
