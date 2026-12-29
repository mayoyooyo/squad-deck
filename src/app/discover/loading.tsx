export default function Loading() {
  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <div className="space-y-2">
        <div className="shimmer h-9 w-56 rounded-xl" />
        <div className="shimmer h-4 w-80 max-w-full rounded" />
      </div>
      <div className="flex flex-wrap gap-2">
        <div className="shimmer h-10 w-60 rounded-xl" />
        <div className="shimmer h-10 w-32 rounded-xl" />
        <div className="shimmer h-10 w-32 rounded-xl" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="shimmer h-64 rounded-2xl border border-[#e2e5ea] dark:border-[#252a34]" />
        ))}
      </div>
    </div>
  );
}
