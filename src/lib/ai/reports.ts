import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { jstDayRange } from "@/lib/date";
import type { StudyTask } from "@/lib/types";
import { fetchTasksBetween } from "./context";
import { generateJsonWithRetry } from "./json";
import { buildReportPrompt } from "./prompts";
import { modelOverrideFor, resolveProvider } from "./provider";
import {
  AiError,
  aiReportContentSchema,
  friendlyAiError,
  type AiReportContent,
  type DailyReportStats,
} from "./shared";
import type { DailyReportRow } from "@/lib/data/ai";
import { canNotify, notifyUser } from "@/lib/notifications/notify";

export async function buildDailyReportStats(
  supabase: SupabaseClient,
  userId: string,
  date: string,
): Promise<DailyReportStats> {
  const { startIso, endIso } = jstDayRange(date);
  const tasks = await fetchTasksBetween(supabase, userId, startIso, endIso);

  const completed = tasks.filter((task) => task.is_completed).length;
  const plannedMinutes = tasks.reduce((sum, task) => sum + task.planned_minutes, 0);
  const actualMinutes = tasks.reduce((sum, task) => sum + task.actual_minutes, 0);

  const overtimeTasks = tasks
    .filter(
      (task) => task.actual_minutes > task.planned_minutes && task.actual_minutes > 0,
    )
    .sort(
      (a, b) =>
        b.actual_minutes - b.planned_minutes - (a.actual_minutes - a.planned_minutes),
    )
    .slice(0, 5)
    .map((task) => ({
      title: task.title,
      subject: task.subject,
      plannedMinutes: task.planned_minutes,
      actualMinutes: task.actual_minutes,
      overtimeMinutes: task.actual_minutes - task.planned_minutes,
    }));

  const subjectMap = new Map<
    string,
    {
      subject: string;
      plannedMinutes: number;
      actualMinutes: number;
      completedCount: number;
      taskCount: number;
    }
  >();
  for (const task of tasks) {
    const current = subjectMap.get(task.subject) ?? {
      subject: task.subject,
      plannedMinutes: 0,
      actualMinutes: 0,
      completedCount: 0,
      taskCount: 0,
    };
    current.plannedMinutes += task.planned_minutes;
    current.actualMinutes += task.actual_minutes;
    current.taskCount += 1;
    if (task.is_completed) current.completedCount += 1;
    subjectMap.set(task.subject, current);
  }

  const { data: review } = await supabase
    .from("daily_reviews")
    .select("id, summary")
    .eq("user_id", userId)
    .eq("review_date", date)
    .maybeSingle();

  const reasonCounts = new Map<string, number>();
  if (review?.id) {
    const { data: details } = await supabase
      .from("task_review_details")
      .select("postponed_reason")
      .eq("user_id", userId)
      .eq("review_id", review.id);

    for (const detail of (details ?? []) as {
      postponed_reason: string[] | null;
    }[]) {
      for (const reason of detail.postponed_reason ?? []) {
        reasonCounts.set(reason, (reasonCounts.get(reason) ?? 0) + 1);
      }
    }
  }

  return {
    date,
    taskCount: tasks.length,
    completedCount: completed,
    incompleteCount: tasks.length - completed,
    plannedMinutes,
    actualMinutes,
    diffMinutes: actualMinutes - plannedMinutes,
    completionRate:
      tasks.length > 0 ? Math.round((completed / tasks.length) * 100) : 0,
    overtimeTasks,
    subjects: Array.from(subjectMap.values()).sort(
      (a, b) => b.actualMinutes - a.actualMinutes,
    ),
    postponedReasons: Array.from(reasonCounts.entries())
      .map(([reason, count]) => ({ reason, count }))
      .sort((a, b) => b.count - a.count),
    reviewSummary: review?.summary?.slice(0, 1500) ?? null,
  };
}

export type GenerateReportResult = {
  ok: boolean;
  report?: DailyReportRow;
  error?: string;
  skipped?: boolean;
};

export async function generateDailyReportFor(options: {
  supabase: SupabaseClient;
  userId: string;
  date: string;
  force?: boolean;
  preferredProvider?: string | null;
  model?: string | null;
}): Promise<GenerateReportResult> {
  const { supabase, userId, date, force = false } = options;

  const { data: existing } = await supabase
    .from("ai_daily_reports")
    .select("id, report_date, status, provider, model, content, error, generated_at")
    .eq("user_id", userId)
    .eq("report_date", date)
    .maybeSingle();

  if (existing?.status === "ready" && !force) {
    return { ok: true, report: existing as DailyReportRow, skipped: true };
  }

  const provider = resolveProvider(options.preferredProvider);
  if (!provider) {
    throw new AiError(
      "missing_key",
      "AIプロバイダーのAPIキーが設定されていません。",
    );
  }

  const stats = await buildDailyReportStats(supabase, userId, date);
  const prompt = buildReportPrompt(stats);
  const requestedModel = modelOverrideFor(
    provider.id,
    options.preferredProvider,
    options.model,
  );

  let content: AiReportContent;
  let model: string;
  try {
    const { data, result } = await generateJsonWithRetry(
      provider,
      {
        system: prompt.system,
        messages: [{ role: "user", content: prompt.user }],
        json: true,
        temperature: 0.3,
        maxTokens: 1800,
        model: requestedModel,
      },
      aiReportContentSchema,
    );
    model = result.model;
    content = data;
  } catch (error) {
    const message = friendlyAiError(error).slice(0, 1000);
    // Keep a previously successful report if a force regeneration fails.
    if (existing?.status !== "ready") {
      await supabase.from("ai_daily_reports").upsert(
        {
          user_id: userId,
          report_date: date,
          status: "failed",
          provider: provider.id,
          model: requestedModel ?? provider.defaultModel,
          content: {},
          error: message,
          generated_at: new Date().toISOString(),
        },
        { onConflict: "user_id,report_date" },
      );
    }
    return { ok: false, error: message };
  }

  const { data, error } = await supabase
    .from("ai_daily_reports")
    .upsert(
      {
        user_id: userId,
        report_date: date,
        status: "ready",
        provider: provider.id,
        model,
        content,
        error: null,
        generated_at: new Date().toISOString(),
      },
      { onConflict: "user_id,report_date" },
    )
    .select("id, report_date, status, provider, model, content, error, generated_at")
    .single();

  if (error || !data) {
    console.error("[generateDailyReportFor:save]", error?.code ?? "unknown");
    return { ok: false, error: "レポートの保存に失敗しました。" };
  }

  if (await canNotify(supabase, userId, "report")) {
    await notifyUser(supabase, {
      userId,
      kind: "report",
      title: `${date} のAI学習レポートができました`,
      body: content.summary.slice(0, 200),
      href: `/ai-assistant/reports/${date}`,
      dedupeKey: `report:${date}`,
    });
  }

  return { ok: true, report: data as DailyReportRow };
}

export function summarizeTaskForContext(task: StudyTask) {
  return {
    id: task.id,
    title: task.title,
    subject: task.subject,
    plannedMinutes: task.planned_minutes,
    actualMinutes: task.actual_minutes,
    completed: task.is_completed,
  };
}
