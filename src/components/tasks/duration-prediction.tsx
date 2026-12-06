"use client";

import { useState } from "react";
import {
  AlertCircle,
  Brain,
  Check,
  Loader2,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { predictDurationAction } from "@/lib/actions/ai";
import type { DurationPrediction } from "@/lib/ai/shared";
import type { Subject } from "@/lib/types";
import { formatMinutes } from "@/lib/utils";

const CONFIDENCE_LABEL = {
  high: "根拠が十分",
  medium: "やや参考",
  low: "参考値",
} as const;

export function DurationPrediction({
  subject,
  title,
  targetPages,
  targetQuestions,
  startTime,
  onApply,
}: {
  subject: Subject;
  title: string;
  targetPages: number | null;
  targetQuestions: number | null;
  startTime: string;
  onApply: (endTime: string) => void;
}) {
  const [result, setResult] = useState<DurationPrediction | null>(null);
  const [loading, setLoading] = useState(false);

  const resetKey = `${subject}|${title}|${targetPages ?? ""}|${targetQuestions ?? ""}`;
  const [lastResetKey, setLastResetKey] = useState(resetKey);
  if (lastResetKey !== resetKey) {
    setLastResetKey(resetKey);
    setResult(null);
  }

  async function handlePredict() {
    setLoading(true);
    try {
      const data = await predictDurationAction({
        subject,
        title,
        targetPages,
        targetQuestions,
      });
      setResult(data);
    } catch {
      setResult({
        ok: false,
        reason: "予測に失敗しました。時間をおいてお試しください。",
        sampleSize: 0,
      });
    } finally {
      setLoading(false);
    }
  }

  function applyMinutes(minutes: number) {
    const [hours, mins] = startTime.split(":").map(Number);
    const total = Math.min(23 * 60 + 59, hours * 60 + mins + minutes);
    onApply(
      `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`,
    );
  }

  return (
    <div className="rounded-xl border border-violet-200/60 bg-violet-50/40 p-3 dark:border-violet-400/20 dark:bg-violet-400/5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-[11px] font-medium text-violet-700 dark:text-violet-300">
          <Sparkles className="size-3.5" />
          過去の実績から学習時間を予測
        </p>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={handlePredict}
          loading={loading}
        >
          {loading ? null : <Brain className="size-3.5" />}
          予測する
        </Button>
      </div>

      {result ? (
        result.ok ? (
          <div className="mt-2.5 space-y-2">
            <div className="flex flex-wrap items-end gap-2">
              <p className="text-lg font-semibold tabular-nums text-violet-800 dark:text-violet-200">
                約{formatMinutes(result.minMinutes)}〜
                {formatMinutes(result.maxMinutes)}
              </p>
              <Badge variant="indigo">{CONFIDENCE_LABEL[result.confidence]}</Badge>
              <span className="text-[10px] text-slate-400">
                実績 {result.sampleSize}件
              </span>
            </div>
            <p className="text-[10px] leading-relaxed text-slate-500 dark:text-slate-400">
              {result.basis}。予測の目安は {formatMinutes(result.minutes)} です。
              あくまで参考値なので、自由に変更できます。
            </p>
            <Button
              type="button"
              variant="subtle"
              size="sm"
              onClick={() => applyMinutes(result.minutes)}
            >
              <Check className="size-3.5" />
              予定時間に反映（{formatMinutes(result.minutes)}）
            </Button>
          </div>
        ) : (
          <p className="mt-2.5 flex items-start gap-1.5 text-[10px] leading-relaxed text-slate-500 dark:text-slate-400">
            <AlertCircle className="mt-0.5 size-3.5 shrink-0 text-amber-500" />
            {result.reason}
          </p>
        )
      ) : loading ? (
        <p className="mt-2.5 flex items-center gap-1.5 text-[10px] text-slate-400">
          <Loader2 className="size-3 animate-spin" />
          同じ科目の実績を集計しています…
        </p>
      ) : (
        <p className="mt-2 text-[10px] leading-relaxed text-slate-400">
          同科目の完了実績が3件以上あると、中央値とばらつきから予測します。データはAI APIに送信しません。
        </p>
      )}
    </div>
  );
}
