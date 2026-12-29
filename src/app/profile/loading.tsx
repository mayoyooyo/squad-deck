export default function Loading() {
  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex items-center gap-4 rounded-2xl border border-[#e2e5ea] bg-white p-6 dark:border-[#252a34] dark:bg-[#111318]">
        <div className="shimmer h-16 w-16 shrink-0 rounded-full" />
        <div className="min-w-0 flex-1 space-y-2">
          <div className="shimmer h-6 w-48 rounded-lg" />
          <div className="shimmer h-4 w-64 rounded" />
        </div>
        <div className="shimmer h-10 w-32 rounded-xl" />
      </div>
      <div className="rounded-2xl border border-[#e2e5ea] bg-white p-6 dark:border-[#252a34] dark:bg-[#111318]">
        <div className="shimmer mb-4 h-6 w-40 rounded-lg" />
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="shimmer h-14 w-full rounded-xl" />
          ))}
        </div>
      </div>
    </div>
  );
}
