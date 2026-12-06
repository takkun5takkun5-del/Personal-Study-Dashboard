"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Loader2,
  NotebookPen,
  Repeat2,
  Save,
  Timer,
  TrendingUp,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Input, Label, Textarea } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import {
  CompletionBadge,
  SubjectBadge,
  TaskTypeBadge,
} from "@/components/tasks/task-badges";
import { carryOverTask, saveReview } from "@/lib/actions/reviews";
import { taskTimeDiff, summarizeTasks } from "@/lib/analytics";
import {
  addDaysToDateString,
  formatDateWithYearJa,
  relativeDateLabel,
  todayJst,
} from "@/lib/date";
import {
  POSTPONE_REASONS,
  type PostponeReason,
  type ReviewWithDetails,
  type StudyTask,
} from "@/lib/types";
import {
  cn,
  formatDiff,
  formatMinutes,
  formatPercent,
} from "@/lib/utils";
import { taskTargetLabel, taskTimeRangeLabel } from "@/lib/task-display";

type DetailState = {
  reasons: PostponeReason[];
  reasonDetail: string;
  targetDate: string;
  plannedMinutes: string;
};

function buildDetails(
  tasks: StudyTask[],
  review: ReviewWithDetails | null,
  date: string,
): Record<string, DetailState> {
  const byTask = new Map(
    (review?.details ?? []).map((detail) => [detail.task_id, detail]),
  );
  const result: Record<string, DetailState> = {};
  for (const task of tasks) {
    const existing = byTask.get(task.id);
    result[task.id] = {
      reasons: (existing?.postponed_reason ?? []) as PostponeReason[],
      reasonDetail: existing?.postponed_reason_detail ?? "",
      targetDate: addDaysToDateString(date, 1),
      plannedMinutes: String(task.planned_minutes),
    };
  }
  return result;
}

