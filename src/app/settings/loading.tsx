export default function Loading() {
  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <div className="space-y-2">
        <div className="shimmer h-8 w-36 rounded-xl" />
        <div className="shimmer h-4 w-72 rounded" />
      </div>
      <div className="shimmer h-44 w-full rounded-2xl border border-[#e2e5ea] dark:border-[#252a34]" />
      <div className="shimmer h-40 w-full rounded-2xl border border-[#e2e5ea] dark:border-[#252a34]" />
    </div>
  );
}
