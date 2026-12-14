import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  addDaysToDateString,
  jstDateOf,
  jstDateTimeToUtc,
  jstTimeOf,
  todayJst,
} from "@/lib/date";
import {
  buildStudyContext,
  fetchTasksBetween,
} from "./context";
import { generateJsonWithRetry } from "./json";
import { inputBudgetForProvider } from "./prompt-budget";
import { buildSchedulePrompt } from "./prompts";
import { modelOverrideFor, resolveProviderForFeature } from "./provider";
import {
  AiError,
  aiScheduleResponseSchema,
  type ScheduleChange,
} from "./shared";
import { canNotify, notifyUser } from "@/lib/notifications/notify";
import {
  MAX_DAYS_AHEAD,
  MAX_DURATION,
  MIN_DURATION,
  overlaps,
  validateScheduleChanges,
  type Interval,
} from "./schedule-validate";

export { validateScheduleChanges } from "./schedule-validate";

function sanitizeSummary(summary: string): string {
  const cleaned = summary
    .split("\n")
    .filter((line) => !line.includes("|") && !/^\s*[-*]\s/.test(line))
    .join(" ")
    .trim();
  return (cleaned || "スケジュール変更案を作成しました。").slice(0, 200);
}

export async function generateScheduleProposalFor(options: {
  supabase: SupabaseClient;
  userId: string;
  preferredProvider?: string | null;
  model?: string | null;
  instruction?: string | null;
}): Promise<{ ok: boolean; proposalId?: string; error?: string }> {
  const provider = resolveProviderForFeature(
    "schedule",
    options.preferredProvider,
  );
  if (!provider) {
    throw new AiError(
      "missing_key",
      "AIプロバイダーのAPIキーが設定されていません。",
    );
  }

  const context = await buildStudyContext(options.supabase, options.userId);
  const prompt = buildSchedulePrompt(
    context,
    inputBudgetForProvider(provider.id, 2400),
    options.instruction?.trim() ? options.instruction.trim().slice(0, 500) : null,
  );
  const { data: parsed, result } = await generateJsonWithRetry(
    provider,
    {
      system: prompt.system,
      messages: [{ role: "user", content: prompt.user }],
      json: true,
      temperature: 0.3,
      maxTokens: 2400,
      model: modelOverrideFor(
        provider.id,
        options.preferredProvider,
        options.model,
      ),
    },
    aiScheduleResponseSchema,
  );
  const changes = validateScheduleChanges(parsed.changes, context);
  const applicable = changes.filter((change) => !change.warning);

  if (applicable.length === 0) {
    return {
      ok: false,
      error:
        changes.length === 0
          ? options.instruction
            ? "指示に沿った変更を作成できませんでした。対象のタスク名や日付を具体的に書いてみてください。"
            : "AIは変更が必要ないと判断しました。現在の予定は問題ありません。"
          : "適用できる変更がありませんでした。予定の重複や日付を確認してください。",
    };
  }

  const { data, error } = await options.supabase
    .from("ai_schedule_proposals")
    .insert({
      user_id: options.userId,
      status: "pending",
      summary: sanitizeSummary(parsed.summary),
      changes,
      provider: result.provider,
      model: result.model,
    })
    .select("id")
    .single();

  if (error || !data) {
    console.error("[generateScheduleProposalFor]", error?.code ?? "unknown");
    return { ok: false, error: "調整案の保存に失敗しました。" };
  }

  if (await canNotify(options.supabase, options.userId, "schedule")) {
    await notifyUser(options.supabase, {
      userId: options.userId,
      kind: "schedule",
      title: "AIがスケジュール調整案を作成しました",
      body: parsed.summary.slice(0, 200),
      href: "/ai-assistant/schedule",
      dedupeKey: `schedule:${data.id}`,
    });
  }

  return { ok: true, proposalId: data.id as string };
}

export type ApplyProposalResult = {
  ok: boolean;
  applied: number;
  failed: number;
  message: string;
};

