import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  CalendarRange,
  CheckCircle2,
  Clock,
  Flag,
  NotebookPen,
  Target,
  Timer,
  TrendingUp,
} from "lucide-react";
import { requireUser } from "@/lib/auth";
import { listDeadlines, listTasksBetween } from "@/lib/data/tasks";
import { listRecentReviews } from "@/lib/data/reviews";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatCard } from "@/components/ui/stat-card";
import { Progress, ProgressRing } from "@/components/ui/progress";
import { PageHeader } from "@/components/ui/page-header";
import { NewTaskButton } from "@/components/tasks/new-task-button";
import { DashboardTodayList } from "@/components/dashboard/today-list";
import { buttonClasses } from "@/components/ui/button";
import {
  addDaysToDateString,
  dateRangeIso,
  formatDate,
  formatDateJa,
  formatDateWithYearJa,
  formatJst,
  getMonthRange,
  jstDateOf,
  jstDayRange,
  jstTimeOf,
  lastNDates,
  nowMinutesJst,
  relativeDateLabel,
  startOfWeekDate,
  timeStringToMinutes,
  todayJst,
} from "@/lib/date";
import {
  dailyStats,
  summarizeBySubject,
  summarizeTasks,
} from "@/lib/analytics";
import { SUBJECT_META, TASK_TYPE_META } from "@/lib/constants";
import { cn, formatDiff, formatMinutes, formatPercent } from "@/lib/utils";
import { taskTimeRangeLabel } from "@/lib/task-display";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "ダッシュボード",
};

function greeting(): string {
  const hour = Number(formatJst(new Date().toISOString(), "H"));
  if (hour < 5) return "お疲れさまです";
  if (hour < 11) return "おはようございます";
  if (hour < 18) return "こんにちは";
  return "こんばんは";
}

function daysUntil(dateStr: string, today: string): number {
  return Math.round(
    (new Date(`${dateStr}T00:00:00`).getTime() -
      new Date(`${today}T00:00:00`).getTime()) /
      86_400_000,
  );
}

