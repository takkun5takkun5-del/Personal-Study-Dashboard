import type { Metadata } from "next";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  CalendarDays,
  FileText,
  Sparkles,
} from "lucide-react";
import { requireUser } from "@/lib/auth";
import { listDailyReports } from "@/lib/data/ai";
import type { AiReportContent } from "@/lib/ai/shared";
import { GenerateReportButton } from "@/components/ai/generate-report-button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { formatDateJa, formatJst, todayJst } from "@/lib/date";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "日次レポート",
};

export default async function ReportsPage() {
  const user = await requireUser();
  const reports = await listDailyReports(user.id, 40);
  const today = todayJst();
  const hasToday = reports.some(
    (report) => report.report_date === today && report.status === "ready",
  );

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Daily Report"
        title="AI日次レポート"
        description="毎日の予定・実績・振り返りをAIが分析します。数値はTypeScript側で集計し、AIは解釈とアドバイスだけを生成します。"
        actions={<GenerateReportButton />}
      />

      {!hasToday ? (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-indigo-200/60 bg-indigo-50/60 px-4 py-3 text-[11px] leading-relaxed text-indigo-700 dark:border-indigo-400/20 dark:bg-indigo-400/10 dark:text-indigo-300">
          <Sparkles className="size-3.5 shrink-0" />
          今日のレポートはまだありません。21:00以降に自動生成されます（Cron設定時）。手動で生成することもできます。
        </div>
      ) : null}

      {reports.length === 0 ? (
        <EmptyState
          icon={<FileText className="size-5" />}
          title="レポートはまだありません"
          description="学習予定を登録してから「今日のレポートを生成」を押すと、AIが成果と改善点をまとめます。"
          action={<GenerateReportButton />}
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {reports.map((report) => {
            const content =
              report.status === "ready"
                ? (report.content as AiReportContent)
                : null;
            return (
              <Link
                key={report.id}
                href={`/ai-assistant/reports/${report.report_date}`}
                className="group block"
              >
                <Card className="h-full p-4 transition group-hover:border-indigo-300 group-hover:shadow-md dark:group-hover:border-indigo-500/40">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="flex size-9 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                        <CalendarDays className="size-4" />
                      </span>
                      <div>
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                          {formatDateJa(report.report_date)}
                        </p>
                        <p className="text-[10px] text-slate-400">
                          {formatJst(report.generated_at, "HH:mm")} 生成
                        </p>
                      </div>
                    </div>
                    <Badge
                      variant={report.status === "ready" ? "success" : "danger"}
                    >
                      {report.status === "ready" ? "完成" : "失敗"}
                    </Badge>
                  </div>

                  {content ? (
                    <p className="mt-3 line-clamp-3 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                      {content.summary}
                    </p>
                  ) : (
                    <p className="mt-3 flex items-start gap-1.5 text-[11px] leading-relaxed text-rose-600 dark:text-rose-400">
                      <AlertCircle className="mt-0.5 size-3 shrink-0" />
                      {report.error ?? "生成に失敗しました。再生成してください。"}
                    </p>
                  )}

                  <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                    <span className="text-[9px] uppercase tracking-wide text-slate-400">
                      {report.provider} / {report.model}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[10px] font-medium text-indigo-600 dark:text-indigo-400">
                      詳細
                      <ArrowRight className="size-3" />
                    </span>
                  </div>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
