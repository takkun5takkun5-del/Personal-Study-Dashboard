"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { BarChart3, PieChart as PieIcon, Timer } from "lucide-react";
import type { DailyStat, SubjectStat } from "@/lib/analytics";
import type { Subject } from "@/lib/types";
import { SUBJECT_META } from "@/lib/constants";
import { formatDate } from "@/lib/date";
import { formatMinutes, formatPercent } from "@/lib/utils";

const tooltipStyle = {
  backgroundColor: "var(--surface)",
  border: "1px solid var(--line)",
  borderRadius: 12,
  fontSize: 12,
  color: "var(--foreground)",
  boxShadow: "0 10px 30px rgba(15, 23, 42, 0.08)",
};

const axisTick = { fontSize: 10, fill: "#94a3b8" };

export function AnalyticsCharts({
  trend,
  subjectStats,
  overtimeStats,
  reasonStats,
  postponeBySubject,
}: {
  trend: DailyStat[];
  subjectStats: SubjectStat[];
  overtimeStats: SubjectStat[];
  reasonStats: { reason: string; count: number }[];
  postponeBySubject: { subject: Subject; count: number }[];
}) {
  const trendData = trend.map((day) => ({
    date: formatDate(day.date, "M/d"),
    実績: day.actualMinutes,
    予定: day.plannedMinutes,
  }));

  const subjectData = subjectStats.map((stat) => ({
    subject: stat.subject,
    予定: stat.plannedMinutes,
    実績: stat.actualMinutes,
  }));

  const overtimeData = overtimeStats.map((stat) => ({
    subject: stat.subject,
    超過: stat.overtimeMinutes,
  }));

  const pieData = subjectStats
    .filter((stat) => stat.actualMinutes > 0)
    .map((stat) => ({
      name: stat.subject,
      value: stat.actualMinutes,
      color: SUBJECT_META[stat.subject].chart,
    }));

  const totalPie = pieData.reduce((sum, item) => sum + item.value, 0);

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="lg:col-span-2">
        <CardHeader>
          <div>
            <CardTitle>日ごとの学習時間推移</CardTitle>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              直近14日間の実績と予定
            </p>
          </div>
          <BarChart3 className="size-4 text-slate-300" />
        </CardHeader>
        <CardContent>
          {trend.every((day) => day.total === 0) ? (
            <EmptyState
              icon={<BarChart3 className="size-5" />}
              title="学習データがまだありません"
              description="予定を作成し、実績を記録すると推移が表示されます。"
            />
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={trendData}
                  margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="var(--line)"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="date"
                    tick={axisTick}
                    axisLine={false}
                    tickLine={false}
                    interval="preserveStartEnd"
                  />
                  <YAxis
                    tick={axisTick}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(value) =>
                      Number(value) > 0 ? `${Math.round(Number(value) / 60)}h` : "0"
                    }
                  />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(value) => formatMinutes(Number(value))}
                  />
                  <Legend
                    wrapperStyle={{ fontSize: 11 }}
                    formatter={(value) => String(value)}
                  />
                  <Bar
                    dataKey="実績"
                    fill="#6366f1"
                    radius={[4, 4, 0, 0]}
                    barSize={18}
                  />
                  <Line
                    type="monotone"
                    dataKey="予定"
                    stroke="#94a3b8"
                    strokeWidth={1.5}
                    strokeDasharray="4 4"
                    dot={false}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>科目別の学習時間</CardTitle>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              今月の予定と実績
            </p>
          </div>
        </CardHeader>
        <CardContent>
          {subjectStats.length === 0 ? (
            <EmptyState
              icon={<BarChart3 className="size-5" />}
              title="科目別データがありません"
              description="今月の予定を作成すると表示されます。"
            />
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={subjectData}
                  layout="vertical"
                  margin={{ top: 4, right: 12, left: 0, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="var(--line)"
                    horizontal={false}
                  />
                  <XAxis
                    type="number"
                    tick={axisTick}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(value) => `${Math.round(Number(value) / 60)}h`}
                  />
                  <YAxis
                    type="category"
                    dataKey="subject"
                    width={44}
                    tick={axisTick}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(value) => formatMinutes(Number(value))}
                  />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar
                    dataKey="予定"
                    fill="#cbd5e1"
                    radius={[0, 4, 4, 0]}
                    barSize={7}
                  />
                  <Bar
                    dataKey="実績"
                    fill="#6366f1"
                    radius={[0, 4, 4, 0]}
                    barSize={7}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>科目別の学習時間シェア</CardTitle>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              今月の実績構成
            </p>
          </div>
          <PieIcon className="size-4 text-slate-300" />
        </CardHeader>
        <CardContent>
          {pieData.length === 0 ? (
            <EmptyState
              icon={<PieIcon className="size-5" />}
              title="シェアデータがありません"
              description="実績時間を記録すると表示されます。"
            />
          ) : (
            <div className="flex flex-col items-center gap-4 sm:flex-row">
              <div className="h-48 w-48 shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={pieData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={52}
                      outerRadius={78}
                      paddingAngle={2}
                      stroke="none"
                    >
                      {pieData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={tooltipStyle}
                      formatter={(value) => formatMinutes(Number(value))}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="w-full space-y-1.5">
                {pieData.map((entry) => (
                  <div
                    key={entry.name}
                    className="flex items-center justify-between gap-2 text-[11px]"
                  >
                    <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                      <span
                        className="size-2 rounded-full"
                        style={{ backgroundColor: entry.color }}
                      />
                      {entry.name}
                    </span>
                    <span className="tabular-nums text-slate-500 dark:text-slate-400">
                      {formatMinutes(entry.value)}（
                      {formatPercent((entry.value / totalPie) * 100)}）
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>時間超過が多い科目</CardTitle>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              今月の超過時間の合計
            </p>
          </div>
          <Timer className="size-4 text-slate-300" />
        </CardHeader>
        <CardContent>
          {overtimeData.length === 0 ? (
            <div className="flex h-40 flex-col items-center justify-center text-center">
              <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                時間超過はありません
              </p>
              <p className="mt-1 text-[11px] text-slate-400">
                予定どおり、または短縮できています。
              </p>
            </div>
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={overtimeData}
                  layout="vertical"
                  margin={{ top: 4, right: 12, left: 0, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="var(--line)"
                    horizontal={false}
                  />
                  <XAxis
                    type="number"
                    tick={axisTick}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(value) => `${Math.round(Number(value))}m`}
                  />
                  <YAxis
                    type="category"
                    dataKey="subject"
                    width={44}
                    tick={axisTick}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(value) => formatMinutes(Number(value))}
                  />
                  <Bar
                    dataKey="超過"
                    fill="#f43f5e"
                    radius={[0, 4, 4, 0]}
                    barSize={12}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>後回しにした理由</CardTitle>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              直近30日の振り返りから集計
            </p>
          </div>
        </CardHeader>
        <CardContent>
          {reasonStats.length === 0 ? (
            <EmptyState
              title="理由の記録がありません"
              description="日次振り返りで未完了の理由を記録すると集計されます。"
            />
          ) : (
            <div className="space-y-2.5">
              {reasonStats.map((reason) => {
                const max = Math.max(...reasonStats.map((item) => item.count), 1);
                return (
                  <div key={reason.reason}>
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="text-slate-600 dark:text-slate-300">
                        {reason.reason}
                      </span>
                      <span className="tabular-nums text-slate-400">
                        {reason.count}件
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className="h-full rounded-full bg-amber-500"
                        style={{ width: `${(reason.count / max) * 100}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          {postponeBySubject.length > 0 ? (
            <div className="mt-4 border-t border-slate-100 pt-3 dark:border-slate-800">
              <p className="text-[10px] font-medium uppercase tracking-wide text-slate-400">
                後回しが多い科目
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {postponeBySubject.map((item) => (
                  <span
                    key={item.subject}
                    className="inline-flex items-center gap-1 rounded-full border border-slate-200 px-2 py-0.5 text-[10px] text-slate-600 dark:border-slate-700 dark:text-slate-300"
                  >
                    <span
                      className="size-1.5 rounded-full"
                      style={{ backgroundColor: SUBJECT_META[item.subject].chart }}
                    />
                    {item.subject} {item.count}件
                  </span>
                ))}
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
