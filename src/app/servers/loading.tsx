export default function Loading() {
  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="shimmer h-5 w-32 rounded-full" />
          <div className="shimmer h-9 w-64 rounded-xl" />
        </div>
        <div className="flex gap-2">
          <div className="shimmer h-10 w-28 rounded-xl" />
          <div className="shimmer h-10 w-36 rounded-xl" />
        </div>
      </div>
      <div className="shimmer h-36 w-full rounded-2xl border border-[#e2e5ea] dark:border-[#252a34]" />
      <div className="grid gap-4 lg:grid-cols-2">
        {Array.from({ length: 2 }).map((_, i) => (
          <div key={i} className="shimmer h-60 rounded-2xl border border-[#e2e5ea] dark:border-[#252a34]" />
        ))}
      </div>
    </div>
  );
}
