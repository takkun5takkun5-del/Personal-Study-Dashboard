import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

const tones = {
  indigo: {
    icon: "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400",
    value: "text-slate-900 dark:text-slate-50",
  },
  blue: {
    icon: "bg-blue-500/10 text-blue-600 dark:text-blue-400",
    value: "text-slate-900 dark:text-slate-50",
  },
  emerald: {
    icon: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
    value: "text-slate-900 dark:text-slate-50",
  },
  amber: {
    icon: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
    value: "text-slate-900 dark:text-slate-50",
  },
  rose: {
    icon: "bg-rose-500/10 text-rose-600 dark:text-rose-400",
    value: "text-slate-900 dark:text-slate-50",
  },
  slate: {
    icon: "bg-slate-500/10 text-slate-600 dark:text-slate-400",
    value: "text-slate-900 dark:text-slate-50",
  },
};

export function StatCard({
  label,
  value,
  unit,
  hint,
  icon,
  tone = "indigo",
  className,
}: {
  label: string;
  value: ReactNode;
  unit?: string;
  hint?: ReactNode;
  icon?: ReactNode;
  tone?: keyof typeof tones;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm shadow-slate-900/[0.03] dark:border-slate-800 dark:bg-slate-900/70 dark:shadow-black/20",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
          {label}
        </p>
        {icon ? (
          <span
            className={cn(
              "flex size-8 items-center justify-center rounded-xl",
              tones[tone].icon,
            )}
          >
            {icon}
          </span>
        ) : null}
      </div>
      <div className="mt-2 flex items-baseline gap-1">
        <span
          className={cn(
            "text-2xl font-semibold tracking-tight tabular-nums",
            tones[tone].value,
          )}
        >
          {value}
        </span>
        {unit ? (
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {unit}
          </span>
        ) : null}
      </div>
      {hint ? (
        <div className="mt-1 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
          {hint}
        </div>
      ) : null}
    </div>
  );
}
