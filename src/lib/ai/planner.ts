import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  addDaysToDateString,
  dateRangeIso,
  jstDateOf,
  jstDateTimeToUtc,
  todayJst,
} from "@/lib/date";
import {
  buildStudyContext,
  fetchTasksBetween,
  toContextTask,
  type StudyContext,
} from "./context";
import { generateJsonWithRetry } from "./json";
import { inputBudgetForProvider } from "./prompt-budget";
import { buildPlannerPrompt } from "./prompts";
import { modelOverrideFor, resolveProviderForFeature } from "./provider";
import {
  estimateUnitMinutes,
  planReverse,
  type ReversePlan,
  type UnitStream,
} from "./reverse-planner";
import {
  AiError,
  aiTestPlanResponseSchema,
  type AiTestPlanResponse,
  type TestPlanContent,
  type TestPlanItem,
} from "./shared";
import { canNotify, notifyUser } from "@/lib/notifications/notify";
import type { Subject } from "@/lib/types";

export type PlannerInput = {
  testName: string;
  testDate: string;
  subject: Subject;
  scope: string;
  pageCount: number | null;
  questionCount: number | null;
  weakUnits: string;
  targetScore: number | null;
  dailyMinutes: number;
};

type Interval = { start: number; end: number; label: string };

function overlaps(a: { start: number; end: number }, b: { start: number; end: number }) {
  return a.start < b.end && a.end > b.start;
}

function normalizeTime(value: string): string {
  const [hours, minutes] = value.split(":");
  return `${String(Number(hours)).padStart(2, "0")}:${String(Number(minutes)).padStart(2, "0")}`;
}

function daysBetween(from: string, to: string): number {
  return Math.round(
    (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) /
      86_400_000,
  );
}

function validateItems(
  raw: AiTestPlanResponse,
  input: PlannerInput,
  context: StudyContext,
  testDate: string,
  reverse: ReversePlan | null = null,
): TestPlanContent {
  const today = todayJst();
  const lastStudyDay = addDaysToDateString(testDate, -1);
  const intervals: Interval[] = [
    ...context.todayTasks,
    ...context.upcomingTasks,
  ]
    .filter((task) => task.hasStartTime)
    .map((task) => ({
      start: new Date(task.start).getTime(),
      end: new Date(task.end).getTime(),
      label: task.title,
    }));

  const existingMinutes = new Map<string, number>();
  for (const task of [...context.todayTasks, ...context.upcomingTasks]) {
    const date = jstDateOf(task.start);
    existingMinutes.set(
      date,
      (existingMinutes.get(date) ?? 0) + task.plannedMinutes,
    );
  }

  const perDay = new Map<string, number>();
  const items: TestPlanItem[] = raw.items.map((item, index) => {
    const startTime = normalizeTime(item.startTime);
    const start = jstDateTimeToUtc(item.date, startTime);
    const end = new Date(start.getTime() + item.minutes * 60_000);
    const startAt = start.toISOString();
    const endAt = end.toISOString();
    const endTime = endAt
      ? new Intl.DateTimeFormat("en-GB", {
          timeZone: "Asia/Tokyo",
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        }).format(end)
      : startTime;

    const base: TestPlanItem = {
      index,
      date: item.date,
      title: item.title.slice(0, 100),
      subject: item.subject,
      startTime,
      endTime,
      minutes: item.minutes,
      focus: item.focus,
      isReview: item.isReview,
      startAt,
      endAt,
      warning: null,
    };

    if (item.date < today || item.date > lastStudyDay) {
      return { ...base, warning: "テスト前日までの日付にしてください。" };
    }
    if (
      reverse?.reviewDate &&
      item.date === reverse.reviewDate &&
      !item.isReview
    ) {
      return { ...base, warning: "テスト前日は復習専用です。" };
    }
    if (jstDateOf(endAt) !== item.date) {
      return {
        ...base,
        warning: "終了時刻が翌日になる予定は作成できません。",
      };
    }
    if (item.minutes > input.dailyMinutes) {
      return {
        ...base,
        warning: `1日の学習可能時間（${input.dailyMinutes}分）を超えています。`,
      };
    }

    const interval = { start: start.getTime(), end: end.getTime() };
    const conflict = intervals.find((existing) => overlaps(interval, existing));
    if (conflict) {
      return { ...base, warning: `「${conflict.label}」と時間が重複します。` };
    }

    const dayTotal =
      (perDay.get(item.date) ?? 0) + (existingMinutes.get(item.date) ?? 0);
    if (dayTotal + item.minutes > input.dailyMinutes) {
      return {
        ...base,
        warning: `この日の合計が上限（${input.dailyMinutes}分）を超えます。`,
      };
    }

    intervals.push({ ...interval, label: item.title });
    perDay.set(item.date, (perDay.get(item.date) ?? 0) + item.minutes);
    return base;
  });

  return { summary: raw.summary, items };
}

