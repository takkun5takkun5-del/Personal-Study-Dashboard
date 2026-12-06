import type { Metadata } from "next";
import Link from "next/link";
import { CalendarClock, CalendarDays, ShieldCheck } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { listScheduleProposals } from "@/lib/data/ai";
import { GenerateScheduleButton } from "@/components/ai/generate-schedule-button";
import { ScheduleProposalCard } from "@/components/ai/schedule-proposal-card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { buttonClasses } from "@/components/ui/button";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "スケジュール調整",
};

export default async function SchedulePage() {
  const user = await requireUser();
  const proposals = await listScheduleProposals(user.id, 20);

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Schedule"
        title="AIスケジュール調整"
        description="未完了タスク・テスト・提出期限・実績時間をもとに、無理のない再調整案を作ります。承認するまで予定は変更されません。"
        actions={
          <div className="flex flex-wrap gap-2">
            <Link
              href="/calendar"
              className={buttonClasses({ variant: "secondary", size: "sm" })}
            >
              <CalendarDays className="size-3.5" />
              カレンダー
            </Link>
            <GenerateScheduleButton />
          </div>
        }
      />

      <div className="flex items-start gap-2 rounded-2xl border border-emerald-200/60 bg-emerald-50/60 px-4 py-3 text-[11px] leading-relaxed text-emerald-800 dark:border-emerald-400/20 dark:bg-emerald-400/10 dark:text-emerald-300">
        <ShieldCheck className="mt-0.5 size-3.5 shrink-0" />
        <span>
          承認時にサーバー側で所有者・日時・重複・期限を再検証します。AIにデータベースの直接操作権限はありません。
        </span>
      </div>

      {proposals.length === 0 ? (
        <EmptyState
          icon={<CalendarClock className="size-5" />}
          title="調整案はまだありません"
          description="「調整案を作成」を押すと、AIが今後の予定と未完了タスクを確認して提案を作ります。"
          action={<GenerateScheduleButton />}
        />
      ) : (
        <div className="space-y-3">
          {proposals.map((proposal) => (
            <ScheduleProposalCard key={proposal.id} proposal={proposal} />
          ))}
        </div>
      )}
    </div>
  );
}
