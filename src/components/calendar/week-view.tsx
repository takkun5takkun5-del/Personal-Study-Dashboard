"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { CalendarClock, Flag, MousePointerClick } from "lucide-react";
import {
  getWeekDays,
  jstDateOf,
  jstTimeOf,
  minutesToTimeString,
  nowMinutesJst,
  snapMinutes,
  weekdayLabel,
} from "@/lib/date";
import { SUBJECT_META } from "@/lib/constants";
import type { StudyTask } from "@/lib/types";
import { cn } from "@/lib/utils";

const HOUR_HEIGHT = 56;
const DAY_HEIGHT = 24 * HOUR_HEIGHT;
const SNAP = 15;

const emptySubscribe = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

function minutesOf(iso: string): number {
  const [hours, minutes] = jstTimeOf(iso).split(":").map(Number);
  return hours * 60 + minutes;
}

function durationOf(task: StudyTask): number {
  const start = minutesOf(task.start_at);
  const end = minutesOf(task.end_at);
  return task.planned_minutes > 0
    ? task.planned_minutes
    : Math.max(15, end > start ? end - start : 60);
}

type PositionedTask = {
  task: StudyTask;
  left: number;
  width: number;
};

function layoutDayTasks(tasks: StudyTask[]): PositionedTask[] {
  const sorted = [...tasks].sort(
    (a, b) =>
      new Date(a.start_at).getTime() - new Date(b.start_at).getTime() ||
      new Date(a.end_at).getTime() - new Date(b.end_at).getTime(),
  );

  const result: PositionedTask[] = [];
  let group: StudyTask[] = [];
  let groupEnd = 0;

  function flush() {
    if (group.length === 0) return;
    const columns: StudyTask[][] = [];
    for (const task of group) {
      let placed = false;
      for (const column of columns) {
        const last = column[column.length - 1];
        if (new Date(last.end_at).getTime() <= new Date(task.start_at).getTime()) {
          column.push(task);
          placed = true;
          break;
        }
      }
      if (!placed) columns.push([task]);
    }
    const width = 100 / columns.length;
    columns.forEach((column, columnIndex) => {
      for (const task of column) {
        result.push({ task, left: columnIndex * width, width });
      }
    });
    group = [];
    groupEnd = 0;
  }

  for (const task of sorted) {
    const start = new Date(task.start_at).getTime();
    const end = new Date(task.end_at).getTime();
    if (group.length > 0 && start >= groupEnd) flush();
    group.push(task);
    groupEnd = Math.max(groupEnd, end);
  }
  flush();

  return result;
}

