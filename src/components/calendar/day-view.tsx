"use client";

import {
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Clock,
  Flag,
  Plus,
  Repeat2,
  Target,
  Timer,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Progress, ProgressRing } from "@/components/ui/progress";
import { TaskCompletionToggle } from "@/components/tasks/task-completion-toggle";
import { TaskFocusControl } from "@/components/tasks/task-focus-control";
import {
  CompletionBadge,
  PriorityBadge,
  SubjectBadge,
  TaskTypeBadge,
} from "@/components/tasks/task-badges";
import { summarizeTasks } from "@/lib/analytics";
import {
  formatDateJa,
  formatDateTimeJa,
  jstTimeOf,
  nowMinutesJst,
  timeStringToMinutes,
} from "@/lib/date";
import { SUBJECT_META } from "@/lib/constants";
import type { StudyTask } from "@/lib/types";
import {
  cn,
  formatDiff,
  formatMinutes,
  formatPercent,
} from "@/lib/utils";
import {
  taskStartTimeLabel,
  taskTargetLabel,
  taskTimeRangeLabel,
} from "@/lib/task-display";

const emptySubscribe = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

export function DayView({
  date,
  tasks,
  today,
  onOpenTask,
  onCreate,
}: {
  date: string;
  tasks: StudyTask[];
  today: string;
  onOpenTask: (task: StudyTask) => void;
  onCreate: (date: string) => void;
}) {
  const mounted = useSyncExternalStore(
    emptySubscribe,
    getClientSnapshot,
    getServerSnapshot,
  );
  const [now, setNow] = useState(() => nowMinutesJst());
  const isToday = date === today;
  const effectiveNow = mounted ? now : 0;

  useEffect(() => {
    const interval = window.setInterval(() => setNow(nowMinutesJst()), 60_000);
    return () => window.clearInterval(interval);
  }, []);

  const sorted = useMemo(
    () =>
      [...tasks].sort(
        (a, b) =>
          new Date(a.start_at).getTime() - new Date(b.start_at).getTime(),
      ),
    [tasks],
  );
  const summary = useMemo(() => summarizeTasks(sorted), [sorted]);
  const remaining = sorted.filter((task) => !task.is_completed);

  const nextTask = useMemo(() => {
    if (remaining.length === 0) return null;
    const timed = remaining.filter((task) => task.has_start_time !== false);
    if (timed.length === 0) return remaining[0];
    if (!isToday) return timed[0];
    return (
      timed.find(
        (task) =>
          timeStringToMinutes(jstTimeOf(task.start_at)) >= effectiveNow,
      ) ?? timed[0]
    );
  }, [remaining, isToday, effectiveNow]);

  const actualRatio =
    summary.plannedMinutes > 0
      ? Math.min(100, Math.round((summary.actualMinutes / summary.plannedMinutes) * 100))
      : 0;

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="p-4">
          <div className="flex items-center gap-4">
            <ProgressRing value={summary.completionRate} size={82} strokeWidth={7}>
              <span className="text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                {summary.completionRate}
                <span className="text-[10px] font-medium">%</span>
              </span>
            </ProgressRing>
            <div className="min-w-0">
              <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
                進捗率
              </p>
              <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
                {summary.completed} / {summary.total} 完了
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                未完了 {summary.incomplete}件
              </p>
            </div>
          </div>
        </Card>

        <Card className="p-4">
          <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
            予定と実績
          </p>
          <div className="mt-2 flex items-end justify-between gap-2">
            <div>
              <p className="text-[10px] text-slate-400">予定</p>
              <p className="text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                {formatMinutes(summary.plannedMinutes)}
              </p>
            </div>
            <ArrowRight className="mb-1 size-4 text-slate-300" />
            <div className="text-right">
              <p className="text-[10px] text-slate-400">実績</p>
              <p className="text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                {formatMinutes(summary.actualMinutes)}
              </p>
            </div>
          </div>
          <Progress
            value={actualRatio}
            className="mt-3"
            barClassName={
              summary.diffMinutes > 0
                ? "bg-rose-500"
                : summary.diffMinutes < 0
                  ? "bg-emerald-500"
                  : "bg-indigo-500"
            }
          />
          <p
            className={cn(
              "mt-1.5 text-[11px] font-medium tabular-nums",
              summary.diffMinutes > 0
                ? "text-rose-600 dark:text-rose-400"
                : summary.diffMinutes < 0
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-slate-500",
            )}
          >
            差分 {formatDiff(summary.diffMinutes)}
          </p>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
              次の予定
            </p>
            <Clock className="size-4 text-slate-300" />
          </div>
          {nextTask ? (
            <button
              type="button"
              onClick={() => onOpenTask(nextTask)}
              className="mt-2 block w-full rounded-lg text-left transition hover:opacity-80"
            >
              <div className="flex flex-wrap items-center gap-1">
                <SubjectBadge subject={nextTask.subject} />
                <CompletionBadge isCompleted={nextTask.is_completed} />
              </div>
              <p className="mt-1.5 truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                {nextTask.title}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                {taskTimeRangeLabel(nextTask)}
                {isToday &&
                mounted &&
                nextTask.has_start_time !== false
                  ? timeStringToMinutes(jstTimeOf(nextTask.start_at)) >
                    effectiveNow
                    ? ` ・ あと${formatMinutes(
                        timeStringToMinutes(jstTimeOf(nextTask.start_at)) -
                          effectiveNow,
                      )}`
                    : " ・ 開始時刻を過ぎています"
                  : ""}
              </p>
            </button>
          ) : (
            <div className="mt-3 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <CheckCircle2 className="size-4 text-emerald-500" />
              残りの予定はありません
            </div>
          )}
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
              残りタスク
            </p>
            <span className="text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-50">
              {remaining.length}
              <span className="ml-0.5 text-[10px] font-medium text-slate-400">
                件
              </span>
            </span>
          </div>
          {remaining.length > 0 ? (
            <div className="mt-2 space-y-1.5">
              {remaining.slice(0, 2).map((task) => (
                <button
                  key={task.id}
                  type="button"
                  onClick={() => onOpenTask(task)}
                  className="flex w-full items-center gap-1.5 rounded-md text-left text-[11px] text-slate-600 transition hover:text-indigo-600 dark:text-slate-300 dark:hover:text-indigo-300"
                >
                  <span
                    className={cn(
                      "size-1.5 shrink-0 rounded-full",
                      SUBJECT_META[task.subject].solid,
                    )}
                  />
                  <span className="truncate">{task.title}</span>
                </button>
              ))}
              {remaining.length > 2 ? (
                <p className="text-[10px] text-slate-400">
                  ほか {remaining.length - 2}件
                </p>
              ) : null}
            </div>
          ) : (
            <p className="mt-3 text-xs text-emerald-600 dark:text-emerald-400">
              すべて完了しています
            </p>
          )}
        </Card>
      </div>

      <Card>
        <CardHeader className="items-center">
          <div>
            <CardTitle>{isToday ? "今日の予定" : `${formatDateJa(date)}の予定`}</CardTitle>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              {summary.total}件の予定 ・ 完了率 {formatPercent(summary.completionRate)}
            </p>
          </div>
          <Button size="sm" variant="secondary" onClick={() => onCreate(date)}>
            <Plus className="size-3.5" />
            追加
          </Button>
        </CardHeader>
        <CardContent>
          {sorted.length === 0 ? (
            <EmptyState
              icon={<CalendarClock className="size-5" />}
              title="この日の予定はまだありません"
              description="学習する内容と時間を登録して、一日の計画を立てましょう。"
              action={
                <Button size="sm" onClick={() => onCreate(date)}>
                  <Plus className="size-3.5" />
                  予定を作成
                </Button>
              }
            />
          ) : (
            <div className="space-y-2">
              {sorted.map((task) => {
                const meta = SUBJECT_META[task.subject];
                const diff = task.actual_minutes - task.planned_minutes;
                return (
                  <div
                    key={task.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => onOpenTask(task)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        onOpenTask(task);
                      }
                    }}
                    className={cn(
                      "group flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200/80 bg-white p-3 transition hover:border-slate-300 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 dark:border-slate-800 dark:bg-slate-900/40 dark:hover:border-slate-700",
                      task.is_completed && "bg-slate-50/70 dark:bg-slate-900/20",
                    )}
                  >
                    <div className="w-14 shrink-0 text-right sm:w-16">
                      <p
                        className={cn(
                          "font-semibold tabular-nums text-slate-900 dark:text-slate-100",
                          task.has_start_time === false
                            ? "text-[10px] leading-tight text-slate-400"
                            : "text-xs",
                        )}
                      >
                        {taskStartTimeLabel(task)}
                      </p>
                      <p className="text-[10px] tabular-nums text-slate-400">
                        {task.has_start_time !== false &&
                        task.planned_minutes > 0
                          ? jstTimeOf(task.end_at)
                          : ""}
                      </p>
                    </div>
                    <span
                      className={cn(
                        "mt-0.5 h-10 w-1 shrink-0 rounded-full",
                        meta.solid,
                        task.is_completed && "opacity-40",
                      )}
                    />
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
                            task.is_completed && "text-slate-400 line-through dark:text-slate-500",
                          )}
                        >
                          {task.title}
                        </p>
                        {task.carried_over_from ? (
                          <Repeat2 className="size-3 text-indigo-500" />
                        ) : null}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1">
                        <SubjectBadge subject={task.subject} />
                        <TaskTypeBadge taskType={task.task_type} />
                        <PriorityBadge priority={task.priority} />
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-slate-500 dark:text-slate-400">
                        <span className="inline-flex items-center gap-1">
                          <Timer className="size-3" />
                          目標 {taskTargetLabel(task.planned_minutes)}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <CheckCircle2 className="size-3" />
                          実績 {formatMinutes(task.actual_minutes)}
                        </span>
                        {task.target_pages != null ? (
                          <span className="inline-flex items-center gap-1">
                            <Target className="size-3" />
                            {task.target_pages}ページ
                          </span>
                        ) : null}
                        {task.target_questions != null ? (
                          <span>{task.target_questions}問</span>
                        ) : null}
                        {task.task_type === "テスト" ? (
                          <span className="inline-flex items-center gap-1 text-rose-500">
                            <Flag className="size-3" />
                            テスト
                          </span>
                        ) : null}
                        {task.task_type === "提出期限" ? (
                          <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                            <CalendarClock className="size-3" />
                            提出期限
                          </span>
                        ) : null}
                      </div>
                      {task.memo ? (
                        <p className="mt-1 line-clamp-1 text-[10px] text-slate-400">
                          {task.memo}
                        </p>
                      ) : null}
                    </div>
                    <TaskFocusControl
                      taskId={task.id}
                      inProgressSince={task.in_progress_since}
                      isCompleted={task.is_completed}
                      targetMinutes={task.planned_minutes}
                      className="mt-0.5"
                    />
                    <div className="hidden shrink-0 text-right sm:block">
                      <p className="text-[10px] text-slate-400">差分</p>
                      <p
                        className={cn(
                          "text-xs font-semibold tabular-nums",
                          task.planned_minutes > 0 && diff > 0
                            ? "text-rose-600 dark:text-rose-400"
                            : task.planned_minutes > 0 && diff < 0
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-slate-500",
                        )}
                      >
                        {task.planned_minutes > 0 ? formatDiff(diff) : "—"}
                      </p>
                      <p className="mt-0.5 text-[9px] text-slate-400">
                        {formatDateTimeJa(task.updated_at)}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
