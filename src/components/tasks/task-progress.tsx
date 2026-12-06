"use client";

import type { StudyTask } from "@/lib/types";
import { taskProgressPercent } from "@/lib/task-display";
import { cn, formatMinutes } from "@/lib/utils";

/**
 * タスクの進度バー。目標時間に対する実績の割合を色で示す。
 * 完了=緑、計測中=緑（点滅）、超過=赤、通常=インディゴ。
 */
export function TaskProgressBar({
  task,
  showLabel = true,
  className,
}: {
  task: Pick<
    StudyTask,
    "planned_minutes" | "actual_minutes" | "is_completed" | "in_progress_since"
  >;
  showLabel?: boolean;
  className?: string;
}) {
  const percent = taskProgressPercent(task);
  const running = Boolean(task.in_progress_since);
  const overTarget =
    task.planned_minutes > 0 && task.actual_minutes > task.planned_minutes;

  if (task.planned_minutes <= 0 && task.actual_minutes <= 0 && !task.is_completed) {
    return null;
  }

  return (
    <div className={cn("flex items-center gap-2", className)}>
      <div
        className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"
        role="progressbar"
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`進度 ${percent}%`}
      >
        <div
          className={cn(
            "h-full rounded-full transition-all duration-500",
            task.is_completed
              ? "bg-emerald-500"
              : overTarget
                ? "bg-rose-400"
                : running
                  ? "animate-pulse bg-emerald-400"
                  : "bg-indigo-500",
          )}
          style={{ width: `${percent}%` }}
        />
      </div>
      {showLabel ? (
        <span className="shrink-0 text-[10px] font-medium tabular-nums text-slate-400">
          {task.planned_minutes > 0
            ? `${formatMinutes(task.actual_minutes)} / ${formatMinutes(task.planned_minutes)}（${percent}%）`
            : `実績 ${formatMinutes(task.actual_minutes)}`}
        </span>
      ) : null}
    </div>
  );
}
