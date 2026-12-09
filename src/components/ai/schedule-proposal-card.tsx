"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Trash2,
  ArrowRight,
  CalendarClock,
  Check,
  Plus,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { MarkdownText } from "@/components/ui/markdown-text";
import { applyScheduleProposalAction } from "@/lib/actions/ai";
import type { ScheduleChange, ScheduleProposal } from "@/lib/ai/shared";
import { formatJst } from "@/lib/date";
import { cn, formatMinutes } from "@/lib/utils";

const STATUS_META: Record<
  ScheduleProposal["status"],
  { label: string; variant: "success" | "warning" | "danger" | "indigo" | "default" }
> = {
  pending: { label: "承認待ち", variant: "warning" },
  applied: { label: "適用済み", variant: "success" },
  partial: { label: "一部適用", variant: "indigo" },
  rejected: { label: "却下", variant: "default" },
};

function changeDuration(change: ScheduleChange): number {
  return Math.max(
    0,
    Math.round(
      (Date.parse(change.newEnd) - Date.parse(change.newStart)) / 60_000,
    ),
  );
}

export function ScheduleProposalCard({
  proposal,
}: {
  proposal: ScheduleProposal;
}) {
  const router = useRouter();
  const applicable = proposal.changes
    .filter((change) => !change.warning)
    .map((change) => change.index);
  const [selected, setSelected] = useState<number[]>(applicable);
  const [busy, setBusy] = useState<"apply" | "reject" | null>(null);
  const pending = proposal.status === "pending";
  const status = STATUS_META[proposal.status];

  function toggle(index: number) {
    setSelected((previous) =>
      previous.includes(index)
        ? previous.filter((value) => value !== index)
        : [...previous, index],
    );
  }

  async function decide(indexes: number[], mode: "apply" | "reject") {
    setBusy(mode);
    try {
      const result = await applyScheduleProposalAction(proposal.id, indexes);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(result.message ?? "処理しました");
      router.refresh();
    } catch {
      toast.error("処理に失敗しました。");
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card>
      <CardHeader className="items-start">
        <div className="min-w-0">
          <CardTitle className="flex items-center gap-1.5">
            <CalendarClock className="size-4 text-indigo-500" />
            スケジュール調整案
          </CardTitle>
          <MarkdownText
            text={proposal.summary}
            className="mt-1 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300"
          />
          <p className="mt-1 text-[9px] text-slate-400">
            {formatJst(proposal.created_at, "yyyy年M月d日 HH:mm")} ・{" "}
            {proposal.provider} / {proposal.model}
          </p>
        </div>
        <Badge variant={status.variant} className="shrink-0">
          {status.label}
        </Badge>
      </CardHeader>

      <CardContent className="space-y-2">
        {proposal.changes.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-200 px-3 py-4 text-center text-[11px] text-slate-400 dark:border-slate-800">
            変更候補はありません。
          </p>
        ) : (
          proposal.changes.map((change) => {
            const checked = selected.includes(change.index);
            const duration = changeDuration(change);
            return (
              <div
                key={change.index}
                className={cn(
                  "rounded-xl border p-3 transition",
                  change.warning
                    ? "border-amber-200/70 bg-amber-50/50 dark:border-amber-400/20 dark:bg-amber-400/5"
                    : checked
                      ? "border-indigo-200/80 bg-indigo-50/40 dark:border-indigo-400/20 dark:bg-indigo-400/5"
                      : "border-slate-200/80 dark:border-slate-800",
                )}
              >
                <div className="flex items-start gap-2.5">
                  {pending && !change.warning ? (
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={checked}
                      aria-label="この変更を承認対象にする"
                      onClick={() => toggle(change.index)}
                      className={cn(
                        "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded border transition",
                        checked
                          ? "border-indigo-500 bg-indigo-500 text-white"
                          : "border-slate-300 dark:border-slate-600",
                      )}
                    >
                      {checked ? <Check className="size-3" /> : null}
                    </button>
                  ) : (
                    <span
                      className={cn(
                        "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded",
                        change.action === "create"
                          ? "bg-violet-500/10 text-violet-500"
                          : change.action === "delete"
                            ? "bg-rose-500/10 text-rose-500"
                            : change.action === "complete"
                              ? "bg-emerald-500/10 text-emerald-500"
                              : "bg-indigo-500/10 text-indigo-500",
                      )}
                    >
                      {change.action === "create" ? (
                        <Plus className="size-3" />
                      ) : change.action === "delete" ? (
                        <Trash2 className="size-3" />
                      ) : change.action === "complete" ? (
                        <CheckCircle2 className="size-3" />
                      ) : (
                        <ArrowRight className="size-3" />
                      )}
                    </span>
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                        {change.title || "（タイトルなし）"}
                      </span>
                      <Badge variant="outline" className="text-[9px]">
                        {change.subject}
                      </Badge>
                      <Badge variant="outline" className="text-[9px]">
                        {change.action === "create"
                          ? "追加"
                          : change.action === "delete"
                            ? "削除"
                            : change.action === "complete"
                              ? "完了"
                              : "移動"}
                      </Badge>
                      <span className="text-[10px] tabular-nums text-slate-400">
                        {formatMinutes(duration)}
                      </span>
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                      {change.action === "reschedule" && change.beforeStart ? (
                        <>
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-500 line-through dark:bg-slate-800 dark:text-slate-400">
                            {formatJst(change.beforeStart, "M/d（E） HH:mm")}
                          </span>
                          <ArrowRight className="size-3 text-slate-400" />
                        </>
                      ) : null}
                      {change.action === "delete" || change.action === "complete" ? (
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          対象: {formatJst(change.newStart, "M/d（E） HH:mm")} –{" "}
                          {formatJst(change.newEnd, "HH:mm")}
                        </span>
                      ) : (
                        <span className="rounded bg-indigo-500/10 px-1.5 py-0.5 font-medium text-indigo-700 dark:text-indigo-300">
                          {formatJst(change.newStart, "M/d（E） HH:mm")} –{" "}
                          {formatJst(change.newEnd, "HH:mm")}
                        </span>
                      )}
                    </div>

                    {change.reason ? (
                      <p className="mt-1.5 text-[10px] leading-relaxed text-slate-500 dark:text-slate-400">
                        {change.reason}
                      </p>
                    ) : null}

                    {change.warning ? (
                      <p className="mt-1.5 flex items-start gap-1 text-[10px] leading-relaxed text-amber-700 dark:text-amber-300">
                        <AlertTriangle className="mt-0.5 size-3 shrink-0" />
                        {change.warning}
                      </p>
                    ) : null}
                  </div>
                </div>
              </div>
            );
          })
        )}

        {pending ? (
          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:items-center sm:justify-between">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => void decide([], "reject")}
              loading={busy === "reject"}
              className="justify-start text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:text-rose-400 dark:hover:bg-rose-400/10"
            >
              <X className="size-3.5" />
              すべて却下
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => void decide(selected, "apply")}
              loading={busy === "apply"}
              disabled={selected.length === 0 || busy !== null}
            >
              <Check className="size-3.5" />
              選択した変更を適用（{selected.length}件）
            </Button>
          </div>
        ) : (
          <p className="pt-1 text-[10px] text-slate-400">
            この調整案は処理済みです。
          </p>
        )}
      </CardContent>
    </Card>
  );
}