export async function generateTestPlanFor(options: {
  supabase: SupabaseClient;
  userId: string;
  input: PlannerInput;
  preferredProvider?: string | null;
  model?: string | null;
}): Promise<{ ok: boolean; planId?: string; error?: string }> {
  const today = todayJst();
  const daysRemaining = daysBetween(today, options.input.testDate);
  if (daysRemaining < 1) {
    return { ok: false, error: "テスト日は明日以降にしてください。" };
  }
  if (daysRemaining > 180) {
    return { ok: false, error: "テスト日は180日以内にしてください。" };
  }

  const provider = resolveProviderForFeature(
    "planner",
    options.preferredProvider,
  );
  if (!provider) {
    throw new AiError(
      "missing_key",
      "AIプロバイダーのAPIキーが設定されていません。",
    );
  }

  const context = await buildStudyContext(options.supabase, options.userId);
  const { startIso, endIso } = dateRangeIso(
    today,
    addDaysToDateString(options.input.testDate, 1),
  );
  const rangeTasks = await fetchTasksBetween(
    options.supabase,
    options.userId,
    startIso,
    endIso,
  );
  context.upcomingTasks = rangeTasks
    .filter((task) => jstDateOf(task.start_at) > today)
    .map(toContextTask)
    // Keep the prompt bounded even when the test is months away.
    .slice(0, 200);

  // 決定的な逆算計算: 実績から1単位時間を推定し、既存予定を差し引いて日割りする
  const samplesSince = dateRangeIso(
    addDaysToDateString(today, -120),
    today,
  ).startIso;
  const { data: samples } = await options.supabase
    .from("study_tasks")
    .select("actual_minutes, target_pages, target_questions")
    .eq("user_id", options.userId)
    .eq("subject", options.input.subject)
    .eq("is_completed", true)
    .gt("actual_minutes", 0)
    .gte("start_at", samplesSince)
    .limit(300);

  const existingByDate = new Map<string, number>();
  for (const task of rangeTasks) {
    const date = jstDateOf(task.start_at);
    existingByDate.set(
      date,
      (existingByDate.get(date) ?? 0) + task.planned_minutes,
    );
  }
  const availableMinutesByDate: Record<string, number> = {};
  for (
    let date = today;
    date < options.input.testDate;
    date = addDaysToDateString(date, 1)
  ) {
    availableMinutesByDate[date] = Math.max(
      0,
      options.input.dailyMinutes - (existingByDate.get(date) ?? 0),
    );
  }

  const streams: UnitStream[] = [];
  if (options.input.pageCount) {
    streams.push({
      kind: "page",
      targetUnits: options.input.pageCount,
      minutesPerUnit: estimateUnitMinutes(samples ?? [], "page")
        .minutesPerUnit,
    });
  }
  if (options.input.questionCount) {
    streams.push({
      kind: "question",
      targetUnits: options.input.questionCount,
      minutesPerUnit: estimateUnitMinutes(samples ?? [], "question")
        .minutesPerUnit,
    });
  }

  const reverse =
    streams.length > 0
      ? planReverse({
          today,
          testDate: options.input.testDate,
          streams,
          dailyMinutes: options.input.dailyMinutes,
          availableMinutesByDate,
        })
      : null;

  if (reverse?.status === "overdue") {
    return { ok: false, error: reverse.message };
  }

  const prompt = buildPlannerPrompt(
    {
      testName: options.input.testName,
      testDate: options.input.testDate,
      subject: options.input.subject,
      scope: options.input.scope,
      pageCount: options.input.pageCount,
      questionCount: options.input.questionCount,
      weakUnits: options.input.weakUnits,
      targetScore: options.input.targetScore,
      dailyMinutes: options.input.dailyMinutes,
      daysRemaining,
      reverse,
    },
    context,
    inputBudgetForProvider(provider.id, 4000),
  );

  // エージェントとしての品質担保: 学習日のカバーが不足する出力は「助言だけ」の応答とみなして1回だけ再生成する
  let validated: TestPlanContent | null = null;
  let planResult: { provider: string; model: string } | null = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const correction =
      attempt === 0
        ? ""
        : "\n\n【再生成の指示】前回の出力は学習日を十分にカバーしていませんでした。今回は逆算プランの全学習日に最低1件のitemsを必ず配置し、日ごとの目安に沿ってください。一般的なアドバイスではなく、具体的な予定だけを返してください。";
    const { data: parsed, result } = await generateJsonWithRetry(
      provider,
      {
        system: prompt.system,
        messages: [{ role: "user", content: prompt.user + correction }],
        json: true,
        temperature: 0.3,
        maxTokens: 4000,
        model: modelOverrideFor(
          provider.id,
          options.preferredProvider,
          options.model,
        ),
      },
      aiTestPlanResponseSchema,
    );
    planResult = { provider: result.provider, model: result.model };
    validated = validateItems(
      parsed,
      options.input,
      context,
      options.input.testDate,
      reverse,
    );
    const applicableItems = validated.items.filter((item) => !item.warning);
    const coveredDays = new Set(applicableItems.map((item) => item.date));
    const requiredDays = reverse
      ? Math.max(1, Math.ceil(reverse.studyDays * 0.6))
      : Math.min(3, daysRemaining);
    if (coveredDays.size >= requiredDays) break;
  }
  const plan: TestPlanContent = {
    ...(validated as TestPlanContent),
    reverse: reverse ?? undefined,
  };
  const applicable = plan.items.filter((item) => !item.warning);
  if (applicable.length === 0) {
    return {
      ok: false,
      error: "適用できる計画を作成できませんでした。テスト日や1日の学習時間を調整してください。",
    };
  }

  const { data, error } = await options.supabase
    .from("ai_test_plans")
    .insert({
      user_id: options.userId,
      test_name: options.input.testName.slice(0, 100),
      test_date: options.input.testDate,
      subject: options.input.subject,
      scope: options.input.scope.slice(0, 2000),
      target_score: options.input.targetScore,
      daily_minutes: options.input.dailyMinutes,
      status: "pending",
      plan,
      provider: planResult?.provider ?? provider.id,
      model: planResult?.model ?? "",
    })
    .select("id")
    .single();

  if (error || !data) {
    console.error("[generateTestPlanFor]", error?.code ?? "unknown");
    return { ok: false, error: "計画の保存に失敗しました。" };
  }

  if (await canNotify(options.supabase, options.userId, "schedule")) {
    await notifyUser(options.supabase, {
      userId: options.userId,
      kind: "schedule",
      title: "テスト逆算プランを作成しました",
      body: `${options.input.testName}（${options.input.testDate}）の計画を確認してください。`,
      href: "/ai-assistant/planner",
      dedupeKey: `test-plan:${data.id}`,
    });
  }

  return { ok: true, planId: data.id as string };
}

