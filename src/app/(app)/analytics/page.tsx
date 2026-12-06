import type { Metadata } from "next";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CalendarDays,
  CheckCircle2,
  Clock,
  NotebookPen,
  Target,
  Timer,
  TrendingUp,
} from "lucide-react";
import { requireUser } from "@/lib/auth";
import { listTasksBetween } from "@/lib/data/tasks";
import { listReviewsBetween } from "@/lib/data/reviews";
import { AnalyticsCharts } from "@/components/analytics/analytics-charts";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Progress } from "@/components/ui/progress";
import { StatCard } from "@/components/ui/stat-card";
import { buttonClasses } from "@/components/ui/button";
import {
  dailyStats,
  summarizeBySubject,
  summarizeTasks,
} from "@/lib/analytics";
import {
  addDaysToDateString,
  dateRangeIso,
  getMonthRange,
  jstDateOf,
  lastNDates,
  startOfWeekDate,
  todayJst,
} from "@/lib/date";
import {
  POSTPONE_REASONS,
  SUBJECTS,
  type Subject,
} from "@/lib/types";
import { SUBJECT_META } from "@/lib/constants";
import { cn, formatDiff, formatMinutes, formatPercent } from "@/lib/utils";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "学習分析",
};

export default async function AnalyticsPage() {
  const user = await requireUser();
  const today = todayJst();
  const monthStart = getMonthRange(today).start;
  const weekStart = startOfWeekDate(today);
  const last30Start = addDaysToDateString(today, -29);
  const fetchStart = last30Start < monthStart ? last30Start : monthStart;
  const { startIso, endIso } = dateRangeIso(
    fetchStart,
    addDaysToDateString(today, 1),
  );

  const [tasks, reviews] = await Promise.all([
    listTasksBetween(user.id, startIso, endIso),
    listReviewsBetween(user.id, last30Start, today, 60),
  ]);

  const todayTasks = tasks.filter((task) => jstDateOf(task.start_at) === today);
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
  const trend = dailyStats(tasks, lastNDates(14, today));
  const overtimeStats = subjectStats
    .filter((stat) => stat.overtimeMinutes > 0)
    .sort((a, b) => b.overtimeMinutes - a.overtimeMinutes);

  const taskMap = new Map(tasks.map((task) => [task.id, task]));
  const reasonCounts = new Map<string, number>();
  const subjectPostponeCounts = new Map<Subject, number>();

  for (const review of reviews) {
    for (const detail of review.details) {
      if (detail.is_completed) continue;
      for (const reason of detail.postponed_reason ?? []) {
        reasonCounts.set(reason, (reasonCounts.get(reason) ?? 0) + 1);
      }
      const task = taskMap.get(detail.task_id);
      if (task) {
        subjectPostponeCounts.set(
          task.subject,
          (subjectPostponeCounts.get(task.subject) ?? 0) + 1,
        );
      }
    }
  }

  const reasonStats = POSTPONE_REASONS.map((reason) => ({
    reason,
    count: reasonCounts.get(reason) ?? 0,
  }))
    .filter((item) => item.count > 0)
    .sort((a, b) => b.count - a.count);

  const postponeBySubject = SUBJECTS.map((subject) => ({
    subject,
    count: subjectPostponeCounts.get(subject) ?? 0,
  }))
    .filter((item) => item.count > 0)
    .sort((a, b) => b.count - a.count);

  const maxSubjectMinutes = Math.max(
    1,
    ...subjectStats.map((stat) => stat.actualMinutes),
  );

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Analytics"
        title="学習分析"
        description="学習時間、完了率、予定との乖離をデータから振り返ります。数字はAsia/Tokyo基準で集計しています。"
        actions={
          <>
            <Link
              href="/review"
              className={buttonClasses({ variant: "secondary" })}
            >
              <NotebookPen className="size-4" />
              日次振り返り
            </Link>
            <Link
              href="/calendar"
              className={buttonClasses({ variant: "secondary" })}
            >
              <CalendarDays className="size-4" />
              カレンダー
            </Link>
          </>
        }
      />

      {monthTasks.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center gap-2 p-6 text-center">
            <div className="flex size-10 items-center justify-center rounded-2xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
              <BarChart3 className="size-5" />
            </div>
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              今月のデータがまだありません
            </p>
            <p className="max-w-md text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              学習予定を作成し、実績時間や完了状態を記録すると、ここに分析結果が表示されます。
            </p>
            <Link
              href="/calendar"
              className={buttonClasses({ variant: "subtle", size: "sm", className: "mt-1" })}
            >
              予定を作成する
              <ArrowRight className="size-3.5" />
            </Link>
          </CardContent>
        </Card>
      ) : null}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <StatCard
          label="今日の学習時間"
          value={formatMinutes(todaySummary.actualMinutes)}
          hint={`予定 ${formatMinutes(todaySummary.plannedMinutes)}`}
          icon={<Timer className="size-4" />}
          tone="indigo"
        />
        <StatCard
          label="今週の学習時間"
          value={formatMinutes(weekSummary.actualMinutes)}
          hint={`${weekSummary.completed}件 完了`}
          icon={<CalendarDays className="size-4" />}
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
          hint={`${monthSummary.completed}/${monthSummary.total}件`}
          icon={<CheckCircle2 className="size-4" />}
          tone="amber"
        />
        <StatCard
          label="予定との差"
          value={formatDiff(monthSummary.diffMinutes)}
          hint={
            monthSummary.diffMinutes > 0 ? "予定より超過" : "予定より短縮"
          }
          icon={<Clock className="size-4" />}
          tone={monthSummary.diffMinutes > 0 ? "rose" : "emerald"}
        />
        <StatCard
          label="超過合計"
          value={formatMinutes(monthSummary.overtimeMinutes)}
          hint={`短縮 ${formatMinutes(monthSummary.undertimeMinutes)}`}
          icon={<AlertTriangle className="size-4" />}
          tone={monthSummary.overtimeMinutes > 0 ? "rose" : "slate"}
        />
      </div>

      <AnalyticsCharts
        trend={trend}
        subjectStats={subjectStats}
        overtimeStats={overtimeStats}
        reasonStats={reasonStats}
        postponeBySubject={postponeBySubject}
      />

      <Card>
        <CardHeader className="items-center">
          <div>
            <CardTitle>科目別サマリー</CardTitle>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              今月の予定・実績・完了率
            </p>
          </div>
          <Target className="size-4 text-slate-300" />
        </CardHeader>
        <CardContent>
          {subjectStats.length === 0 ? (
            <EmptyState
              title="科目別のデータがありません"
              description="今月の学習予定を作成すると集計されます。"
            />
          ) : (
            <>
              <div className="hidden grid-cols-[minmax(0,1.4fr)_repeat(5,minmax(0,0.8fr))] gap-2 border-b border-slate-100 pb-2 text-[10px] font-medium uppercase tracking-wide text-slate-400 dark:border-slate-800 sm:grid">
                <span>科目</span>
                <span className="text-right">予定</span>
                <span className="text-right">実績</span>
                <span className="text-right">差</span>
                <span className="text-right">完了率</span>
                <span className="text-right">超過</span>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {subjectStats.map((stat) => (
                  <div
                    key={stat.subject}
                    className="grid gap-2 py-3 sm:grid-cols-[minmax(0,1.4fr)_repeat(5,minmax(0,0.8fr))] sm:items-center"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-800 dark:text-slate-100">
                          <span
                            className={cn(
                              "size-2 rounded-full",
                              SUBJECT_META[stat.subject].solid,
                            )}
                          />
                          {stat.subject}
                        </span>
                        <span className="text-[10px] text-slate-400 sm:hidden">
                          {stat.completed}/{stat.total}件
                        </span>
                      </div>
                      <Progress
                        value={(stat.actualMinutes / maxSubjectMinutes) * 100}
                        className="mt-1.5 h-1.5 sm:hidden"
                        barClassName={SUBJECT_META[stat.subject].solid}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] sm:block sm:text-right">
                      <span className="text-slate-400 sm:hidden">予定</span>
                      <span className="tabular-nums text-slate-600 dark:text-slate-300">
                        {formatMinutes(stat.plannedMinutes)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] sm:block sm:text-right">
                      <span className="text-slate-400 sm:hidden">実績</span>
                      <span className="tabular-nums text-slate-600 dark:text-slate-300">
                        {formatMinutes(stat.actualMinutes)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] sm:block sm:text-right">
                      <span className="text-slate-400 sm:hidden">差</span>
                      <span
                        className={cn(
                          "font-medium tabular-nums",
                          stat.diffMinutes > 0
                            ? "text-rose-600 dark:text-rose-400"
                            : stat.diffMinutes < 0
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-slate-500",
                        )}
                      >
                        {formatDiff(stat.diffMinutes)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] sm:block sm:text-right">
                      <span className="text-slate-400 sm:hidden">完了率</span>
                      <span className="tabular-nums text-slate-600 dark:text-slate-300">
                        {formatPercent(stat.completionRate)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] sm:block sm:text-right">
                      <span className="text-slate-400 sm:hidden">超過</span>
                      <span
                        className={cn(
                          "tabular-nums",
                          stat.overtimeMinutes > 0
                            ? "text-rose-600 dark:text-rose-400"
                            : "text-slate-500",
                        )}
                      >
                        {formatMinutes(stat.overtimeMinutes)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center justify-center gap-2 pb-2 text-[10px] text-slate-400">
        <Badge variant="outline">今月: {formatDateRange(monthStart, today)}</Badge>
        <Badge variant="outline">今週: {formatDateRange(weekStart, today)}</Badge>
        <span>予定・実績の差は「実績 − 予定」で計算しています</span>
      </div>
    </div>
  );
}

function formatDateRange(start: string, end: string): string {
  const startLabel = start.slice(5).replace("-", "/");
  const endLabel = end.slice(5).replace("-", "/");
  return start === end ? startLabel : `${startLabel} – ${endLabel}`;
}