export function ReviewClient({
  date,
  tasks,
  review,
}: {
  date: string;
  tasks: StudyTask[];
  review: ReviewWithDetails | null;
}) {
  const router = useRouter();
  const today = todayJst();
  const [isPending, startTransition] = useTransition();
  const [summary, setSummary] = useState(review?.summary ?? "");
  const [details, setDetails] = useState<Record<string, DetailState>>(() =>
    buildDetails(tasks, review, date),
  );
  const [saving, setSaving] = useState(false);
  const [carryingId, setCarryingId] = useState<string | null>(null);

  const summaryStats = useMemo(() => summarizeTasks(tasks), [tasks]);
  const incompleteTasks = tasks.filter((task) => !task.is_completed);
  const completedTasks = tasks.filter((task) => task.is_completed);

  function navigate(nextDate: string) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(nextDate)) return;
    startTransition(() => {
      router.replace(`/review?date=${nextDate}`, { scroll: false });
    });
  }

  function updateDetail(taskId: string, patch: Partial<DetailState>) {
    setDetails((previous) => ({
      ...previous,
      [taskId]: {
        ...(previous[taskId] ?? {
          reasons: [],
          reasonDetail: "",
          targetDate: addDaysToDateString(date, 1),
          plannedMinutes: "0",
        }),
        ...patch,
      },
    }));
  }

  function toggleReason(taskId: string, reason: PostponeReason) {
    const current = details[taskId]?.reasons ?? [];
    const next = current.includes(reason)
      ? current.filter((item) => item !== reason)
      : [...current, reason];
    updateDetail(taskId, { reasons: next });
  }

  async function handleSave() {
    if (summary.length > 5000) {
      toast.error("振り返りは5000文字以内で入力してください。");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        reviewDate: date,
        summary,
        details: tasks.map((task) => {
          const detail = details[task.id];
          return {
            taskId: task.id,
            isCompleted: task.is_completed,
            reasons: task.is_completed ? [] : (detail?.reasons ?? []),
            reasonDetail: task.is_completed
              ? ""
              : (detail?.reasonDetail ?? ""),
            plannedMinutes: task.planned_minutes,
            actualMinutes: task.actual_minutes,
          };
        }),
      };

      const result = await saveReview(payload);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(result.message ?? "振り返りを保存しました");
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  async function handleCarryOver(task: StudyTask) {
    const detail = details[task.id];
    const planned = Number(detail?.plannedMinutes);
    if (!detail?.targetDate) {
      toast.error("繰り越し先の日付を選択してください。");
      return;
    }
    if (!Number.isFinite(planned) || planned < 0 || planned > 1440) {
      toast.error("目標時間は0〜1440分で入力してください。");
      return;
    }

    setCarryingId(task.id);
    try {
      const result = await carryOverTask({
        taskId: task.id,
        targetDate: detail.targetDate,
        plannedMinutes: Math.round(planned),
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(result.message ?? "繰り越しました");
      router.refresh();
    } finally {
      setCarryingId(null);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Daily Review"
        title="日次振り返り"
        description="その日の学習を自動集計し、未完了の理由と時間超過を振り返ります。過去の日付も編集できます。"
        actions={
          <>
            <Link
              href={`/calendar?view=day&date=${date}`}
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <CalendarDays className="size-4" />
              この日の予定
            </Link>
            <Button onClick={handleSave} loading={saving}>
              <Save className="size-4" />
              振り返りを保存
            </Button>
          </>
        }
      />

      <div className="flex flex-col gap-2 rounded-2xl border border-slate-200/80 bg-white p-2 shadow-sm shadow-slate-900/[0.03] dark:border-slate-800 dark:bg-slate-900/70 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-1.5">
          <Button
            variant="secondary"
            size="icon-sm"
            onClick={() => navigate(addDaysToDateString(date, -1))}
            aria-label="前の日"
          >
            <ChevronLeft className="size-4" />
          </Button>
          <Input
            type="date"
            value={date}
            onChange={(event) => navigate(event.target.value)}
            className="w-40"
            aria-label="振り返る日付"
          />
          <Button
            variant="secondary"
            size="icon-sm"
            onClick={() => navigate(addDaysToDateString(date, 1))}
            aria-label="次の日"
          >
            <ChevronRight className="size-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate(today)}
          >
            今日
          </Button>
          {isPending ? (
            <Loader2 className="size-3.5 animate-spin text-indigo-500" />
          ) : null}
          <span className="ml-1 hidden truncate text-xs font-medium text-slate-500 dark:text-slate-400 sm:inline">
            {formatDateWithYearJa(date)}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant={review ? "success" : "default"}>
            {review ? "保存済み" : "未保存"}
          </Badge>
          <span className="text-[10px] text-slate-400">
            {relativeDateLabel(date)}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <StatCard
          label="完了課題"
          value={summaryStats.completed}
          unit="件"
          icon={<CheckCircle2 className="size-4" />}
          tone="emerald"
        />
        <StatCard
          label="未完了課題"
          value={summaryStats.incomplete}
          unit="件"
          icon={<Clock className="size-4" />}
          tone="rose"
        />
        <StatCard
          label="目標時間"
          value={formatMinutes(summaryStats.plannedMinutes)}
          icon={<Timer className="size-4" />}
          tone="blue"
        />
        <StatCard
          label="実績時間"
          value={formatMinutes(summaryStats.actualMinutes)}
          icon={<Timer className="size-4" />}
          tone="indigo"
        />
        <StatCard
          label="完了率"
          value={formatPercent(summaryStats.completionRate)}
          hint={`${summaryStats.completed}/${summaryStats.total}件`}
          icon={<TrendingUp className="size-4" />}
          tone="amber"
        />
        <StatCard
          label="予定との差"
          value={formatDiff(summaryStats.diffMinutes)}
          hint={
            summaryStats.diffMinutes > 0
              ? "予定より超過"
              : summaryStats.diffMinutes < 0
                ? "予定より短縮"
                : "予定どおり"
          }
          icon={<Clock className="size-4" />}
          tone={summaryStats.diffMinutes > 0 ? "rose" : "emerald"}
        />
      </div>

      {tasks.length === 0 ? (
        <EmptyState
          icon={<NotebookPen className="size-5" />}
          title="この日の学習予定はありません"
          description="予定がなくても、その日の気づきを振り返りとして記録できます。"
          action={
            <Link
              href={`/calendar?view=day&date=${date}`}
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <CalendarDays className="size-3.5" />
              予定を作成する
            </Link>
          }
        />
      ) : (
        <>
          <Card>
            <CardHeader className="items-center">
              <div>
                <CardTitle>時間超過の分析</CardTitle>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  課題ごとの目標時間と実績時間の差
                </p>
              </div>
              <Badge variant={summaryStats.overtimeMinutes > 0 ? "warning" : "success"}>
                超過合計 {formatMinutes(summaryStats.overtimeMinutes)}
              </Badge>
            </CardHeader>
            <CardContent>
              <div className="hidden grid-cols-[minmax(0,1.8fr)_repeat(4,minmax(0,0.7fr))] gap-2 border-b border-slate-100 pb-2 text-[10px] font-medium uppercase tracking-wide text-slate-400 dark:border-slate-800 sm:grid">
                <span>課題</span>
                <span className="text-right">目標</span>
                <span className="text-right">実績</span>
                <span className="text-right">差</span>
                <span className="text-right">超過率</span>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {tasks.map((task) => {
                  const { diffMinutes, overtimeRate } = taskTimeDiff(task);
                  return (
                    <div
                      key={task.id}
                      className="grid gap-2 py-3 sm:grid-cols-[minmax(0,1.8fr)_repeat(4,minmax(0,0.7fr))] sm:items-center"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={cn(
                              "size-1.5 shrink-0 rounded-full",
                              task.is_completed
                                ? "bg-emerald-500"
                                : "bg-slate-300 dark:bg-slate-600",
                            )}
                          />
                          <p
                            className={cn(
                              "truncate text-xs font-medium text-slate-800 dark:text-slate-100",
                              task.is_completed && "text-slate-500",
                            )}
                          >
                            {task.title}
                          </p>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1">
                          <SubjectBadge subject={task.subject} />
                          <TaskTypeBadge taskType={task.task_type} />
                          <CompletionBadge isCompleted={task.is_completed} />
                        </div>
                      </div>
                      <div className="flex items-center justify-between text-[11px] sm:block sm:text-right">
                        <span className="text-slate-400 sm:hidden">目標</span>
                        <span className="tabular-nums text-slate-600 dark:text-slate-300">
                          {taskTargetLabel(task.planned_minutes)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[11px] sm:block sm:text-right">
                        <span className="text-slate-400 sm:hidden">実績</span>
                        <span className="tabular-nums text-slate-600 dark:text-slate-300">
                          {formatMinutes(task.actual_minutes)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[11px] sm:block sm:text-right">
                        <span className="text-slate-400 sm:hidden">差</span>
                        <span
                          className={cn(
                            "font-semibold tabular-nums",
                            task.planned_minutes > 0 && diffMinutes > 0
                              ? "text-rose-600 dark:text-rose-400"
                              : task.planned_minutes > 0 && diffMinutes < 0
                                ? "text-emerald-600 dark:text-emerald-400"
                                : "text-slate-500",
                          )}
                        >
                          {task.planned_minutes > 0
                            ? formatDiff(diffMinutes)
                            : "—"}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[11px] sm:block sm:text-right">
                        <span className="text-slate-400 sm:hidden">超過率</span>
                        <span
                          className={cn(
                            "tabular-nums",
                            (overtimeRate ?? 0) > 0
                              ? "text-rose-600 dark:text-rose-400"
                              : (overtimeRate ?? 0) < 0
                                ? "text-emerald-600 dark:text-emerald-400"
                                : "text-slate-500",
                          )}
                        >
                          {overtimeRate == null
                            ? "—"
                            : `${overtimeRate > 0 ? "+" : ""}${overtimeRate}%`}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          <div>
            <div className="mb-3 flex items-end justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  未完了課題の振り返り
                </h2>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  後回しにした理由を記録し、必要なら翌日以降へ繰り越します。
                </p>
              </div>
              <Badge variant={incompleteTasks.length > 0 ? "warning" : "success"}>
                {incompleteTasks.length}件
              </Badge>
            </div>

            {incompleteTasks.length === 0 ? (
              <Card className="border-emerald-200/70 bg-emerald-50/40 p-5 text-center dark:border-emerald-400/20 dark:bg-emerald-400/5">
                <CheckCircle2 className="mx-auto size-6 text-emerald-500" />
                <p className="mt-2 text-sm font-medium text-emerald-800 dark:text-emerald-300">
                  すべての課題が完了しています
                </p>
                <p className="mt-1 text-[11px] text-emerald-700/80 dark:text-emerald-400/80">
                  この調子で、翌日も計画を進めましょう。
                </p>
              </Card>
            ) : (
              <div className="space-y-3">
                {incompleteTasks.map((task) => {
                  const detail = details[task.id];
                  const diff = task.actual_minutes - task.planned_minutes;
                  const carried = Boolean(task.carried_over_to);
                  return (
                    <Card key={task.id}>
                      <CardContent className="space-y-4 p-4">
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <SubjectBadge subject={task.subject} />
                              <TaskTypeBadge taskType={task.task_type} />
                              {carried ? (
                                <Badge variant="indigo">
                                  <Repeat2 className="size-3" />
                                  繰り越し済み
                                </Badge>
                              ) : null}
                            </div>
                            <p className="mt-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                              {task.title}
                            </p>
                            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                              {taskTimeRangeLabel(task)} ・ 目標{" "}
                              {taskTargetLabel(task.planned_minutes)} ・ 実績{" "}
                              {formatMinutes(task.actual_minutes)}
                              <span
                                className={cn(
                                  "ml-1.5 font-medium tabular-nums",
                                  task.planned_minutes > 0 && diff > 0
                                    ? "text-rose-600 dark:text-rose-400"
                                    : task.planned_minutes > 0 && diff < 0
                                      ? "text-emerald-600 dark:text-emerald-400"
                                      : "",
                                )}
                              >
                                {task.planned_minutes > 0
                                  ? `（${formatDiff(diff)}）`
                                  : ""}
                              </span>
                            </p>
                          </div>
                          {task.priority === "高" ? (
                            <Badge variant="danger">優先度 高</Badge>
                          ) : null}
                        </div>

                        <div>
                          <Label>後回しにした理由（複数選択可）</Label>
                          <div className="flex flex-wrap gap-1.5">
                            {POSTPONE_REASONS.map((reason) => {
                              const active = (detail?.reasons ?? []).includes(reason);
                              return (
                                <button
                                  key={reason}
                                  type="button"
                                  onClick={() => toggleReason(task.id, reason)}
                                  aria-pressed={active}
                                  className={cn(
                                    "rounded-full border px-2.5 py-1 text-[11px] font-medium transition",
                                    active
                                      ? "border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-400/30 dark:bg-indigo-400/10 dark:text-indigo-300"
                                      : "border-slate-200 bg-white text-slate-500 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800",
                                  )}
                                >
                                  {reason}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div>
                          <Label htmlFor={`reason-${task.id}`}>
                            補足・自由記入
                          </Label>
                          <Textarea
                            id={`reason-${task.id}`}
                            value={detail?.reasonDetail ?? ""}
                            onChange={(event) =>
                              updateDetail(task.id, {
                                reasonDetail: event.target.value,
                              })
                            }
                            placeholder="例：部活動で疲れていた。次は朝の時間に移動する。"
                            maxLength={1000}
                            rows={2}
                          />
                        </div>

                        <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3 dark:border-slate-700 dark:bg-slate-900/50">
                          <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                            <Repeat2 className="size-3.5" />
                            翌日以降への繰り越し
                          </div>
                          {carried ? (
                            <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
                              この課題はすでに繰り越し済みです。元の振り返り記録は保持されています。
                            </p>
                          ) : (
                            <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-end">
                              <div>
                                <Label htmlFor={`carry-date-${task.id}`}>
                                  繰り越し先
                                </Label>
                                <Input
                                  id={`carry-date-${task.id}`}
                                  type="date"
                                  value={detail?.targetDate ?? ""}
                                  onChange={(event) =>
                                    updateDetail(task.id, {
                                      targetDate: event.target.value,
                                    })
                                  }
                                  className="h-9 w-40 text-xs"
                                />
                              </div>
                              <div>
                                <Label htmlFor={`carry-minutes-${task.id}`}>
                                  目標時間（分）
                                </Label>
                                <Input
                                  id={`carry-minutes-${task.id}`}
                                  type="number"
                                  min={0}
                                  max={1440}
                                  value={detail?.plannedMinutes ?? ""}
                                  onChange={(event) =>
                                    updateDetail(task.id, {
                                      plannedMinutes: event.target.value,
                                    })
                                  }
                                  className="h-9 w-28 text-xs"
                                />
                              </div>
                              <Button
                                type="button"
                                size="sm"
                                variant="secondary"
                                onClick={() => handleCarryOver(task)}
                                loading={carryingId === task.id}
                              >
                                <ArrowRight className="size-3.5" />
                                この日へ繰り越す
                              </Button>
                            </div>
                          )}
                          <p className="mt-2 text-[10px] leading-relaxed text-slate-400">
                            元の予定情報とこの日の振り返りは保持されたまま、新しい予定が作成されます。
                          </p>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>

          {completedTasks.length > 0 ? (
            <Card>
              <CardHeader className="items-center">
                <div>
                  <CardTitle>完了した課題</CardTitle>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    実際にかかった時間を確認
                  </p>
                </div>
                <Badge variant="success">{completedTasks.length}件</Badge>
              </CardHeader>
              <CardContent className="space-y-1.5">
                {completedTasks.map((task) => {
                  const diff = task.actual_minutes - task.planned_minutes;
                  return (
                    <div
                      key={task.id}
                      className="flex flex-wrap items-center gap-2 rounded-lg px-2 py-1.5 text-[11px] hover:bg-slate-50 dark:hover:bg-slate-800/40"
                    >
                      <CheckCircle2 className="size-3.5 shrink-0 text-emerald-500" />
                      <span className="min-w-0 flex-1 truncate font-medium text-slate-700 dark:text-slate-200">
                        {task.title}
                      </span>
                      <span className="text-slate-400">{task.subject}</span>
                      <span className="tabular-nums text-slate-500">
                        {taskTargetLabel(task.planned_minutes)} →{" "}
                        {formatMinutes(task.actual_minutes)}
                      </span>
                      <span
                        className={cn(
                          "w-14 text-right font-medium tabular-nums",
                          task.planned_minutes > 0 && diff > 0
                            ? "text-rose-600 dark:text-rose-400"
                            : task.planned_minutes > 0 && diff < 0
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-slate-400",
                        )}
                      >
                        {task.planned_minutes > 0 ? formatDiff(diff) : "—"}
                      </span>
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          ) : null}
        </>
      )}

      <Card>
        <CardHeader>
          <div>
            <CardTitle>今日の振り返り</CardTitle>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              気づいたこと、うまくいったこと、次に試したいことを記録します。
            </p>
          </div>
        </CardHeader>
        <CardContent>
          <Textarea
            value={summary}
            onChange={(event) => setSummary(event.target.value)}
            placeholder="例：数学は予定より時間がかかったが、理解は深まった。英語は朝に移動すると集中できそう。"
            rows={5}
            maxLength={5000}
          />
          <div className="mt-2 flex items-center justify-between gap-2">
            <span className="text-[10px] text-slate-400">
              {summary.length} / 5000文字
            </span>
            <Button onClick={handleSave} loading={saving} size="sm">
              <Save className="size-3.5" />
              保存する
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="sticky bottom-3 z-10 sm:hidden">
        <Button
          onClick={handleSave}
          loading={saving}
          className="w-full shadow-lg shadow-indigo-600/20"
          size="lg"
        >
          <Save className="size-4" />
          振り返りを保存
        </Button>
      </div>
    </div>
  );
}
