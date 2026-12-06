"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Sparkles, Target } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  FieldError,
  Input,
  Label,
  Select,
  Textarea,
} from "@/components/ui/form";
import { generateTestPlanAction } from "@/lib/actions/ai";
import {
  FALLBACK_MINUTES_PER_UNIT,
  planReverse,
  type UnitStream,
} from "@/lib/ai/reverse-planner";
import { SUBJECTS, type Subject } from "@/lib/types";
import { addDaysToDateString, todayJst } from "@/lib/date";
import { plannerInputSchema } from "@/lib/validation";
import { safeParseInt } from "@/lib/utils";

type FormState = {
  testName: string;
  testDate: string;
  subject: Subject;
  scope: string;
  pageCount: string;
  questionCount: string;
  weakUnits: string;
  targetScore: string;
  dailyMinutes: string;
};

function initialState(): FormState {
  return {
    testName: "",
    testDate: "",
    subject: "数学",
    scope: "",
    pageCount: "",
    questionCount: "",
    weakUnits: "",
    targetScore: "",
    dailyMinutes: "120",
  };
}

export function PlannerForm() {
  const router = useRouter();
  const [form, setForm] = useState<FormState>(initialState);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);

  // 送信前の概算プレビュー（実績による1単位時間の調整はサーバー側で行う）
  const preview = (() => {
    const today = todayJst();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(form.testDate) || form.testDate <= today) {
      return null;
    }
    const streams: UnitStream[] = [];
    const pages = safeParseInt(form.pageCount);
    const questions = safeParseInt(form.questionCount);
    if (pages && pages > 0) {
      streams.push({
        kind: "page",
        targetUnits: pages,
        minutesPerUnit: FALLBACK_MINUTES_PER_UNIT.page,
      });
    }
    if (questions && questions > 0) {
      streams.push({
        kind: "question",
        targetUnits: questions,
        minutesPerUnit: FALLBACK_MINUTES_PER_UNIT.question,
      });
    }
    if (streams.length === 0) return null;
    return planReverse({
      today,
      testDate: form.testDate,
      streams,
      dailyMinutes: safeParseInt(form.dailyMinutes) ?? 120,
    });
  })();

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((previous) => ({ ...previous, [key]: value }));
    setErrors((previous) => {
      if (!previous[key]) return previous;
      const next = { ...previous };
      delete next[key];
      return next;
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrors({});

    const input = {
      testName: form.testName,
      testDate: form.testDate,
      subject: form.subject,
      scope: form.scope,
      pageCount:
        form.pageCount.trim() === "" ? null : safeParseInt(form.pageCount),
      questionCount:
        form.questionCount.trim() === ""
          ? null
          : safeParseInt(form.questionCount),
      weakUnits: form.weakUnits,
      targetScore:
        form.targetScore.trim() === ""
          ? null
          : safeParseInt(form.targetScore),
      dailyMinutes: safeParseInt(form.dailyMinutes) ?? 120,
    };

    const parsed = plannerInputSchema.safeParse(input);
    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "form");
        if (!nextErrors[key]) nextErrors[key] = issue.message;
      }
      setErrors(nextErrors);
      return;
    }

    setLoading(true);
    try {
      const result = await generateTestPlanAction(parsed.data);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(result.message ?? "計画を作成しました");
      setForm((previous) => ({ ...previous, testName: "", scope: "" }));
      router.refresh();
    } catch {
      toast.error("計画の作成に失敗しました。");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="plan-name">
            テスト名 <span className="text-rose-500">*</span>
          </Label>
          <Input
            id="plan-name"
            value={form.testName}
            onChange={(event) => update("testName", event.target.value)}
            placeholder="例：期末テスト"
            maxLength={100}
          />
          <FieldError>{errors.testName}</FieldError>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <Label htmlFor="plan-date">
              テスト日 <span className="text-rose-500">*</span>
            </Label>
            <Input
              id="plan-date"
              type="date"
              min={addDaysToDateString(todayJst(), 1)}
              value={form.testDate}
              onChange={(event) => update("testDate", event.target.value)}
            />
            <FieldError>{errors.testDate}</FieldError>
          </div>
          <div>
            <Label htmlFor="plan-subject">教科</Label>
            <Select
              id="plan-subject"
              value={form.subject}
              onChange={(event) =>
                update("subject", event.target.value as Subject)
              }
            >
              {SUBJECTS.map((subject) => (
                <option key={subject} value={subject}>
                  {subject}
                </option>
              ))}
            </Select>
          </div>
        </div>
      </div>

      <div>
        <Label htmlFor="plan-scope">
          出題範囲 <span className="text-rose-500">*</span>
        </Label>
        <Textarea
          id="plan-scope"
          value={form.scope}
          onChange={(event) => update("scope", event.target.value)}
          placeholder="例：教科書 p.20〜58、二次関数、図形と方程式"
          maxLength={2000}
          rows={3}
        />
        <FieldError>{errors.scope}</FieldError>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div>
          <Label htmlFor="plan-pages">ページ数</Label>
          <Input
            id="plan-pages"
            type="number"
            min={0}
            inputMode="numeric"
            value={form.pageCount}
            onChange={(event) => update("pageCount", event.target.value)}
            placeholder="任意"
          />
        </div>
        <div>
          <Label htmlFor="plan-questions">問題数</Label>
          <Input
            id="plan-questions"
            type="number"
            min={0}
            inputMode="numeric"
            value={form.questionCount}
            onChange={(event) => update("questionCount", event.target.value)}
            placeholder="任意"
          />
        </div>
        <div>
          <Label htmlFor="plan-score">目標点</Label>
          <Input
            id="plan-score"
            type="number"
            min={0}
            max={100}
            inputMode="numeric"
            value={form.targetScore}
            onChange={(event) => update("targetScore", event.target.value)}
            placeholder="任意"
          />
        </div>
        <div>
          <Label htmlFor="plan-daily">1日の学習時間</Label>
          <div className="relative">
            <Input
              id="plan-daily"
              type="number"
              min={15}
              max={480}
              step={15}
              inputMode="numeric"
              value={form.dailyMinutes}
              onChange={(event) => update("dailyMinutes", event.target.value)}
              className="pr-8"
            />
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[10px] text-slate-400">
              分
            </span>
          </div>
          <FieldError>{errors.dailyMinutes}</FieldError>
        </div>
      </div>

      <div>
        <Label htmlFor="plan-weak">苦手な単元（任意）</Label>
        <Textarea
          id="plan-weak"
          value={form.weakUnits}
          onChange={(event) => update("weakUnits", event.target.value)}
          placeholder="例：二次関数の最大・最小、証明問題"
          maxLength={1000}
          rows={2}
        />
        <FieldError>{errors.weakUnits}</FieldError>
      </div>

      {preview ? (
        <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3 dark:border-slate-800 dark:bg-slate-900/40">
          <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
            逆算プレビュー:{" "}
            {preview.status === "on_track"
              ? "余裕あり"
              : preview.status === "tight"
                ? "ぎりぎり"
                : preview.status === "overloaded"
                  ? "時間不足"
                  : preview.status === "done"
                    ? "達成済み"
                    : "期限切れ"}
            （学習日{preview.studyDays}日・必要合計{preview.totalRequiredMinutes}分）
          </p>
          <p className="mt-0.5 text-[10px] leading-relaxed text-slate-500 dark:text-slate-400">
            {preview.message}
            {preview.reviewDate
              ? ` ${preview.reviewDate} は復習日にします。`
              : ""}{" "}
            1ページ/1問あたりの時間は、生成時にあなたの実績から自動調整されます。
          </p>
        </div>
      ) : null}

      <div className="flex flex-col gap-2 rounded-xl border border-indigo-200/60 bg-indigo-50/50 p-3 dark:border-indigo-400/20 dark:bg-indigo-400/10 sm:flex-row sm:items-center sm:justify-between">
        <p className="flex items-center gap-1.5 text-[10px] leading-relaxed text-indigo-700 dark:text-indigo-300">
          <Target className="size-3.5 shrink-0" />
          残り日数・既存予定・実績から、テスト前日までの計画を作成します。
        </p>
        <Button type="submit" size="sm" loading={loading} className="shrink-0">
          <Sparkles className="size-3.5" />
          逆算プランを作成
        </Button>
      </div>
    </form>
  );
}