export type ApplyPlanResult = {
  ok: boolean;
  applied: number;
  failed: number;
  message: string;
};

export async function applyTestPlanFor(options: {
  supabase: SupabaseClient;
  userId: string;
  planId: string;
  approvedIndexes: number[];
}): Promise<ApplyPlanResult> {
  const { supabase, userId, planId, approvedIndexes } = options;

  const { data: planRow, error } = await supabase
    .from("ai_test_plans")
    .select("id, status, plan, test_date, daily_minutes")
    .eq("user_id", userId)
    .eq("id", planId)
    .maybeSingle();

  if (error || !planRow) {
    return { ok: false, applied: 0, failed: 0, message: "計画が見つかりません。" };
  }
  if (planRow.status !== "pending") {
    return { ok: false, applied: 0, failed: 0, message: "この計画は処理済みです。" };
  }

  const content = planRow.plan as TestPlanContent;
  const approvedSet = new Set(approvedIndexes);
  const today = todayJst();
  const { startIso, endIso } = {
    startIso: jstDateTimeToUtc(today, "00:00").toISOString(),
    endIso: jstDateTimeToUtc(addDaysToDateString(today, 181), "00:00").toISOString(),
  };
  const tasks = await fetchTasksBetween(supabase, userId, startIso, endIso);
  const intervals: Interval[] = tasks
    .filter((task) => task.has_start_time !== false)
    .map((task) => ({
      start: new Date(task.start_at).getTime(),
      end: new Date(task.end_at).getTime(),
      label: task.title,
    }));

  const dailyLimit = (planRow.daily_minutes as number | null) ?? 0;
  const existingMinutesByDate = new Map<string, number>();
  for (const task of tasks) {
    const date = jstDateOf(task.start_at);
    existingMinutesByDate.set(
      date,
      (existingMinutesByDate.get(date) ?? 0) + task.planned_minutes,
    );
  }
  const addedMinutesByDate = new Map<string, number>();

  let applied = 0;
  let failed = 0;

  for (const item of content.items ?? []) {
    if (!approvedSet.has(item.index) || item.warning) continue;
    const startMs = new Date(item.startAt).getTime();
    const endMs = new Date(item.endAt).getTime();
    if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) {
      failed += 1;
      continue;
    }
    const itemDate = jstDateOf(new Date(startMs).toISOString());
    const itemMinutes = Math.round((endMs - startMs) / 60_000);
    if (
      itemDate < today ||
      itemDate >= (planRow.test_date as string) ||
      itemMinutes < 10 ||
      itemMinutes > 240
    ) {
      failed += 1;
      continue;
    }
    if (intervals.some((existing) => overlaps({ start: startMs, end: endMs }, existing))) {
      failed += 1;
      continue;
    }

    const dayTotal =
      (existingMinutesByDate.get(itemDate) ?? 0) +
      (addedMinutesByDate.get(itemDate) ?? 0);
    if (dailyLimit > 0 && dayTotal + itemMinutes > dailyLimit) {
      failed += 1;
      continue;
    }

    const { data: inserted, error: insertError } = await supabase
      .from("study_tasks")
      .insert({
        user_id: userId,
        title: item.title.slice(0, 100),
        subject: item.subject,
        start_at: new Date(startMs).toISOString(),
        end_at: new Date(endMs).toISOString(),
        planned_minutes: itemMinutes,
        has_start_time: true,
        priority: item.isReview ? "高" : "中",
        task_type: "通常課題",
        memo: item.focus
          ? `テスト逆算プラン: ${item.focus}`.slice(0, 500)
          : "テスト逆算プランで追加",
      })
      .select("id")
      .single();

    if (insertError || !inserted) {
      failed += 1;
      continue;
    }

    intervals.push({ start: startMs, end: endMs, label: item.title });
    addedMinutesByDate.set(itemDate, dayTotal + itemMinutes);
    applied += 1;
  }

  const status =
    approvedSet.size === 0
      ? "rejected"
      : failed === 0
        ? "applied"
        : applied > 0
          ? "partial"
          : "rejected";

  await supabase
    .from("ai_test_plans")
    .update({ status, decided_at: new Date().toISOString() })
    .eq("id", planId)
    .eq("user_id", userId);

  return {
    ok: applied > 0,
    applied,
    failed,
    message:
      applied > 0
        ? `${applied}件の学習予定を追加しました${failed > 0 ? `（${failed}件は重複等で追加できませんでした）` : ""}。`
        : approvedSet.size === 0
          ? "計画を却下しました。"
          : "予定を追加できませんでした。既存の予定との重複を確認してください。",
  };
}
