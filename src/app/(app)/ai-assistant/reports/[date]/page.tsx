import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import {
  AlertCircle,
  ArrowLeft,
  BookOpenCheck,
  CalendarClock,
  CheckCircle2,
  CircleDashed,
  Lightbulb,
  Sparkles,
  TrendingUp,
  Wrench,
} from "lucide-react";
import { requireUser } from "@/lib/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getDailyReport } from "@/lib/data/ai";
import { buildDailyReportStats } from "@/lib/ai/reports";
import type { AiReportContent } from "@/lib/ai/shared";
import { GenerateReportButton } from "@/components/ai/generate-report-button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import {
  formatDateWithYearJa,
  formatJst,
  isValidDateString,
  todayJst,
} from "@/lib/date";
import { cn, formatDiff, formatMinutes } from "@/lib/utils";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "レポート詳細",
};

function BulletSection({
  icon,
  title,
  items,
  tone = "default",
}: {
  icon: ReactNode;
  title: string;
  items: string[];
  tone?: "default" | "good" | "warn";
}) {
  if (!items || items.length === 0) return null;
  return (
    <Card>
      <CardHeader className="items-center">
        <CardTitle className="flex items-center gap-1.5">
          {icon}
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="space-y-1.5">
          {items.map((item, index) => (
            <li key={`${title}-${index}`} className="flex gap-2 text-[12px] leading-relaxed">
              <span
                className={cn(
                  "mt-1.5 size-1 shrink-0 rounded-full",
                  tone === "good"
                    ? "bg-emerald-500"
                    : tone === "warn"
                      ? "bg-amber-500"
                      : "bg-indigo-400",
                )}
              />
              <span className="text-slate-600 dark:text-slate-300">{item}</span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

export default async function ReportDetailPage({
  params,
}: {
  params: Promise<{ date: string }>;
}) {
  const user = await requireUser();
  const { date } = await params;
  if (!isValidDateString(date)) notFound();

  const report = await getDailyReport(user.id, date);
  const today = todayJst();

  if (!report) {
    return (
      <div className="space-y-4">
        <Link
          href="/ai-assistant/reports"
          className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
        >
          <ArrowLeft className="size-3.5" />
          レポート一覧へ
        </Link>
        <EmptyState
          icon={<Sparkles className="size-5" />}
          title={`${formatDateWithYearJa(date)} のレポートはありません`}
          description="この日のレポートを生成できます。学習予定がある日を選んでください。"
          action={<GenerateReportButton date={date} />}
        />
      </div>
    );
  }

  const supabase = await createServerSupabaseClient();
  const stats = await buildDailyReportStats(supabase, user.id, date);
  const content =
    report.status === "ready" ? (report.content as AiReportContent) : null;
  const diff = stats.actualMinutes - stats.plannedMinutes;

  return (
    <div className="space-y-4">
      <Link
        href="/ai-assistant/reports"
        className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
      >
        <ArrowLeft className="size-3.5" />
        レポート一覧へ
      </Link>

      <PageHeader
        eyebrow="Daily Report"
        title={formatDateWithYearJa(date)}
        description={
          content?.summary ??
          "AIによる日次学習レポートです。数値はサーバー側で集計しています。"
        }
        actions={
          date <= today ? <GenerateReportButton date={date} force /> : undefined
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={report.status === "ready" ? "success" : "danger"}>
          {report.status === "ready" ? "完成" : "生成失敗"}
        </Badge>
        <Badge variant="outline">
          {report.provider} / {report.model}
        </Badge>
        <span className="text-[10px] text-slate-400">
          {formatJst(report.generated_at, "yyyy年M月d日 HH:mm")} 生成
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          { label: "予定", value: formatMinutes(stats.plannedMinutes) },
          { label: "実績", value: formatMinutes(stats.actualMinutes) },
          { label: "差分", value: formatDiff(diff) },
          { label: "完了率", value: `${stats.completionRate}%` },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-xl border border-slate-200/80 bg-white p-3 text-center dark:border-slate-800 dark:bg-slate-900/70"
          >
            <p className="text-[10px] text-slate-400">{item.label}</p>
            <p className="mt-1 text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-50">
              {item.value}
            </p>
          </div>
        ))}
      </div>

      {report.status === "failed" || !content ? (
        <Card className="border-rose-200/70 bg-rose-50/60 dark:border-rose-400/20 dark:bg-rose-400/10">
          <CardContent className="flex items-start gap-2 pt-5">
            <AlertCircle className="mt-0.5 size-4 shrink-0 text-rose-500" />
            <div>
              <p className="text-sm font-semibold text-rose-800 dark:text-rose-200">
                レポートの生成に失敗しました
              </p>
              <p className="mt-1 text-xs leading-relaxed text-rose-700/90 dark:text-rose-300/90">
                {report.error ?? "時間をおいて再生成してください。"}
              </p>
            </div>
          </CardContent>
        </Card>
      ) : (
        <>
          <Card className="border-indigo-200/60 bg-gradient-to-br from-indigo-50/80 to-violet-50/60 dark:border-indigo-400/20 dark:from-indigo-500/10 dark:to-violet-500/10">
            <CardContent className="flex items-start gap-3 pt-5">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm shadow-indigo-600/25">
                <Sparkles className="size-4" />
              </span>
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-indigo-600 dark:text-indigo-400">
                  今日の学習成果
                </p>
                <p className="mt-1 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                  {content.summary}
                </p>
                {content.achievements?.length ? (
                  <ul className="mt-2 space-y-1">
                    {content.achievements.map((item, index) => (
                      <li
                        key={`achievement-${index}`}
                        className="flex gap-2 text-[12px] leading-relaxed text-slate-600 dark:text-slate-300"
                      >
                        <span className="mt-1.5 size-1 shrink-0 rounded-full bg-indigo-400" />
                        {item}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            </CardContent>
          </Card>

          <div className="grid gap-3 lg:grid-cols-2">
            <BulletSection
              icon={<CheckCircle2 className="size-4 text-emerald-500" />}
              title="できたこと"
              items={content.done ?? []}
              tone="good"
            />
            <BulletSection
              icon={<CircleDashed className="size-4 text-amber-500" />}
              title="できなかったこと"
              items={content.notDone ?? []}
              tone="warn"
            />
            <Card className="lg:col-span-2">
              <CardHeader className="items-center">
                <CardTitle className="flex items-center gap-1.5">
                  <CalendarClock className="size-4 text-indigo-500" />
                  予定時間と実際の時間
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-[12px] leading-relaxed text-slate-600 dark:text-slate-300">
                  {content.timeComparison}
                </p>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {stats.subjects.map((subject) => (
                    <div
                      key={subject.subject}
                      className="flex items-center justify-between rounded-lg border border-slate-200/80 px-2.5 py-1.5 text-[11px] dark:border-slate-800"
                    >
                      <span className="font-medium text-slate-700 dark:text-slate-200">
                        {subject.subject}
                      </span>
                      <span className="tabular-nums text-slate-500 dark:text-slate-400">
                        {formatMinutes(subject.actualMinutes)} / 予定{" "}
                        {formatMinutes(subject.plannedMinutes)}
                      </span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
            <BulletSection
              icon={<TrendingUp className="size-4 text-emerald-500" />}
              title="学習の良かった点"
              items={content.goodPoints ?? []}
              tone="good"
            />
            <BulletSection
              icon={<Wrench className="size-4 text-amber-500" />}
              title="改善できそうな点"
              items={content.improvements ?? []}
              tone="warn"
            />
          </div>

          <Card className="border-violet-200/60 bg-violet-50/50 dark:border-violet-400/20 dark:bg-violet-500/10">
            <CardHeader className="items-center">
              <CardTitle className="flex items-center gap-1.5">
                <Lightbulb className="size-4 text-violet-500" />
                明日に向けた具体的なアドバイス
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="space-y-1.5">
                {(content.tomorrow ?? []).map((item, index) => (
                  <li
                    key={`tomorrow-${index}`}
                    className="flex gap-2 text-[12px] leading-relaxed text-slate-700 dark:text-slate-200"
                  >
                    <BookOpenCheck className="mt-0.5 size-3.5 shrink-0 text-violet-500" />
                    {item}
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