export function WeekView({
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
  onCreate: (date: string, startTime?: string) => void;
  onOpenDay: (date: string) => void;
  onMoveTask: (id: string, date: string, startTime?: string) => void;
}) {
  const days = useMemo(() => getWeekDays(date), [date]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const mounted = useSyncExternalStore(
    emptySubscribe,
    getClientSnapshot,
    getServerSnapshot,
  );
  const [nowMinutes, setNowMinutes] = useState(() => nowMinutesJst());
  const [dropPreview, setDropPreview] = useState<{
    date: string;
    minutes: number;
  } | null>(null);

  const taskMap = useMemo(
    () => new Map(tasks.map((task) => [task.id, task])),
    [tasks],
  );

  const byDate = useMemo(() => {
    const map = new Map<string, StudyTask[]>();
    for (const task of tasks) {
      const key = jstDateOf(task.start_at);
      const list = map.get(key) ?? [];
      list.push(task);
      map.set(key, list);
    }
    return map;
  }, [tasks]);

  const unscheduledByDay = useMemo(
    () =>
      days.map((day) =>
        (byDate.get(day) ?? []).filter(
          (task) => task.has_start_time === false,
        ),
      ),
    [days, byDate],
  );
  const hasUnscheduled = unscheduledByDay.some((list) => list.length > 0);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 7 * HOUR_HEIGHT;
    }
  }, []);

  useEffect(() => {
    const interval = window.setInterval(
      () => setNowMinutes(nowMinutesJst()),
      60_000,
    );
    return () => window.clearInterval(interval);
  }, []);

  function minutesFromPointer(event: React.MouseEvent<HTMLDivElement>): number {
    const rect = event.currentTarget.getBoundingClientRect();
    const offset = Math.max(0, event.clientY - rect.top);
    return Math.min(
      24 * 60 - SNAP,
      Math.max(0, snapMinutes((offset / HOUR_HEIGHT) * 60, SNAP)),
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm shadow-slate-900/[0.03] dark:border-slate-800 dark:bg-slate-900/70">
      <div className="flex items-center justify-between gap-2 border-b border-slate-200/80 px-4 py-2 dark:border-slate-800">
        <p className="text-[10px] text-slate-400 sm:hidden">
          横にスクロールできます
        </p>
        <p className="hidden items-center gap-1 text-[10px] text-slate-400 sm:flex">
          <MousePointerClick className="size-3" />
          空き時間をクリックして予定を作成・ドラッグで移動
        </p>
        <div className="hidden items-center gap-3 text-[10px] text-slate-400 sm:flex">
          <span className="inline-flex items-center gap-1">
            <Flag className="size-2.5" />
            テスト
          </span>
          <span className="inline-flex items-center gap-1">
            <CalendarClock className="size-2.5" />
            提出期限
          </span>
        </div>
      </div>

      <div className="overflow-x-auto">
        <div className="min-w-[840px]">
          <div className="grid grid-cols-[56px_repeat(7,minmax(0,1fr))] border-b border-slate-200/80 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-900/40">
            <div />
            {days.map((day) => {
              const isToday = day === today;
              const dayTasks = byDate.get(day) ?? [];
              const weekday = weekdayLabel(day);
              const dayIndex = days.indexOf(day);
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => onOpenDay(day)}
                  className={cn(
                    "border-l border-slate-200/70 px-1 py-2 text-center transition hover:bg-slate-100/70 dark:border-slate-800 dark:hover:bg-slate-800/50",
                    isToday && "bg-indigo-50/60 dark:bg-indigo-500/10",
                  )}
                >
                  <p
                    className={cn(
                      "text-[10px] font-medium",
                      dayIndex === 0
                        ? "text-rose-500"
                        : dayIndex === 6
                          ? "text-blue-500"
                          : "text-slate-400",
                    )}
                  >
                    {weekday}
                  </p>
                  <p
                    className={cn(
                      "mx-auto mt-0.5 flex size-6 items-center justify-center rounded-full text-xs font-semibold",
                      isToday
                        ? "bg-indigo-600 text-white"
                        : "text-slate-700 dark:text-slate-200",
                    )}
                  >
                    {Number(day.slice(8, 10))}
                  </p>
                  <p className="mt-0.5 text-[9px] text-slate-400">
                    {dayTasks.length > 0 ? `${dayTasks.length}件` : "—"}
                  </p>
                </button>
              );
            })}
          </div>

          {hasUnscheduled ? (
            <div className="grid grid-cols-[56px_repeat(7,minmax(0,1fr))] border-b border-slate-200/80 bg-amber-50/50 dark:border-slate-800 dark:bg-amber-400/5">
              <div className="px-1 py-1.5 text-[9px] font-medium leading-tight text-amber-600 dark:text-amber-400">
                時間未設定
              </div>
              {days.map((day, index) => {
                const list = unscheduledByDay[index];
                return (
                  <div
                    key={day}
                    className="min-w-0 space-y-0.5 border-l border-slate-200/70 p-1 dark:border-slate-800"
                  >
                    {list.slice(0, 2).map((task) => {
                      const meta = SUBJECT_META[task.subject];
                      return (
                        <button
                          key={task.id}
                          type="button"
                          draggable
                          onDragStart={(event) => {
                            event.stopPropagation();
                            event.dataTransfer.setData(
                              "text/task-id",
                              task.id,
                            );
                            event.dataTransfer.effectAllowed = "move";
                          }}
                          onClick={(event) => {
                            event.stopPropagation();
                            onOpenTask(task);
                          }}
                          title={`${task.title}（時間未設定）`}
                          className={cn(
                            "flex w-full items-center gap-1 rounded border px-1 py-0.5 text-left text-[9px] leading-tight transition hover:shadow-sm",
                            meta.chip,
                            task.is_completed &&
                              "opacity-55 line-through",
                          )}
                        >
                          <span
                            className={cn(
                              "size-1.5 shrink-0 rounded-full",
                              meta.solid,
                            )}
                          />
                          <span className="truncate font-medium">
                            {task.title}
                          </span>
                        </button>
                      );
                    })}
                    {list.length > 2 ? (
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          onOpenDay(day);
                        }}
                        className="block w-full rounded px-1 py-0.5 text-left text-[9px] font-medium text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-300"
                      >
                        +{list.length - 2}件
                      </button>
                    ) : null}
                  </div>
                );
              })}
            </div>
          ) : null}

          <div
            ref={scrollRef}
            className="grid max-h-[660px] grid-cols-[56px_repeat(7,minmax(0,1fr))] overflow-y-auto"
          >
            <div className="relative" style={{ height: DAY_HEIGHT }}>
              {Array.from({ length: 24 }, (_, hour) => (
                <span
                  key={hour}
                  className="absolute right-2 -translate-y-1/2 text-[10px] tabular-nums text-slate-400"
                  style={{ top: hour * HOUR_HEIGHT }}
                >
                  {String(hour).padStart(2, "0")}:00
                </span>
              ))}
            </div>

            {days.map((day) => {
              const dayTasks = (byDate.get(day) ?? []).filter(
                (task) => task.has_start_time !== false,
              );
              const isToday = day === today;
              return (
                <div
                  key={day}
                  onClick={(event) => {
                    if (event.target !== event.currentTarget) return;
                    onCreate(day, minutesToTimeString(minutesFromPointer(event)));
                  }}
                  onDragOver={(event) => {
                    event.preventDefault();
                    const minutes = minutesFromPointer(event);
                    setDropPreview({ date: day, minutes });
                  }}
                  onDragLeave={(event) => {
                    if (event.currentTarget.contains(event.relatedTarget as Node)) {
                      return;
                    }
                    setDropPreview((current) =>
                      current?.date === day ? null : current,
                    );
                  }}
                  onDrop={(event) => {
                    event.preventDefault();
                    const id = event.dataTransfer.getData("text/task-id");
                    const minutes = minutesFromPointer(event);
                    setDropPreview(null);
                    if (!id) return;
                    const task = taskMap.get(id);
                    const duration = task ? durationOf(task) : 60;
                    const start = Math.min(24 * 60 - duration, minutes);
                    onMoveTask(
                      id,
                      day,
                      minutesToTimeString(Math.max(0, start)),
                    );
                  }}
                  className={cn(
                    "relative cursor-pointer border-l border-slate-200/70 dark:border-slate-800",
                    isToday && "bg-indigo-50/25 dark:bg-indigo-500/[0.04]",
                  )}
                  style={{
                    height: DAY_HEIGHT,
                    backgroundImage:
                      "repeating-linear-gradient(to bottom, var(--line) 0px, var(--line) 1px, transparent 1px, transparent 56px)",
                  }}
                >
                  {layoutDayTasks(dayTasks).map(({ task, left, width }) => {
                    const start = minutesOf(task.start_at);
                    let end = minutesOf(task.end_at);
                    if (end <= start) end = 24 * 60;
                    const top = (start / 60) * HOUR_HEIGHT;
                    const height = Math.max(
                      24,
                      ((end - start) / 60) * HOUR_HEIGHT,
                    );
                    const meta = SUBJECT_META[task.subject];
                    const compact = height < 42;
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
                        className={cn(
                          "absolute z-10 overflow-hidden rounded-md border px-1.5 py-1 text-left text-[10px] leading-tight shadow-sm transition hover:z-20 hover:shadow-md",
                          meta.chip,
                          task.is_completed && "opacity-55",
                          task.task_type !== "通常課題" &&
                            "ring-1 ring-inset ring-slate-400/30",
                        )}
                        style={{
                          top: `${top}px`,
                          height: `${height}px`,
                          left: `calc(${left}% + 2px)`,
                          width: `calc(${width}% - 4px)`,
                        }}
                        title={`${jstTimeOf(task.start_at)}–${jstTimeOf(task.end_at)} ${task.title}`}
                      >
                        <span
                          className={cn(
                            "flex items-center gap-1 font-semibold tabular-nums",
                            task.is_completed && "line-through",
                          )}
                        >
                          <span
                            className={cn("size-1.5 rounded-full", meta.solid)}
                          />
                          {jstTimeOf(task.start_at)}
                          {task.task_type === "テスト" ? (
                            <Flag className="ml-auto size-2.5" />
                          ) : task.task_type === "提出期限" ? (
                            <CalendarClock className="ml-auto size-2.5" />
                          ) : null}
                        </span>
                        {!compact ? (
                          <span
                            className={cn(
                              "mt-0.5 block overflow-hidden text-[10px] font-medium",
                              task.is_completed && "line-through",
                            )}
                          >
                            {task.title}
                          </span>
                        ) : null}
                      </button>
                    );
                  })}

                  {mounted &&
                  isToday &&
                  nowMinutes >= 0 &&
                  nowMinutes <= 24 * 60 ? (
                    <div
                      className="pointer-events-none absolute left-0 right-0 z-20 border-t-2 border-rose-500"
                      style={{ top: `${(nowMinutes / 60) * HOUR_HEIGHT}px` }}
                    >
                      <span className="absolute -left-0.5 -top-[5px] size-2 rounded-full bg-rose-500" />
                    </div>
                  ) : null}

                  {dropPreview?.date === day ? (
                    <div
                      className="pointer-events-none absolute left-0 right-0 z-20 border-t-2 border-dashed border-indigo-500"
                      style={{
                        top: `${(dropPreview.minutes / 60) * HOUR_HEIGHT}px`,
                      }}
                    />
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
