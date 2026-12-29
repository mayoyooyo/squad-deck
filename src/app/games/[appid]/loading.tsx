export default function Loading() {
  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <div className="shimmer h-6 w-28 rounded-lg" />
      <div className="grid gap-6 md:grid-cols-12">
        <div className="shimmer h-56 rounded-2xl md:col-span-5" />
        <div className="space-y-3 md:col-span-7">
          <div className="shimmer h-9 w-64 rounded-xl" />
          <div className="shimmer h-4 w-full rounded" />
          <div className="shimmer h-4 w-5/6 rounded" />
          <div className="flex gap-2 pt-2">
            <div className="shimmer h-10 w-36 rounded-xl" />
            <div className="shimmer h-10 w-32 rounded-xl" />
          </div>
        </div>
      </div>
    </div>
  );
}
