"use client";

import { useMemo, useState } from "react";
import { ListFilter, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input, Select } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page-header";
import { NewTaskButton } from "@/components/tasks/new-task-button";
import { TaskCompletionToggle } from "@/components/tasks/task-completion-toggle";
import { TaskDialog } from "@/components/tasks/task-dialog";
import { TaskFocusControl } from "@/components/tasks/task-focus-control";
import { TaskProgressBar } from "@/components/tasks/task-progress";
import {
  PriorityBadge,
  SubjectBadge,
  TaskTypeBadge,
} from "@/components/tasks/task-badges";
import {
  formatDateWithYearJa,
  jstDateOf,
  jstTimeOf,
  relativeDateLabel,
} from "@/lib/date";
import {
  PRIORITIES,
  SUBJECTS,
  TASK_TYPES,
  type StudyTask,
} from "@/lib/types";
import { cn, formatDiff, formatMinutes } from "@/lib/utils";
import {
  summarizeTaskProgress,
  taskStartTimeLabel,
  taskTargetLabel,
  taskTimeRangeLabel,
} from "@/lib/task-display";

type StatusFilter = "all" | "completed" | "incomplete";
type SortOrder = "asc" | "desc";

export function TasksExplorer({ tasks }: { tasks: StudyTask[] }) {
  const [search, setSearch] = useState("");
  const [subject, setSubject] = useState("all");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [taskType, setTaskType] = useState("all");
  const [priority, setPriority] = useState("all");
  const [sort, setSort] = useState<SortOrder>("asc");
  const [selected, setSelected] = useState<StudyTask | null>(null);

  const filtered = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    const result = tasks.filter((task) => {
      if (subject !== "all" && task.subject !== subject) return false;
      if (status === "completed" && !task.is_completed) return false;
      if (status === "incomplete" && task.is_completed) return false;
      if (taskType !== "all" && task.task_type !== taskType) return false;
      if (priority !== "all" && task.priority !== priority) return false;
      if (keyword) {
        const haystack = `${task.title} ${task.memo ?? ""} ${task.subject}`.toLowerCase();
        if (!haystack.includes(keyword)) return false;
      }
      return true;
    });

    result.sort((a, b) => {
      const diff =
        new Date(a.start_at).getTime() - new Date(b.start_at).getTime();
      return sort === "asc" ? diff : -diff;
    });
    return result;
  }, [tasks, search, subject, status, taskType, priority, sort]);

  const grouped = useMemo(() => {
    const map = new Map<string, StudyTask[]>();
    for (const task of filtered) {
      const date = jstDateOf(task.start_at);
      const list = map.get(date) ?? [];
      list.push(task);
      map.set(date, list);
    }
    return Array.from(map.entries());
  }, [filtered]);

  const hasFilters =
    search.trim() !== "" ||
    subject !== "all" ||
    status !== "all" ||
    taskType !== "all" ||
    priority !== "all";

  function resetFilters() {
    setSearch("");
    setSubject("all");
    setStatus("all");
    setTaskType("all");
    setPriority("all");
    setSort("asc");
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Tasks"
        title="タスク一覧"
        description="登録した学習予定をまとめて確認・検索できます。行をクリックすると詳細と実績を編集できます。"
        actions={<NewTaskButton />}
      />

      <Card>
        <CardContent className="p-3 sm:p-4">
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="タイトル・メモ・科目で検索"
                className="pl-9 pr-9"
                aria-label="タスクを検索"
              />
              {search ? (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  aria-label="検索をクリア"
                  className="absolute right-2 top-1/2 inline-flex size-6 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
                >
                  <X className="size-3.5" />
                </button>
              ) : null}
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:flex">
              <Select
                value={subject}
                onChange={(event) => setSubject(event.target.value)}
                aria-label="科目で絞り込み"
                className="min-w-0 lg:w-28"
              >
                <option value="all">すべての科目</option>
                {SUBJECTS.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </Select>
              <Select
                value={status}
                onChange={(event) =>
                  setStatus(event.target.value as StatusFilter)
                }
                aria-label="完了状態で絞り込み"
                className="min-w-0 lg:w-28"
              >
                <option value="all">すべての状態</option>
                <option value="incomplete">未完了</option>
                <option value="completed">完了</option>
              </Select>
              <Select
                value={taskType}
                onChange={(event) => setTaskType(event.target.value)}
                aria-label="種類で絞り込み"
                className="min-w-0 lg:w-28"
              >
                <option value="all">すべての種類</option>
                {TASK_TYPES.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </Select>
              <Select
                value={priority}
                onChange={(event) => setPriority(event.target.value)}
                aria-label="優先度で絞り込み"
                className="min-w-0 lg:w-28"
              >
                <option value="all">すべての優先度</option>
                {PRIORITIES.map((item) => (
                  <option key={item} value={item}>
                    優先度 {item}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
              <ListFilter className="size-3.5" />
              <span>
                {filtered.length}件 / 全{tasks.length}件
              </span>
              {hasFilters ? (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-400"
                >
                  条件をリセット
                </button>
              ) : null}
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] text-slate-400">並び順</span>
              <Select
                value={sort}
                onChange={(event) => setSort(event.target.value as SortOrder)}
                aria-label="並び順"
                className="h-8 w-24 text-xs"
              >
                <option value="asc">日付の古い順</option>
                <option value="desc">日付の新しい順</option>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Search className="size-5" />}
          title={hasFilters ? "条件に一致するタスクがありません" : "タスクがまだありません"}
          description={
            hasFilters
              ? "検索条件を変更するか、条件をリセットしてください。"
              : "最初の学習予定を作成して、計画を始めましょう。"
          }
          action={
            hasFilters ? (
              <Button variant="secondary" size="sm" onClick={resetFilters}>
                条件をリセット
              </Button>
            ) : (
              <NewTaskButton size="sm" />
            )
          }
        />
      ) : (
        <div className="space-y-5">
          {grouped.map(([date, dayTasks]) => {
            const dayProgress = summarizeTaskProgress(dayTasks);
            return (
              <div key={date}>
                <div className="sticky top-14 z-10 -mx-1 mb-2 flex items-center justify-between gap-2 bg-[var(--background)]/95 px-1 py-1.5 backdrop-blur lg:top-0">
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                      {formatDateWithYearJa(date)}
                    </h2>
                    <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[9px] font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                      {relativeDateLabel(date)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div
                      className="hidden h-1.5 w-24 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800 sm:block"
                      role="progressbar"
                      aria-valuenow={dayProgress.minutesPercent}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label={`この日の進度 ${dayProgress.minutesPercent}%`}
                    >
                      <div
                        className={cn(
                          "h-full rounded-full transition-all duration-500",
                          dayProgress.completed === dayProgress.total
                            ? "bg-emerald-500"
                            : "bg-indigo-500",
                        )}
                        style={{ width: `${dayProgress.minutesPercent}%` }}
                      />
                    </div>
                    <span className="text-[10px] tabular-nums text-slate-400">
                      {dayProgress.completed}/{dayProgress.total} 完了（
                      {dayProgress.minutesPercent}%）
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  {dayTasks.map((task) => {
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
                          "group flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200/80 bg-white p-3 transition hover:border-slate-300 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 dark:border-slate-800 dark:bg-slate-900/60 dark:hover:border-slate-700",
                          task.is_completed &&
                            "border-emerald-200/70 bg-emerald-50/40 dark:border-emerald-400/20 dark:bg-emerald-400/5",
                          task.in_progress_since &&
                            "border-emerald-300 ring-1 ring-emerald-200 dark:border-emerald-400/40 dark:ring-emerald-400/20",
                        )}
                      >
                        <div className="hidden w-14 shrink-0 pt-0.5 text-right sm:block">
                          <p className="text-xs font-semibold tabular-nums text-slate-800 dark:text-slate-100">
                            {taskStartTimeLabel(task)}
                          </p>
                          <p className="text-[10px] tabular-nums text-slate-400">
                            {task.has_start_time !== false &&
                            task.planned_minutes > 0
                              ? jstTimeOf(task.end_at)
                              : ""}
                          </p>
                        </div>
                        <TaskCompletionToggle
                          taskId={task.id}
                          isCompleted={task.is_completed}
                          className="mt-0.5"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <p
                              className={cn(
                                "truncate text-sm font-semibold text-slate-900 dark:text-slate-100",
                                task.is_completed &&
                                  "text-slate-400 line-through dark:text-slate-500",
                              )}
                            >
                              {task.title}
                            </p>
                            {task.task_type !== "通常課題" ? (
                              <TaskTypeBadge taskType={task.task_type} />
                            ) : null}
                            {task.in_progress_since ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-600 dark:text-emerald-400">
                                <span className="size-1.5 animate-pulse rounded-full bg-emerald-500" />
                                取り掛かり中
                              </span>
                            ) : null}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-1">
                            <SubjectBadge subject={task.subject} />
                            <PriorityBadge priority={task.priority} />
                            <span className="text-[10px] text-slate-400 sm:hidden">
                              {taskTimeRangeLabel(task)}
                            </span>
                          </div>
                          {task.memo ? (
                            <p className="mt-1 line-clamp-1 text-[10px] text-slate-400">
                              {task.memo}
                            </p>
                          ) : null}
                          <TaskProgressBar task={task} className="mt-2 max-w-md" />
                          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10px] text-slate-500 dark:text-slate-400 sm:hidden">
                            <span>目標 {taskTargetLabel(task.planned_minutes)}</span>
                            <span>実績 {formatMinutes(task.actual_minutes)}</span>
                            <span
                              className={cn(
                                "font-medium tabular-nums",
                                task.planned_minutes > 0 && diff > 0
                                  ? "text-rose-600 dark:text-rose-400"
                                  : task.planned_minutes > 0 && diff < 0
                                    ? "text-emerald-600 dark:text-emerald-400"
                                    : "",
                              )}
                            >
                              {task.planned_minutes > 0
                                ? formatDiff(diff)
                                : "—"}
                            </span>
                          </div>
                        </div>
                        <TaskFocusControl
                          taskId={task.id}
                          inProgressSince={task.in_progress_since}
                          isCompleted={task.is_completed}
                          targetMinutes={task.planned_minutes}
                          className="mt-0.5"
                        />
                        <div className="hidden shrink-0 text-right sm:block">
                          <p className="text-[10px] text-slate-400">
                            目標 {taskTargetLabel(task.planned_minutes)}
                          </p>
                          <p className="text-[10px] text-slate-400">
                            実績 {formatMinutes(task.actual_minutes)}
                          </p>
                          <p
                            className={cn(
                              "mt-0.5 text-[11px] font-semibold tabular-nums",
                              task.planned_minutes > 0 && diff > 0
                                ? "text-rose-600 dark:text-rose-400"
                                : task.planned_minutes > 0 && diff < 0
                                  ? "text-emerald-600 dark:text-emerald-400"
                                  : "text-slate-500",
                            )}
                          >
                            {task.planned_minutes > 0
                              ? formatDiff(diff)
                              : "—"}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <TaskDialog
        open={selected !== null}
        onClose={() => setSelected(null)}
        task={selected}
      />
    </div>
  );
}
