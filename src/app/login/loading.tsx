export default function Loading() {
  return (
    <div className="grid min-h-[calc(100vh-4rem)] lg:grid-cols-12">
      <div className="hidden border-r border-[#e2e5ea] bg-[#f3f4f6] p-12 lg:col-span-6 lg:flex lg:flex-col lg:justify-between dark:border-[#252a34] dark:bg-[#0d0f13]">
        <div className="space-y-6">
          <div className="shimmer h-9 w-9 rounded-lg" />
          <div className="shimmer h-10 w-80 rounded-xl" />
          <div className="shimmer h-4 w-64 rounded" />
        </div>
        <div className="space-y-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="shimmer h-12 w-72 rounded-xl" />
          ))}
        </div>
      </div>
      <div className="flex items-center justify-center p-6 lg:col-span-6">
        <div className="w-full max-w-sm space-y-4 rounded-2xl border border-[#e2e5ea] bg-white p-8 dark:border-[#252a34] dark:bg-[#111318]">
          <div className="shimmer h-7 w-40 rounded-lg" />
          <div className="shimmer h-4 w-56 rounded" />
          <div className="shimmer h-11 w-full rounded-xl" />
          <div className="shimmer h-4 w-full rounded" />
          <div className="shimmer h-10 w-full rounded-xl" />
          <div className="shimmer h-10 w-full rounded-xl" />
        </div>
      </div>
    </div>
  );
}
