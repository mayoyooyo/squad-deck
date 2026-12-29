export default function Loading() {
  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="shimmer h-8 w-52 rounded-xl" />
          <div className="shimmer h-4 w-72 rounded" />
        </div>
        <div className="shimmer h-10 w-28 rounded-xl" />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="shimmer h-24 rounded-2xl border border-[#e2e5ea] dark:border-[#252a34]" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {Array.from({ length: 2 }).map((_, i) => (
          <div key={i} className="shimmer h-64 rounded-2xl border border-[#e2e5ea] dark:border-[#252a34]" />
        ))}
      </div>
    </div>
  );
}
