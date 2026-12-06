"use client";

import { useState } from "react";
import { CalendarClock, Flag } from "lucide-react";
import { getMonthGrid, jstDateOf } from "@/lib/date";
import { SUBJECT_META } from "@/lib/constants";
import type { StudyTask } from "@/lib/types";
import { cn } from "@/lib/utils";
import { taskStartTimeLabel } from "@/lib/task-display";

const WEEKDAYS = ["日", "月", "火", "水", "木", "金", "土"];

export function MonthView({
  date,
  tasks,
  today,
  onOpenTask,
  onCreate,
  onOpenDay,
  onMoveTask,
}: {
  date: string;
  tasks: StudyTask[];
  today: string;
  onOpenTask: (task: StudyTask) => void;
  onCreate: (date: string) => void;
  onOpenDay: (date: string) => void;
  onMoveTask: (id: string, date: string) => void;
}) {
  const { days } = getMonthGrid(date);
  const monthKey = date.slice(0, 7);
  const [dragOver, setDragOver] = useState<string | null>(null);

  const byDate = new Map<string, StudyTask[]>();
  for (const task of tasks) {
    const key = jstDateOf(task.start_at);
    const list = byDate.get(key) ?? [];
    list.push(task);
    byDate.set(key, list);
  }
  for (const list of byDate.values()) {
    list.sort(
      (a, b) => new Date(a.start_at).getTime() - new Date(b.start_at).getTime(),
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm shadow-slate-900/[0.03] dark:border-slate-800 dark:bg-slate-900/70">
      <div className="grid grid-cols-7 border-b border-slate-200/80 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-900/40">
        {WEEKDAYS.map((weekday, index) => (
          <div
            key={weekday}
            className={cn(
              "px-2 py-2 text-center text-[10px] font-semibold uppercase tracking-wide sm:text-xs",
              index === 0
                ? "text-rose-500"
                : index === 6
                  ? "text-blue-500"
                  : "text-slate-500 dark:text-slate-400",
            )}
          >
            {weekday}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7">
        {days.map((day) => {
          const dayTasks = byDate.get(day) ?? [];
          const isCurrentMonth = day.slice(0, 7) === monthKey;
          const isToday = day === today;
          const isDragOver = dragOver === day;
          const visible = dayTasks.slice(0, 3);
          const hiddenCount = dayTasks.length - visible.length;

          return (
            <div
              key={day}
              role="button"
              tabIndex={0}
              aria-label={`${day}に予定を作成`}
              onClick={() => onCreate(day)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onCreate(day);
                }
              }}
              onDragOver={(event) => {
                event.preventDefault();
                setDragOver(day);
              }}
              onDragLeave={() => setDragOver((current) => (current === day ? null : current))}
              onDrop={(event) => {
                event.preventDefault();
                setDragOver(null);
                const id = event.dataTransfer.getData("text/task-id");
                if (id) onMoveTask(id, day);
              }}
              className={cn(
                "group relative min-h-[92px] cursor-pointer border-b border-r border-slate-200/70 p-1.5 transition-colors last:border-r-0 dark:border-slate-800 sm:min-h-[118px] sm:p-2",
                isCurrentMonth
                  ? "bg-white dark:bg-slate-900/30"
                  : "bg-slate-50/50 text-slate-400 dark:bg-slate-950/30",
                isDragOver && "bg-indigo-50 ring-2 ring-inset ring-indigo-400/60 dark:bg-indigo-500/10",
                "hover:bg-slate-50/80 dark:hover:bg-slate-800/40",
              )}
            >
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    onOpenDay(day);
                  }}
                  className={cn(
                    "inline-flex size-6 items-center justify-center rounded-full text-[11px] font-semibold transition sm:size-7 sm:text-xs",
                    isToday
                      ? "bg-indigo-600 text-white shadow-sm shadow-indigo-600/30"
                      : isCurrentMonth
                        ? "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                        : "text-slate-400 hover:bg-slate-100 dark:text-slate-500 dark:hover:bg-slate-800",
                  )}
                  title="この日の予定を表示"
                >
                  {Number(day.slice(8, 10))}
                </button>
                {isToday ? (
                  <span className="hidden text-[9px] font-semibold uppercase tracking-wide text-indigo-500 sm:inline">
                    今日
                  </span>
                ) : (
                  <span className="hidden text-[9px] text-slate-300 opacity-0 transition group-hover:opacity-100 dark:text-slate-600 sm:inline">
                    + 追加
                  </span>
                )}
              </div>

              <div className="mt-1 space-y-1">
                {visible.map((task, index) => {
                  const meta = SUBJECT_META[task.subject];
                  const isSpecial = task.task_type !== "通常課題";
                  return (
                    <button
                      key={task.id}
                      type="button"
                      draggable
                      onDragStart={(event) => {
                        event.stopPropagation();
                        event.dataTransfer.setData("text/task-id", task.id);
                        event.dataTransfer.effectAllowed = "move";
                      }}
                      onClick={(event) => {
                        event.stopPropagation();
                        onOpenTask(task);
                      }}
                      title={`${taskStartTimeLabel(task)} ${task.title}`}
                      className={cn(
                        "flex w-full items-center gap-1 rounded-md border px-1.5 py-1 text-left text-[10px] leading-tight transition hover:shadow-sm sm:text-[11px]",
                        meta.chip,
                        task.is_completed && "opacity-55 line-through",
                        isSpecial && "ring-1 ring-inset ring-current/20",
                        index >= 2 && "hidden sm:flex",
                      )}
                    >
                      <span
                        className={cn("size-1.5 shrink-0 rounded-full", meta.solid)}
                      />
                      <span className="hidden shrink-0 font-semibold tabular-nums opacity-80 sm:inline">
                        {taskStartTimeLabel(task)}
                      </span>
                      <span className="min-w-0 flex-1 truncate font-medium">
                        {task.title}
                      </span>
                      {isSpecial ? (
                        task.task_type === "テスト" ? (
                          <Flag className="size-2.5 shrink-0" />
                        ) : (
                          <CalendarClock className="size-2.5 shrink-0" />
                        )
                      ) : null}
                    </button>
                  );
                })}

                {hiddenCount > 0 ? (
                  <>
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        onOpenDay(day);
                      }}
                      className="block w-full rounded-md px-1.5 py-0.5 text-left text-[10px] font-medium text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-300 sm:hidden"
                    >
                      +{dayTasks.length - 2}件
                    </button>
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        onOpenDay(day);
                      }}
                      className="hidden w-full rounded-md px-1.5 py-0.5 text-left text-[10px] font-medium text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-300 sm:block"
                    >
                      +{hiddenCount}件
                    </button>
                  </>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-slate-200/80 px-4 py-2.5 dark:border-slate-800">
        <span className="text-[10px] font-medium text-slate-400">科目</span>
        {Object.entries(SUBJECT_META).map(([subject, meta]) => (
          <span
            key={subject}
            className="inline-flex items-center gap-1.5 text-[10px] text-slate-500 dark:text-slate-400"
          >
            <span className={cn("size-1.5 rounded-full", meta.solid)} />
            {subject}
          </span>
        ))}
        <span className="ml-auto hidden items-center gap-1 text-[10px] text-slate-400 sm:inline-flex">
          <Flag className="size-2.5" />
          テスト
          <CalendarClock className="ml-1 size-2.5" />
          提出期限
        </span>
      </div>
    </div>
  );
}
