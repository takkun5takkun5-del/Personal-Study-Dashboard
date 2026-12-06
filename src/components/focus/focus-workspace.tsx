"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  PartyPopper,
  Play,
  SkipForward,
  Square,
  Timer,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { NewTaskButton } from "@/components/tasks/new-task-button";
import { TaskCompletionToggle } from "@/components/tasks/task-completion-toggle";
import { TaskProgressBar } from "@/components/tasks/task-progress";
import {
  PriorityBadge,
  SubjectBadge,
  TaskTypeBadge,
} from "@/components/tasks/task-badges";
import { SUBJECT_META } from "@/lib/constants";
import {
  setTaskCompletion,
  startTaskFocus,
  stopTaskFocus,
} from "@/lib/actions/tasks";
import {
  formatStopwatch,
  summarizeTaskProgress,
  taskTargetLabel,
  taskTimeRangeLabel,
} from "@/lib/task-display";
import type { StudyTask } from "@/lib/types";
import { cn, formatMinutes } from "@/lib/utils";

function secondsSince(iso: string | null, now: number): number {
  if (!iso) return 0;
  const started = new Date(iso).getTime();
  if (Number.isNaN(started)) return 0;
  return Math.max(0, Math.floor((now - started) / 1000));
}

function sortForFocus(tasks: StudyTask[]): StudyTask[] {
  return [...tasks].sort((a, b) => {
    const rank = (task: StudyTask) =>
      task.in_progress_since ? 0 : task.is_completed ? 2 : 1;
    const rankDiff = rank(a) - rank(b);
    if (rankDiff !== 0) return rankDiff;
    return new Date(a.start_at).getTime() - new Date(b.start_at).getTime();
  });
}

