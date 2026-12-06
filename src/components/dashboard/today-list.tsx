"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, CalendarDays } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { TaskCompletionToggle } from "@/components/tasks/task-completion-toggle";
import { TaskDialog } from "@/components/tasks/task-dialog";
import { TaskFocusControl } from "@/components/tasks/task-focus-control";
import { TaskProgressBar } from "@/components/tasks/task-progress";
import { NewTaskButton } from "@/components/tasks/new-task-button";
import {
  PriorityBadge,
  SubjectBadge,
  TaskTypeBadge,
} from "@/components/tasks/task-badges";
import { SUBJECT_META } from "@/lib/constants";
import type { StudyTask } from "@/lib/types";
import { cn, formatDiff, formatMinutes } from "@/lib/utils";
import { taskStartTimeLabel, taskTargetLabel } from "@/lib/task-display";

export function DashboardTodayList({
  tasks,
  today,
}: {
  tasks: StudyTask[];
  today: string;
}) {
  const [selected, setSelected] = useState<StudyTask | null>(null);

  if (tasks.length === 0) {
    return (
      <EmptyState
        icon={<CalendarDays className="size-5" />}
        title="今日の予定はまだありません"
        description="学習する内容と時間を登録して、今日の計画を立てましょう。"
        action={<NewTaskButton initialDate={today} label="今日の予定を作成" size="sm" />}
      />
    );
  }

  return (
    <>
      <div className="space-y-1.5">
        {tasks.slice(0, 5).map((task) => {
          const diff = task.actual_minutes - task.planned_minutes;
          return (
            <div
              key={task.id}
              role="button"
              tabIndex={0}
              onClick={() => setSelected(task)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  setSelected(task);
                }
              }}
              className={cn(
                "group flex cursor-pointer items-center gap-2.5 rounded-xl border border-transparent px-2 py-2 transition hover:border-slate-200 hover:bg-slate-50/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 dark:hover:border-slate-800 dark:hover:bg-slate-800/40",
                task.is_completed &&
                  "border-emerald-100 bg-emerald-50/50 dark:border-emerald-400/10 dark:bg-emerald-400/5",
                task.in_progress_since &&
                  "border-emerald-200 bg-emerald-50/60 dark:border-emerald-400/20 dark:bg-emerald-400/5",
              )}
            >
              <span className="w-12 shrink-0 text-right text-[10px] font-semibold tabular-nums text-slate-500 dark:text-slate-400">
                {taskStartTimeLabel(task)}
              </span>
              <span
                className={cn(
                  "h-8 w-1 shrink-0 rounded-full",
                  SUBJECT_META[task.subject].solid,
                )}
              />
              <TaskCompletionToggle
                taskId={task.id}
                isCompleted={task.is_completed}
              />
              <div className="min-w-0 flex-1">
                <p
                  className={cn(
                    "truncate text-sm font-medium text-slate-800 dark:text-slate-100",
                    task.is_completed &&
                      "text-slate-400 line-through dark:text-slate-500",
                  )}
                >
                  {task.title}
                </p>
                <div className="mt-0.5 flex flex-wrap items-center gap-1">
                  <SubjectBadge subject={task.subject} />
                  {task.task_type !== "通常課題" ? (
                    <TaskTypeBadge taskType={task.task_type} />
                  ) : null}
                  {task.priority === "高" ? (
                    <PriorityBadge priority={task.priority} />
                  ) : null}
                </div>
                <TaskProgressBar task={task} className="mt-1.5 max-w-xs" />
              </div>
              <TaskFocusControl
                taskId={task.id}
                inProgressSince={task.in_progress_since}
                isCompleted={task.is_completed}
                targetMinutes={task.planned_minutes}
              />
              <div className="hidden shrink-0 text-right sm:block">
                <p className="text-[10px] text-slate-400">
                  目標 {taskTargetLabel(task.planned_minutes)}
                </p>
                <p
                  className={cn(
                    "text-[10px] font-medium tabular-nums",
                    task.planned_minutes > 0 && diff > 0
                      ? "text-rose-600 dark:text-rose-400"
                      : task.planned_minutes > 0 && diff < 0
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-slate-400",
                  )}
                >
                  実績 {formatMinutes(task.actual_minutes)}
                  {task.planned_minutes > 0
                    ? `（${formatDiff(diff)}）`
                    : ""}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-3 flex items-center justify-between gap-2">
        <Link
          href={`/calendar?view=day&date=${today}`}
          className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-400"
        >
          今日の予定をすべて見る
          <ArrowRight className="size-3.5" />
        </Link>
        <NewTaskButton
          initialDate={today}
          label="追加"
          variant="ghost"
          size="sm"
          showIcon={false}
          className="hidden sm:inline-flex"
        />
      </div>

      <TaskDialog
        open={selected !== null}
        onClose={() => setSelected(null)}
        task={selected}
      />
    </>
  );
}
