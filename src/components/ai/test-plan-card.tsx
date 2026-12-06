"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CalendarDays,
  Check,
  Plus,
  RotateCcw,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { MarkdownText } from "@/components/ui/markdown-text";
import { applyTestPlanAction } from "@/lib/actions/ai";
import type { TestPlan, TestPlanItem } from "@/lib/ai/shared";
import { formatDateJa, formatDateWithYearJa } from "@/lib/date";
import { cn, formatMinutes } from "@/lib/utils";

const STATUS_META: Record<
  TestPlan["status"],
  { label: string; variant: "success" | "warning" | "danger" | "indigo" | "default" }
> = {
  pending: { label: "承認待ち", variant: "warning" },
  applied: { label: "適用済み", variant: "success" },
  partial: { label: "一部適用", variant: "indigo" },
  rejected: { label: "却下", variant: "default" },
};

const REVERSE_META: Record<
  NonNullable<TestPlan["plan"]["reverse"]>["status"],
  { label: string; variant: "success" | "warning" | "danger" | "indigo" | "default" }
> = {
  done: { label: "達成済み", variant: "success" },
  on_track: { label: "余裕あり", variant: "success" },
  tight: { label: "ぎりぎり", variant: "warning" },
  overloaded: { label: "時間不足", variant: "danger" },
  overdue: { label: "期限切れ", variant: "danger" },
};

export function TestPlanCard({ plan }: { plan: TestPlan }) {
  const router = useRouter();
  const applicable = useMemo(
    () =>
      (plan.plan.items ?? [])
        .filter((item) => !item.warning)
        .map((item) => item.index),
    [plan.plan.items],
  );
  const [selected, setSelected] = useState<number[]>(applicable);
  const [busy, setBusy] = useState<"apply" | "reject" | null>(null);
  const pending = plan.status === "pending";
  const status = STATUS_META[plan.status];

  const grouped = useMemo(() => {
    const map = new Map<string, TestPlanItem[]>();
    for (const item of plan.plan.items ?? []) {
      const list = map.get(item.date) ?? [];
      list.push(item);
      map.set(item.date, list);
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [plan.plan.items]);

  const reverse = plan.plan.reverse;
  const reverseTargetByDate = useMemo(() => {
    const map = new Map<string, { minutes: number; pages: number; questions: number }>();
    for (const day of reverse?.days ?? []) {
      map.set(day.date, day);
    }
    return map;
  }, [reverse]);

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
      const result = await applyTestPlanAction(plan.id, indexes);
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
          <CardTitle className="flex flex-wrap items-center gap-1.5">
            <CalendarDays className="size-4 text-indigo-500" />
            {plan.test_name}
            <Badge variant="outline">{plan.subject}</Badge>
          </CardTitle>
          <p className="mt-1 text-[10px] text-slate-400">
            {formatDateWithYearJa(plan.test_date)} ・ 1日 {plan.daily_minutes}分まで
            {plan.target_score != null ? ` ・ 目標 ${plan.target_score}点` : ""}
          </p>
          <MarkdownText
            text={plan.plan.summary}
            className="mt-1 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300"
          />
          {reverse ? (
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <Badge variant={REVERSE_META[reverse.status].variant} className="text-[9px]">
                逆算: {REVERSE_META[reverse.status].label}
              </Badge>
              <span className="text-[10px] leading-relaxed text-slate-500 dark:text-slate-400">
                学習日{reverse.studyDays}日・必要合計{formatMinutes(reverse.totalRequiredMinutes)}
                {reverse.reviewDate
                  ? `・${formatDateJa(reverse.reviewDate)}は復習日`
                  : ""}
                。{reverse.message}
              </span>
            </div>
          ) : null}
        </div>
        <Badge variant={status.variant} className="shrink-0">
          {status.label}
        </Badge>
      </CardHeader>

      <CardContent className="space-y-3">
        {grouped.map(([date, items]) => {
          const total = items.reduce((sum, item) => sum + item.minutes, 0);
          const target = reverseTargetByDate.get(date);
          return (
            <div key={date}>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                  {formatDateJa(date)}
                  {reverse?.reviewDate === date ? (
                    <span className="ml-1 text-[9px] font-normal text-indigo-500">
                      復習日
                    </span>
                  ) : null}
                </p>
                <span className="text-[9px] tabular-nums text-slate-400">
                  {target
                    ? `目安 ${formatMinutes(target.minutes)}${target.pages ? `・${target.pages}ページ` : ""}${target.questions ? `・${target.questions}問` : ""} / `
                    : ""}
                  合計 {formatMinutes(total)}
                </span>
              </div>
              <div className="space-y-1.5">
                {items.map((item) => {
                  const checked = selected.includes(item.index);
                  return (
                    <div
                      key={`${item.date}-${item.index}`}
                      className={cn(
                        "rounded-xl border p-2.5 transition",
                        item.warning
                          ? "border-amber-200/70 bg-amber-50/50 dark:border-amber-400/20 dark:bg-amber-400/5"
                          : checked
                            ? "border-indigo-200/80 bg-indigo-50/40 dark:border-indigo-400/20 dark:bg-indigo-400/5"
                            : "border-slate-200/80 dark:border-slate-800",
                      )}
                    >
                      <div className="flex items-start gap-2">
                        {pending && !item.warning ? (
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={checked}
                            aria-label="この項目を追加対象にする"
                            onClick={() => toggle(item.index)}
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
                          <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded bg-indigo-500/10 text-indigo-500">
                            <Plus className="size-3" />
                          </span>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[11px] font-semibold text-slate-800 dark:text-slate-100">
                              {item.title}
                            </span>
                            {item.isReview ? (
                              <Badge variant="indigo" className="text-[9px]">
                                <RotateCcw className="size-2.5" />
                                復習
                              </Badge>
                            ) : null}
                            <span className="text-[10px] tabular-nums text-slate-400">
                              {item.startTime}–{item.endTime}（{item.minutes}分）
                            </span>
                          </div>
                          {item.focus ? (
                            <MarkdownText
                              text={item.focus}
                              className="mt-0.5 text-[10px] leading-relaxed text-slate-500 dark:text-slate-400"
                            />
                          ) : null}
                          {item.warning ? (
                            <p className="mt-1 flex items-start gap-1 text-[10px] leading-relaxed text-amber-700 dark:text-amber-300">
                              <AlertTriangle className="mt-0.5 size-3 shrink-0" />
                              {item.warning}
                            </p>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}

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
              選択した項目を予定に追加（{selected.length}件）
            </Button>
          </div>
        ) : (
          <p className="pt-1 text-[10px] text-slate-400">
            この計画は処理済みです。
          </p>
        )}
      </CardContent>
    </Card>
  );
}