export default async function DashboardPage() {
  const user = await requireUser();
  const today = todayJst();
  const monthStart = getMonthRange(today).start;
  const trendDates = lastNDates(7, today);
  const fetchStart = monthStart < trendDates[0] ? monthStart : trendDates[0];
  const fetchEnd = addDaysToDateString(today, 46);
  const todayRange = jstDayRange(today);
  const { startIso, endIso } = dateRangeIso(fetchStart, fetchEnd);

  const [tasks, deadlines, reviews] = await Promise.all([
    listTasksBetween(user.id, startIso, endIso),
    listDeadlines(user.id, todayRange.startIso, 5),
    listRecentReviews(user.id, 3),
  ]);

  const todayTasks = tasks
    .filter((task) => jstDateOf(task.start_at) === today)
    .sort(
      (a, b) =>
        new Date(a.start_at).getTime() - new Date(b.start_at).getTime(),
    );
  const weekStart = startOfWeekDate(today);
  const weekTasks = tasks.filter((task) => {
    const date = jstDateOf(task.start_at);
    return date >= weekStart && date <= today;
  });
  const monthTasks = tasks.filter((task) => {
    const date = jstDateOf(task.start_at);
    return date >= monthStart && date <= today;
  });

  const todaySummary = summarizeTasks(todayTasks);
  const weekSummary = summarizeTasks(weekTasks);
  const monthSummary = summarizeTasks(monthTasks);
  const subjectStats = summarizeBySubject(monthTasks);
  const trend = dailyStats(tasks, trendDates);

  const now = nowMinutesJst();
  const nextTask =
    todayTasks
      .filter(
        (task) =>
          !task.is_completed &&
          task.has_start_time !== false &&
          timeStringToMinutes(jstTimeOf(task.start_at)) >= now,
      )
      .sort(
        (a, b) =>
          new Date(a.start_at).getTime() - new Date(b.start_at).getTime(),
      )[0] ??
    todayTasks.find(
      (task) => !task.is_completed && task.has_start_time !== false,
    ) ??
    todayTasks.find((task) => !task.is_completed) ??
    null;

  const maxTrend = Math.max(
    60,
    ...trend.map((day) => Math.max(day.actualMinutes, day.plannedMinutes)),
  );
  const maxSubjectMinutes = Math.max(
    1,
    ...subjectStats.map((stat) => stat.actualMinutes),
  );

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Dashboard"
        title={`${greeting()}、今日も計画的に。`}
        description={`${formatDateWithYearJa(today)} ・ 今日の学習予定と実績をまとめています。`}
        actions={
          <>
            <NewTaskButton initialDate={today} />
            <Link
              href={`/calendar?view=day&date=${today}`}
              className={buttonClasses({ variant: "secondary" })}
            >
              <CalendarDays className="size-4" />
              今日の予定
            </Link>
          </>
        }
      />

      <Card className="relative overflow-hidden">
        <div className="pointer-events-none absolute -right-16 -top-24 size-64 rounded-full bg-indigo-500/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 left-1/3 size-48 rounded-full bg-violet-500/10 blur-3xl" />
        <CardContent className="relative flex flex-col gap-6 p-5 sm:p-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-indigo-600 dark:text-indigo-400">
              今日の学習
            </p>
            <h2 className="mt-1.5 text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-50 sm:text-2xl">
              {todaySummary.total === 0
                ? "今日の予定を立てましょう"
                : `予定 ${formatMinutes(todaySummary.plannedMinutes)} ・ 実績 ${formatMinutes(todaySummary.actualMinutes)}`}
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {todaySummary.total === 0
                ? "学習する内容と時間を登録すると、進捗がここに表示されます。"
                : `${todaySummary.completed}/${todaySummary.total}件 完了 ・ 残り ${todaySummary.incomplete}件 ・ 完了率 ${formatPercent(todaySummary.completionRate)}`}
            </p>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <NewTaskButton
                initialDate={today}
                label="予定を追加"
                variant="secondary"
                size="sm"
              />
              <Link
                href={`/calendar?view=day&date=${today}`}
                className={buttonClasses({ variant: "ghost", size: "sm" })}
              >
                今日の詳細
                <ArrowRight className="size-3.5" />
              </Link>
              <Link
                href={`/review?date=${today}`}
                className={buttonClasses({ variant: "ghost", size: "sm" })}
              >
                <NotebookPen className="size-3.5" />
                振り返り
              </Link>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-5">
            <ProgressRing value={todaySummary.completionRate} size={104} strokeWidth={9}>
              <span className="text-xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                {todaySummary.completionRate}
                <span className="text-[11px] font-medium">%</span>
              </span>
              <span className="text-[9px] text-slate-400">完了率</span>
            </ProgressRing>

            <div className="min-w-0 space-y-3">
              <div>
                <p className="text-[10px] font-medium uppercase tracking-wide text-slate-400">
                  次の予定
                </p>
                {nextTask ? (
                  <div className="mt-1 max-w-[220px]">
                    <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {nextTask.title}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      {taskTimeRangeLabel(nextTask)}
                      <span className="ml-1.5">・ {nextTask.subject}</span>
                    </p>
                  </div>
                ) : (
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    残りの予定はありません
                  </p>
                )}
              </div>
              <div>
                <p className="text-[10px] font-medium uppercase tracking-wide text-slate-400">
                  予定との差
                </p>
                <p
                  className={cn(
                    "mt-0.5 text-sm font-semibold tabular-nums",
                    todaySummary.diffMinutes > 0
                      ? "text-rose-600 dark:text-rose-400"
                      : todaySummary.diffMinutes < 0
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-slate-600 dark:text-slate-300",
                  )}
                >
                  {formatDiff(todaySummary.diffMinutes)}
                </p>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="今日の学習時間"
          value={formatMinutes(todaySummary.actualMinutes)}
          hint={`予定 ${formatMinutes(todaySummary.plannedMinutes)} ・ ${formatDiff(todaySummary.diffMinutes)}`}
          icon={<Timer className="size-4" />}
          tone="indigo"
        />
        <StatCard
          label="今週の学習時間"
          value={formatMinutes(weekSummary.actualMinutes)}
          hint={`${weekSummary.completed}/${weekSummary.total}件 完了`}
          icon={<CalendarRange className="size-4" />}
          tone="blue"
        />
        <StatCard
          label="今月の学習時間"
          value={formatMinutes(monthSummary.actualMinutes)}
          hint={`予定 ${formatMinutes(monthSummary.plannedMinutes)}`}
          icon={<TrendingUp className="size-4" />}
          tone="emerald"
        />
        <StatCard
          label="今月の完了率"
          value={formatPercent(monthSummary.completionRate)}
          hint={`${monthSummary.completed}/${monthSummary.total}件 完了`}
          icon={<CheckCircle2 className="size-4" />}
          tone="amber"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card>
            <CardHeader className="items-center">
              <div>
                <CardTitle>今日のスケジュール</CardTitle>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  {formatDateJa(today)} ・ {todayTasks.length}件
                </p>
              </div>
              <Link
                href={`/calendar?view=day&date=${today}`}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-400"
              >
                すべて見る
                <ArrowUpRight className="size-3" />
              </Link>
            </CardHeader>
            <CardContent>
              <DashboardTodayList tasks={todayTasks} today={today} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="items-center">
              <div>
                <CardTitle>直近7日間の学習時間</CardTitle>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  実績と予定の推移
                </p>
              </div>
              <div className="flex items-center gap-3 text-[10px] text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <span className="size-2 rounded-sm bg-indigo-500" />
                  実績
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-0 w-3 border-t border-dashed border-slate-400" />
                  予定
                </span>
              </div>
            </CardHeader>
            <CardContent>
              <div className="flex h-40 items-end gap-2 sm:gap-3">
                {trend.map((day) => {
                  const actualHeight =
                    day.actualMinutes > 0
                      ? Math.max(3, (day.actualMinutes / maxTrend) * 100)
                      : 0;
                  const plannedBottom = (day.plannedMinutes / maxTrend) * 100;
                  const isToday = day.date === today;
                  return (
                    <div
                      key={day.date}
                      className="flex min-w-0 flex-1 flex-col items-center gap-1.5"
                      title={`${formatDateJa(day.date)} 実績 ${formatMinutes(day.actualMinutes)} / 予定 ${formatMinutes(day.plannedMinutes)}`}
                    >
                      <div className="relative flex h-28 w-full items-end justify-center">
                        {day.plannedMinutes > 0 ? (
                          <span
                            className="absolute left-0 right-0 border-t border-dashed border-slate-300 dark:border-slate-600"
                            style={{ bottom: `${Math.min(100, plannedBottom)}%` }}
                          />
                        ) : null}
                        {day.actualMinutes > 0 ? (
                          <div
                            className={cn(
                              "w-full max-w-8 rounded-t-md bg-indigo-500 transition-all",
                              isToday && "bg-indigo-600 shadow-sm shadow-indigo-600/30",
                            )}
                            style={{ height: `${actualHeight}%` }}
                          />
                        ) : (
                          <div className="h-0.5 w-full max-w-8 rounded bg-slate-200 dark:bg-slate-700" />
                        )}
                      </div>
                      <span
                        className={cn(
                          "text-[10px] font-medium",
                          isToday
                            ? "text-indigo-600 dark:text-indigo-400"
                            : "text-slate-400",
                        )}
                      >
                        {formatDate(day.date, "M/d")}
                      </span>
                      <span className="text-[9px] tabular-nums text-slate-400">
                        {day.actualMinutes > 0
                          ? formatMinutes(day.actualMinutes)
                          : "—"}
                      </span>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader className="items-center">
              <div>
                <CardTitle>テスト・提出期限</CardTitle>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  今後の重要な予定
                </p>
              </div>
              <Flag className="size-4 text-slate-300" />
            </CardHeader>
            <CardContent className="space-y-2">
              {deadlines.length === 0 ? (
                <p className="py-4 text-center text-xs text-slate-400">
                  今後のテスト・提出期限はありません
                </p>
              ) : (
                deadlines.map((task) => {
                  const date = jstDateOf(task.start_at);
                  const days = daysUntil(date, today);
                  return (
                    <Link
                      key={task.id}
                      href={`/calendar?view=day&date=${date}`}
                      className="flex items-center gap-2.5 rounded-xl border border-slate-200/70 p-2.5 transition hover:border-slate-300 hover:bg-slate-50/70 dark:border-slate-800 dark:hover:border-slate-700 dark:hover:bg-slate-800/40"
                    >
                      <span
                        className={cn(
                          "flex size-9 shrink-0 flex-col items-center justify-center rounded-lg text-[10px] font-semibold",
                          days <= 1
                            ? "bg-rose-500/10 text-rose-600 dark:text-rose-400"
                            : days <= 3
                              ? "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                              : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400",
                        )}
                      >
                        <span className="text-sm leading-none">
                          {date.slice(8, 10)}
                        </span>
                        <span className="leading-none">{date.slice(5, 7)}月</span>
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-medium text-slate-800 dark:text-slate-100">
                          {task.title}
                        </p>
                        <div className="mt-0.5 flex items-center gap-1">
                          <span
                            className={cn(
                              "size-1.5 rounded-full",
                              SUBJECT_META[task.subject].solid,
                            )}
                          />
                          <span className="text-[10px] text-slate-400">
                            {task.subject} ・ {TASK_TYPE_META[task.task_type].label}
                          </span>
                        </div>
                      </div>
                      <span
                        className={cn(
                          "shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-semibold",
                          days < 0
                            ? "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                            : days === 0
                              ? "bg-rose-500/10 text-rose-600 dark:text-rose-400"
                              : days === 1
                                ? "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                                : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400",
                        )}
                      >
                        {days < 0
                          ? "期限切れ"
                          : days === 0
                            ? "今日"
                            : days === 1
                              ? "明日"
                              : `あと${days}日`}
                      </span>
                    </Link>
                  );
                })
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="items-center">
              <div>
                <CardTitle>科目別の学習時間</CardTitle>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  今月の実績
                </p>
              </div>
              <Target className="size-4 text-slate-300" />
            </CardHeader>
            <CardContent className="space-y-3">
              {subjectStats.length === 0 ? (
                <p className="py-4 text-center text-xs text-slate-400">
                  今月の実績データはまだありません
                </p>
              ) : (
                subjectStats.map((stat) => (
                  <div key={stat.subject}>
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-200">
                        <span
                          className={cn(
                            "size-1.5 rounded-full",
                            SUBJECT_META[stat.subject].solid,
                          )}
                        />
                        {stat.subject}
                      </span>
                      <span className="tabular-nums text-slate-500 dark:text-slate-400">
                        {formatMinutes(stat.actualMinutes)}
                      </span>
                    </div>
                    <Progress
                      value={(stat.actualMinutes / maxSubjectMinutes) * 100}
                      className="mt-1.5 h-1.5"
                      barClassName={SUBJECT_META[stat.subject].solid}
                    />
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="items-center">
              <div>
                <CardTitle>最近の振り返り</CardTitle>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  日々の気づき
                </p>
              </div>
              <NotebookPen className="size-4 text-slate-300" />
            </CardHeader>
            <CardContent className="space-y-2">
              {reviews.length === 0 ? (
                <div className="py-3 text-center">
                  <p className="text-xs text-slate-400">
                    まだ振り返りがありません
                  </p>
                  <Link
                    href={`/review?date=${today}`}
                    className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-400"
                  >
                    今日の振り返りを書く
                    <ArrowRight className="size-3" />
                  </Link>
                </div>
              ) : (
                reviews.map((review) => (
                  <Link
                    key={review.id}
                    href={`/review?date=${review.review_date}`}
                    className="block rounded-xl border border-slate-200/70 p-2.5 transition hover:border-slate-300 hover:bg-slate-50/70 dark:border-slate-800 dark:hover:border-slate-700 dark:hover:bg-slate-800/40"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-slate-700 dark:text-slate-200">
                        {relativeDateLabel(review.review_date)}
                      </span>
                      <span className="text-[9px] text-slate-400">
                        {formatDateJa(review.review_date)}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                      {review.summary?.trim() || "振り返りを記録しました"}
                    </p>
                  </Link>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <p className="flex items-center justify-center gap-1.5 pb-2 text-[10px] text-slate-400">
        <Clock className="size-3" />
        タイムゾーン: Asia/Tokyo ・ データはSupabaseに自動保存されます
      </p>
    </div>
  );
}