export async function applyScheduleProposalFor(options: {
  supabase: SupabaseClient;
  userId: string;
  proposalId: string;
  approvedIndexes: number[];
}): Promise<ApplyProposalResult> {
  const { supabase, userId, proposalId, approvedIndexes } = options;

  const { data: proposal, error } = await supabase
    .from("ai_schedule_proposals")
    .select("id, status, changes")
    .eq("user_id", userId)
    .eq("id", proposalId)
    .maybeSingle();

  if (error || !proposal) {
    return { ok: false, applied: 0, failed: 0, message: "調整案が見つかりません。" };
  }
  if (proposal.status !== "pending") {
    return {
      ok: false,
      applied: 0,
      failed: 0,
      message: "この調整案はすでに処理済みです。",
    };
  }

  const changes = (proposal.changes ?? []) as ScheduleChange[];
  const approvedSet = new Set(approvedIndexes);

  const { startIso, endIso } = {
    startIso: jstDateTimeToUtc(
      addDaysToDateString(todayJst(), -8),
      "00:00",
    ).toISOString(),
    endIso: jstDateTimeToUtc(addDaysToDateString(todayJst(), 16), "00:00").toISOString(),
  };
  const tasks = await fetchTasksBetween(supabase, userId, startIso, endIso);
  const taskMap = new Map(tasks.map((task) => [task.id, task]));
  const intervals: Interval[] = tasks
    .filter((task) => task.has_start_time !== false)
    .map((task) => ({
      id: task.id,
      start: new Date(task.start_at).getTime(),
      end: new Date(task.end_at).getTime(),
      label: task.title,
    }));

  let applied = 0;
  let failed = 0;

  for (const change of changes) {
    if (!approvedSet.has(change.index) || change.warning) continue;

    if (change.action === "delete" || change.action === "complete") {
      const task = change.taskId ? taskMap.get(change.taskId) : undefined;
      if (!task || (change.action === "delete" && task.task_type !== "通常課題")) {
        failed += 1;
        continue;
      }
      if (change.action === "delete") {
        const { error: deleteError } = await supabase
          .from("study_tasks")
          .delete()
          .eq("id", task.id)
          .eq("user_id", userId);
        if (deleteError) {
          failed += 1;
          continue;
        }
        const idx = intervals.findIndex((item) => item.id === task.id);
        if (idx >= 0) intervals.splice(idx, 1);
        applied += 1;
        continue;
      }
      // complete: 計測中なら経過分を実績へ加算してから完了にする
      const inProgressSince = task.in_progress_since as string | null;
      let addedMinutes = 0;
      if (inProgressSince) {
        const elapsedSeconds = Math.max(
          0,
          Math.floor((Date.now() - new Date(inProgressSince).getTime()) / 1000),
        );
        addedMinutes = elapsedSeconds >= 10 ? Math.round(elapsedSeconds / 60) : 0;
      }
      const { error: completeError } = await supabase
        .from("study_tasks")
        .update({
          is_completed: true,
          ...(inProgressSince
            ? {
                actual_minutes: Number(task.actual_minutes ?? 0) + addedMinutes,
                in_progress_since: null,
              }
            : {}),
        })
        .eq("id", task.id)
        .eq("user_id", userId);
      if (completeError) {
        failed += 1;
        continue;
      }
      applied += 1;
      continue;
    }

    const startMs = new Date(change.newStart).getTime();
    const endMs = new Date(change.newEnd).getTime();
    const duration = Math.round((endMs - startMs) / 60_000);

    if (
      Number.isNaN(startMs) ||
      Number.isNaN(endMs) ||
      duration < MIN_DURATION ||
      duration > MAX_DURATION
    ) {
      failed += 1;
      continue;
    }

    const applyStartDate = jstDateOf(new Date(startMs).toISOString());
    const applyEndDate = jstDateOf(new Date(endMs).toISOString());
    const applyLatest = addDaysToDateString(todayJst(), MAX_DAYS_AHEAD);
    const applyStartMinutes =
      Number(jstTimeOf(new Date(startMs).toISOString()).slice(0, 2)) * 60 +
      Number(jstTimeOf(new Date(startMs).toISOString()).slice(3, 5));
    if (
      applyStartDate < todayJst() ||
      applyStartDate > applyLatest ||
      applyEndDate !== applyStartDate ||
      applyStartMinutes < 5 * 60
    ) {
      failed += 1;
      continue;
    }

    if (change.action === "reschedule" && change.taskId) {
      const task = taskMap.get(change.taskId);
      if (!task || task.is_completed || task.task_type !== "通常課題") {
        failed += 1;
        continue;
      }
      const conflict = intervals.find(
        (item) =>
          item.id !== change.taskId &&
          overlaps({ start: startMs, end: endMs }, item),
      );
      if (conflict) {
        failed += 1;
        continue;
      }

      const { error: updateError } = await supabase
        .from("study_tasks")
        .update({
          start_at: new Date(startMs).toISOString(),
          end_at: new Date(endMs).toISOString(),
          planned_minutes: duration,
          has_start_time: true,
        })
        .eq("id", task.id)
        .eq("user_id", userId);

      if (updateError) {
        failed += 1;
        continue;
      }

      const interval = intervals.find((item) => item.id === task.id);
      if (interval) {
        interval.start = startMs;
        interval.end = endMs;
      }
      applied += 1;
      continue;
    }

    if (change.action === "create") {
      const conflict = intervals.find((item) =>
        overlaps({ start: startMs, end: endMs }, item),
      );
      if (conflict) {
        failed += 1;
        continue;
      }

      const { data: inserted, error: insertError } = await supabase
        .from("study_tasks")
        .insert({
          user_id: userId,
          title: change.title.slice(0, 100),
          subject: change.subject,
          start_at: new Date(startMs).toISOString(),
          end_at: new Date(endMs).toISOString(),
          planned_minutes: duration,
          has_start_time: true,
          priority: change.priority,
          task_type: "通常課題",
          memo: "AIスケジュール調整で追加",
        })
        .select("id")
        .single();

      if (insertError || !inserted) {
        failed += 1;
        continue;
      }

      intervals.push({
        id: inserted.id as string,
        start: startMs,
        end: endMs,
        label: change.title,
      });
      applied += 1;
    }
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
    .from("ai_schedule_proposals")
    .update({ status, decided_at: new Date().toISOString() })
    .eq("id", proposalId)
    .eq("user_id", userId);

  return {
    ok: applied > 0,
    applied,
    failed,
    message:
      applied > 0
        ? `${applied}件の変更を反映しました${failed > 0 ? `（${failed}件は適用できませんでした）` : ""}。`
        : approvedSet.size === 0
          ? "調整案を却下しました。"
          : "変更を適用できませんでした。予定の重複を確認してください。",
  };
}
