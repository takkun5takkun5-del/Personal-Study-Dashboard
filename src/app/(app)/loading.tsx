export default function AppLoading() {
  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <div className="h-3 w-24 animate-pulse rounded-full bg-slate-200 dark:bg-slate-800" />
        <div className="h-8 w-56 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-800" />
        <div className="h-3 w-80 max-w-full animate-pulse rounded-full bg-slate-200 dark:bg-slate-800" />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div
            key={index}
            className="h-28 animate-pulse rounded-2xl border border-slate-200/70 bg-white dark:border-slate-800 dark:bg-slate-900/60"
          />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="h-96 animate-pulse rounded-2xl border border-slate-200/70 bg-white dark:border-slate-800 dark:bg-slate-900/60 lg:col-span-2" />
        <div className="h-96 animate-pulse rounded-2xl border border-slate-200/70 bg-white dark:border-slate-800 dark:bg-slate-900/60" />
      </div>
    </div>
  );
}