const RING_RADIUS = 84;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export function FocusWorkspace({
  tasks,
  today,
}: {
  tasks: StudyTask[];
  today: string;
}) {
  const router = useRouter();
  const sorted = useMemo(() => sortForFocus(tasks), [tasks]);
  const summary = useMemo(() => summarizeTaskProgress(tasks), [tasks]);
  const [selectedId, setSelectedId] = useState<string | null>(
    () =>
      sorted.find((task) => task.in_progress_since)?.id ??
      sorted.find((task) => !task.is_completed)?.id ??
      sorted[0]?.id ??
      null,
  );
  const [now, setNow] = useState(() => Date.now());
  const [pending, startTransition] = useTransition();

  const selected =
    sorted.find((task) => task.id === selectedId) ?? sorted[0] ?? null;
  const anyRunning = sorted.some((task) => task.in_progress_since);

  useEffect(() => {
    if (!anyRunning) return;
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [anyRunning]);

  if (sorted.length === 0) {
    return (
      <EmptyState
        icon={<Timer className="size-5" />}
        title="今日のタスクはまだありません"
        description="今日やる学習タスクを作成すると、ここで選んで大きなタイマーで取り掛かれます。"
        action={
          <NewTaskButton
            initialDate={today}
            label="今日のタスクを作成"
            size="sm"
          />
        }
      />
    );
  }

  const sessionSeconds = selected
    ? secondsSince(selected.in_progress_since, now)
    : 0;
  const totalSeconds = selected
    ? selected.actual_minutes * 60 + sessionSeconds
    : 0;
  const targetSeconds = selected ? selected.planned_minutes * 60 : 0;
  const percent =
    targetSeconds > 0
      ? Math.min(100, (totalSeconds / targetSeconds) * 100)
      : selected?.is_completed
        ? 100
        : 0;
  const overTarget = targetSeconds > 0 && totalSeconds > targetSeconds;
  const remainingSeconds = Math.max(0, targetSeconds - totalSeconds);
  const running = Boolean(selected?.in_progress_since);
  const allCompleted = summary.completed === summary.total;

  function runAction(action: () => Promise<{ ok: boolean; message?: string; error?: string }>) {
    startTransition(async () => {
      const result = await action();
      if (!result.ok) {
        toast.error(result.error ?? "操作に失敗しました");
        return;
      }
      if (result.message) toast.success(result.message);
      setNow(Date.now());
      router.refresh();
    });
  }

  function selectNextIncomplete() {
    if (!selected) return;
    const index = sorted.findIndex((task) => task.id === selected.id);
    const next =
      sorted.slice(index + 1).find((task) => !task.is_completed) ??
      sorted.find((task) => !task.is_completed && task.id !== selected.id);
    if (next) setSelectedId(next.id);
  }

  return (
    <div className="space-y-5">
      <Card>
        <CardContent className="p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                今日の進度
              </p>
              <p className="mt-0.5 text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                {summary.completed}/{summary.total} 完了
                <span className="ml-2 text-sm font-medium text-slate-400">
                  実績 {formatMinutes(summary.actualMinutes)}
                  {summary.targetMinutes > 0
                    ? ` / 目標 ${formatMinutes(summary.targetMinutes)}`
                    : ""}
                </span>
              </p>
            </div>
            <span className="text-2xl font-semibold tabular-nums text-indigo-600 dark:text-indigo-400">
              {summary.minutesPercent}%
            </span>
          </div>
          <div
            className="mt-3 h-2.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"
            role="progressbar"
            aria-valuenow={summary.minutesPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={`今日の進度 ${summary.minutesPercent}%`}
          >
            <div
              className={cn(
                "h-full rounded-full transition-all duration-500",
                allCompleted ? "bg-emerald-500" : "bg-indigo-500",
              )}
              style={{ width: `${summary.minutesPercent}%` }}
            />
          </div>
          {allCompleted ? (
            <p className="mt-3 flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
              <PartyPopper className="size-3.5" />
              今日のタスクはすべて完了です。お疲れさまでした！
            </p>
          ) : (
            <p className="mt-2 text-[11px] text-slate-400">
              残り {summary.total - summary.completed} 件
            </p>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_420px]">
        {/* 大きなタイマー（モバイルでは先頭） */}
        <Card className="order-first lg:order-last">
          <CardContent className="flex flex-col items-center p-5">
            {selected ? (
              <>
                <div className="w-full text-center">
                  <div className="flex flex-wrap items-center justify-center gap-1.5">
                    <SubjectBadge subject={selected.subject} />
                    {selected.task_type !== "通常課題" ? (
                      <TaskTypeBadge taskType={selected.task_type} />
                    ) : null}
                    <PriorityBadge priority={selected.priority} />
                    {running ? (
                      <Badge variant="success" className="text-[9px]">
                        取り掛かり中
                      </Badge>
                    ) : selected.is_completed ? (
                      <Badge variant="success" className="text-[9px]">
                        完了
                      </Badge>
                    ) : null}
                  </div>
                  <h2
                    className={cn(
                      "mt-2 text-lg font-semibold text-slate-900 dark:text-slate-50",
                      selected.is_completed &&
                        "text-slate-400 line-through dark:text-slate-500",
                    )}
                  >
                    {selected.title}
                  </h2>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    {taskTimeRangeLabel(selected)} ・ 目標{" "}
                    {taskTargetLabel(selected.planned_minutes)}
                  </p>
                </div>

                <div className="relative mt-4">
                  <svg
                    width="220"
                    height="220"
                    viewBox="0 0 220 220"
                    className="-rotate-90"
                    aria-hidden="true"
                  >
                    <circle
                      cx="110"
                      cy="110"
                      r={RING_RADIUS}
                      fill="none"
                      strokeWidth="12"
                      className="stroke-slate-100 dark:stroke-slate-800"
                    />
                    <circle
                      cx="110"
                      cy="110"
                      r={RING_RADIUS}
                      fill="none"
                      strokeWidth="12"
                      strokeLinecap="round"
                      strokeDasharray={RING_CIRCUMFERENCE}
                      strokeDashoffset={
                        RING_CIRCUMFERENCE * (1 - percent / 100)
                      }
                      className={cn(
                        "transition-all duration-500",
                        selected.is_completed || running
                          ? "stroke-emerald-500"
                          : overTarget
                            ? "stroke-rose-400"
                            : "stroke-indigo-500",
                      )}
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <p className="font-mono text-5xl font-semibold tabular-nums tracking-tight text-slate-900 dark:text-slate-50">
                      {formatStopwatch(totalSeconds)}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-400">
                      {running
                        ? `セッション ${formatStopwatch(sessionSeconds)}`
                        : "累計の実績"}
                    </p>
                    {targetSeconds > 0 ? (
                      <p
                        className={cn(
                          "mt-0.5 text-[11px] font-medium",
                          overTarget
                            ? "text-rose-500"
                            : "text-slate-500 dark:text-slate-400",
                        )}
                      >
                        {overTarget
                          ? `目標を ${formatMinutes((totalSeconds - targetSeconds) / 60)} 超過`
                          : `目標まで残り ${formatMinutes(remainingSeconds / 60)}`}
                      </p>
                    ) : (
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        目標時間は未設定
                      </p>
                    )}
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  {selected.is_completed ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                      <CheckCircle2 className="size-4" />
                      完了済み
                    </span>
                  ) : running ? (
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() =>
                        runAction(() => stopTaskFocus(selected.id))
                      }
                      disabled={pending}
                    >
                      <Square className="size-4" />
                      終了して実績に追加
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      onClick={() =>
                        runAction(() => startTaskFocus(selected.id))
                      }
                      disabled={pending}
                    >
                      <Play className="size-4" />
                      取り掛かり開始
                    </Button>
                  )}
                  {!selected.is_completed ? (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() =>
                        runAction(async () => {
                          const result = await setTaskCompletion(
                            selected.id,
                            true,
                          );
                          if (result.ok) selectNextIncomplete();
                          return result;
                        })
                      }
                      disabled={pending}
                    >
                      <CheckCircle2 className="size-4" />
                      完了にする
                    </Button>
                  ) : null}
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={selectNextIncomplete}
                    disabled={pending || allCompleted}
                  >
                    <SkipForward className="size-4" />
                    次のタスクへ
                  </Button>
                </div>
                <p className="mt-3 text-center text-[10px] leading-relaxed text-slate-400">
                  画面を閉じても計測は続きます。終了すると経過時間が実績へ自動で加算されます。
                </p>
              </>
            ) : null}
          </CardContent>
        </Card>

        {/* 今日のタスク一覧 */}
        <div>
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              今日のタスク
            </h2>
            <Link
              href="/tasks"
              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-400"
            >
              すべてのタスクを見る
              <ArrowRight className="size-3.5" />
            </Link>
          </div>
          <div className="space-y-1.5">
            {sorted.map((task) => {
              const isSelected = selected?.id === task.id;
              const taskRunning = Boolean(task.in_progress_since);
              return (
                <div
                  key={task.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedId(task.id)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      setSelectedId(task.id);
                    }
                  }}
                  aria-pressed={isSelected}
                  className={cn(
                    "flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40",
                    isSelected
                      ? "border-indigo-300 bg-indigo-50/50 ring-1 ring-indigo-200 dark:border-indigo-400/40 dark:bg-indigo-400/5 dark:ring-indigo-400/20"
                      : "border-slate-200/80 bg-white hover:border-slate-300 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900/60 dark:hover:border-slate-700",
                    task.is_completed &&
                      "border-emerald-200/70 bg-emerald-50/40 dark:border-emerald-400/20 dark:bg-emerald-400/5",
                    taskRunning &&
                      "border-emerald-300 ring-1 ring-emerald-200 dark:border-emerald-400/40 dark:ring-emerald-400/20",
                  )}
                >
                  <span
                    className={cn(
                      "mt-1 h-10 w-1 shrink-0 rounded-full",
                      task.is_completed
                        ? "bg-emerald-400"
                        : SUBJECT_META[task.subject].solid,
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
                          task.is_completed &&
                            "text-slate-400 line-through dark:text-slate-500",
                        )}
                      >
                        {task.title}
                      </p>
                      {taskRunning ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-600 dark:text-emerald-400">
                          <span className="size-1.5 animate-pulse rounded-full bg-emerald-500" />
                          計測中 {formatStopwatch(secondsSince(task.in_progress_since, now))}
                        </span>
                      ) : null}
                      {task.task_type !== "通常課題" ? (
                        <TaskTypeBadge taskType={task.task_type} />
                      ) : null}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1">
                      <SubjectBadge subject={task.subject} />
                      <span className="text-[10px] text-slate-400">
                        {taskTimeRangeLabel(task)}
                      </span>
                    </div>
                    <TaskProgressBar task={task} className="mt-2" />
                  </div>
                  {isSelected ? (
                    <Timer className="mt-1 size-4 shrink-0 text-indigo-500" />
                  ) : null}
                </div>
              );
            })}
          </div>
          <div className="mt-3">
            <NewTaskButton
              initialDate={today}
              label="今日のタスクを追加"
              variant="ghost"
              size="sm"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
