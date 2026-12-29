export default function Loading() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-8 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-3">
          <div className="shimmer h-5 w-28 rounded-full" />
          <div className="shimmer h-10 w-80 max-w-full rounded-xl" />
          <div className="shimmer h-4 w-96 max-w-full rounded-lg" />
        </div>
        <div className="grid grid-cols-2 gap-3 sm:w-80">
          <div className="shimmer h-20 rounded-2xl border border-[#e2e5ea] dark:border-[#252a34]" />
          <div className="shimmer h-20 rounded-2xl border border-[#e2e5ea] dark:border-[#252a34]" />
        </div>
      </div>
      <div className="mb-6 flex flex-wrap gap-2">
        <div className="shimmer h-10 w-64 rounded-xl" />
        <div className="shimmer h-10 w-36 rounded-xl" />
        <div className="shimmer h-10 w-36 rounded-xl" />
        <div className="shimmer h-10 w-24 rounded-xl" />
      </div>
      <div className="overflow-hidden rounded-2xl border border-[#e2e5ea] bg-white dark:border-[#252a34] dark:bg-[#111318]">
        <div className="shimmer h-11 w-full rounded-none border-b border-[#e2e5ea] dark:border-[#252a34]" />
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="flex items-center gap-4 border-b border-[#e2e5ea] px-4 py-3 last:border-b-0 dark:border-[#252a34]">
            <div className="shimmer h-12 w-24 shrink-0 rounded-lg" />
            <div className="min-w-0 flex-1 space-y-2">
              <div className="shimmer h-4 w-48 max-w-full rounded" />
              <div className="shimmer h-3 w-32 rounded" />
            </div>
            <div className="shimmer hidden h-6 w-14 rounded-md sm:block" />
            <div className="shimmer h-8 w-20 rounded-lg" />
          </div>
        ))}
      </div>
    </div>
  );
}
