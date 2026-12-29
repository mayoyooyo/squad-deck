export default function Loading() {
  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <div className="space-y-2">
        <div className="shimmer h-8 w-52 rounded-xl" />
        <div className="shimmer h-4 w-64 rounded" />
      </div>
      <div className="space-y-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="shimmer h-20 rounded-2xl border border-[#e2e5ea] dark:border-[#252a34]" />
        ))}
      </div>
    </div>
  );
}
