"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  actualMinutesSchema,
  firstZodError,
  moveTaskSchema,
  taskInputSchema,
  updateTaskSchema,
} from "@/lib/validation";
import {
  jstDateTimeToUtc,
  jstDateOf,
  jstTimeOf,
  minutesBetween,
} from "@/lib/date";
import type { ActionResult, StudyTask, TaskInput } from "@/lib/types";

function elapsedFocusMinutes(inProgressSince: string): number {
  const started = new Date(inProgressSince).getTime();
  if (Number.isNaN(started)) return 0;
  const seconds = Math.max(0, Math.floor((Date.now() - started) / 1000));
  return seconds >= 10 ? Math.max(1, Math.round(seconds / 60)) : 0;
}

function revalidateStudyData() {
  for (const path of [
    "/dashboard",
    "/calendar",
    "/tasks",
    "/analytics",
    "/review",
    "/settings",
  ]) {
    revalidatePath(path);
  }
}

function toTaskRow(input: TaskInput, userId: string) {
  // 開始時刻が未設定でも日付単位で一覧・集計できるよう、その日の 00:00 を
  // アンカーにする。表示側は has_start_time を見て「時間未設定」を出す。
  const hasStartTime = Boolean(input.startTime);
  const start = jstDateTimeToUtc(input.date, input.startTime ?? "00:00");
  const targetMinutes = input.targetMinutes ?? 0;
  const visualMinutes = targetMinutes > 0 ? targetMinutes : 60;
  const dayEnd = jstDateTimeToUtc(input.date, "23:59");
  const proposedEnd = new Date(start.getTime() + visualMinutes * 60_000);
  const clampedEnd = proposedEnd > dayEnd ? dayEnd : proposedEnd;
  const end =
    clampedEnd > start ? clampedEnd : new Date(start.getTime() + 60_000);

  return {
    user_id: userId,
    title: input.title.trim(),
    subject: input.subject,
    start_at: start.toISOString(),
    end_at: end.toISOString(),
    planned_minutes: targetMinutes,
    has_start_time: hasStartTime,
    memo: input.memo.trim() ? input.memo.trim() : null,
    priority: input.priority,
    task_type: input.taskType,
    target_pages: input.targetPages,
    target_questions: input.targetQuestions,
  };
}

export async function createTask(input: TaskInput): Promise<ActionResult> {
  const parsed = taskInputSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: firstZodError(parsed.error) };
  }

  const user = await requireUser();
  const supabase = await createServerSupabaseClient();
  const row = toTaskRow(parsed.data, user.id);

  const { data, error } = await supabase
    .from("study_tasks")
    .insert(row)
    .select("id")
    .single();

  if (error || !data) {
    console.error("[createTask]", error);
    return {
      ok: false,
      error: "予定の作成に失敗しました。時間をおいて再度お試しください。",
    };
  }

  revalidateStudyData();
  return {
    ok: true,
    taskId: data.id as string,
    message: "学習予定を作成しました",
  };
}

export async function updateTask(
  input: TaskInput & {
    id: string;
    isCompleted?: boolean;
    actualMinutes?: number;
  },
): Promise<ActionResult> {
  const parsed = updateTaskSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: firstZodError(parsed.error) };
  }

  const user = await requireUser();
  const supabase = await createServerSupabaseClient();
  const { id, isCompleted, actualMinutes, ...taskInput } = parsed.data;
  const row = toTaskRow(taskInput, user.id);

  // 完了にするときにストップウォッチが動いていたら、経過時間を実績へ
  // 加算して計測を止める（フォーム保存による完了でも取りこぼさない）。
  let finalActualMinutes = actualMinutes;
  let clearFocus = false;
  if (isCompleted) {
    const { data: focusState } = await supabase
      .from("study_tasks")
      .select("actual_minutes, in_progress_since")
      .eq("id", id)
      .eq("user_id", user.id)
      .maybeSingle();

    if (focusState?.in_progress_since) {
      const base =
        typeof actualMinutes === "number"
          ? actualMinutes
          : Number(focusState.actual_minutes ?? 0);
      finalActualMinutes =
        base + elapsedFocusMinutes(focusState.in_progress_since as string);
      clearFocus = true;
    }
  }

  const { data, error } = await supabase
    .from("study_tasks")
    .update({
      title: row.title,
      subject: row.subject,
      start_at: row.start_at,
      end_at: row.end_at,
      planned_minutes: row.planned_minutes,
      has_start_time: row.has_start_time,
      memo: row.memo,
      priority: row.priority,
      task_type: row.task_type,
      target_pages: row.target_pages,
      target_questions: row.target_questions,
      ...(typeof isCompleted === "boolean"
        ? { is_completed: isCompleted }
        : {}),
      ...(typeof finalActualMinutes === "number"
        ? { actual_minutes: finalActualMinutes }
        : {}),
      ...(clearFocus ? { in_progress_since: null } : {}),
    })
    .eq("id", id)
    .eq("user_id", user.id)
    .select("id")
    .maybeSingle();

  if (error || !data) {
    console.error("[updateTask]", error);
    return {
      ok: false,
      error: "予定の更新に失敗しました。対象の予定が存在するか確認してください。",
    };
  }

  revalidateStudyData();
  return { ok: true, message: "予定を更新しました" };
}

export async function deleteTask(id: string): Promise<ActionResult> {
  if (!id) return { ok: false, error: "予定が指定されていません。" };

  const user = await requireUser();
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("study_tasks")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id)
    .select("id")
    .maybeSingle();

  if (error || !data) {
    console.error("[deleteTask]", error);
    return { ok: false, error: "予定の削除に失敗しました。" };
  }

  revalidateStudyData();
  return { ok: true, message: "予定を削除しました" };
}

export async function setTaskCompletion(
  id: string,
  isCompleted: boolean,
): Promise<ActionResult> {
  if (!id) return { ok: false, error: "予定が指定されていません。" };

  const user = await requireUser();
  const supabase = await createServerSupabaseClient();

  // 完了にするときは計測中なら実績へ加算してストップウォッチも止める。
  const { data: task, error: fetchError } = await supabase
    .from("study_tasks")
    .select("id, actual_minutes, in_progress_since")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (fetchError || !task) {
    console.error("[setTaskCompletion:fetch]", fetchError);
    return { ok: false, error: "対象の予定が見つかりませんでした。" };
  }

  const inProgressSince = task.in_progress_since as string | null;
  const addedMinutes =
    isCompleted && inProgressSince ? elapsedFocusMinutes(inProgressSince) : 0;
  const actualMinutes = Number(task.actual_minutes ?? 0) + addedMinutes;

  const { data, error } = await supabase
    .from("study_tasks")
    .update({
      is_completed: isCompleted,
      ...(isCompleted && inProgressSince
        ? {
            actual_minutes: actualMinutes,
            in_progress_since: null,
          }
        : {}),
    })
    .eq("id", id)
    .eq("user_id", user.id)
    .select("id")
    .maybeSingle();

  if (error || !data) {
    console.error("[setTaskCompletion]", error);
    return { ok: false, error: "完了状態の更新に失敗しました。" };
  }

  revalidateStudyData();
  return {
    ok: true,
    actualMinutes,
    inProgressSince: isCompleted ? null : inProgressSince,
    message: isCompleted ? "完了にしました" : "未完了に戻しました",
  };
}

export async function setTaskActualMinutes(
  id: string,
  actualMinutes: number,
): Promise<ActionResult> {
  const parsed = actualMinutesSchema.safeParse({ id, actualMinutes });
  if (!parsed.success) {
    return { ok: false, error: firstZodError(parsed.error) };
  }

  const user = await requireUser();
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("study_tasks")
    .update({ actual_minutes: parsed.data.actualMinutes })
    .eq("id", parsed.data.id)
    .eq("user_id", user.id)
    .select("id")
    .maybeSingle();

  if (error || !data) {
    console.error("[setTaskActualMinutes]", error);
    return { ok: false, error: "実績時間の保存に失敗しました。" };
  }

  revalidateStudyData();
  return { ok: true, message: "実績時間を保存しました" };
}

export async function startTaskFocus(id: string): Promise<ActionResult> {
  if (!id) return { ok: false, error: "予定が指定されていません。" };

  const user = await requireUser();
  const supabase = await createServerSupabaseClient();
  const { data: task, error: fetchError } = await supabase
    .from("study_tasks")
    .select("id, is_completed, in_progress_since")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (fetchError || !task) {
    console.error("[startTaskFocus:fetch]", fetchError);
    return { ok: false, error: "対象の予定が見つかりませんでした。" };
  }
  if (task.is_completed) {
    return { ok: false, error: "完了済みの予定は開始できません。" };
  }

  const existing = task.in_progress_since as string | null;
  if (existing) {
    return {
      ok: true,
      inProgressSince: existing,
      message: "すでに取り掛かり中です",
    };
  }

  const startedAt = new Date().toISOString();
  const { data, error } = await supabase
    .from("study_tasks")
    .update({ in_progress_since: startedAt })
    .eq("id", id)
    .eq("user_id", user.id)
    .select("id")
    .maybeSingle();

  if (error || !data) {
    console.error("[startTaskFocus:update]", error);
    return { ok: false, error: "取り掛かりの開始に失敗しました。" };
  }

  revalidateStudyData();
  return {
    ok: true,
    inProgressSince: startedAt,
    message: "取り掛かりを開始しました",
  };
}

export async function stopTaskFocus(id: string): Promise<ActionResult> {
  if (!id) return { ok: false, error: "予定が指定されていません。" };

  const user = await requireUser();
  const supabase = await createServerSupabaseClient();
  const { data: task, error: fetchError } = await supabase
    .from("study_tasks")
    .select("id, actual_minutes, in_progress_since")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (fetchError || !task) {
    console.error("[stopTaskFocus:fetch]", fetchError);
    return { ok: false, error: "対象の予定が見つかりませんでした。" };
  }

  const inProgressSince = task.in_progress_since as string | null;
  const currentActual = Number(task.actual_minutes ?? 0);
  if (!inProgressSince) {
    return {
      ok: true,
      actualMinutes: currentActual,
      message: "取り掛かり中ではありません",
    };
  }

  const addedMinutes = elapsedFocusMinutes(inProgressSince);
  const actualMinutes = currentActual + addedMinutes;
  const { data, error } = await supabase
    .from("study_tasks")
    .update({
      actual_minutes: actualMinutes,
      in_progress_since: null,
    })
    .eq("id", id)
    .eq("user_id", user.id)
    .eq("in_progress_since", inProgressSince)
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("[stopTaskFocus:update]", error);
    return { ok: false, error: "計測の終了に失敗しました。" };
  }
  if (!data) {
    // 別の画面ですでに停止した場合は、現在の実績を返して穏当に終了する。
    return {
      ok: true,
      actualMinutes: currentActual,
      message: "計測はすでに終了しています",
    };
  }

  revalidateStudyData();
  return {
    ok: true,
    actualMinutes,
    message:
      addedMinutes > 0
        ? `${addedMinutes}分を実績に追加しました`
        : "計測を終了しました（10秒未満のため加算なし）",
  };
}

export async function moveTask(
  id: string,
  date: string,
  startTime?: string,
): Promise<ActionResult> {
  const parsed = moveTaskSchema.safeParse({ id, date, startTime });
  if (!parsed.success) {
    return { ok: false, error: firstZodError(parsed.error) };
  }

  const user = await requireUser();
  const supabase = await createServerSupabaseClient();
  const { data: task, error: fetchError } = await supabase
    .from("study_tasks")
    .select("*")
    .eq("id", parsed.data.id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (fetchError || !task) {
    console.error("[moveTask:fetch]", fetchError);
    return { ok: false, error: "移動する予定が見つかりませんでした。" };
  }

  const typedTask = task as StudyTask;
  const hasStartTime =
    Boolean(parsed.data.startTime) || typedTask.has_start_time !== false;
  const time = hasStartTime
    ? (parsed.data.startTime ?? jstTimeOf(typedTask.start_at))
    : "00:00";
  const start = jstDateTimeToUtc(parsed.data.date, time);

  // 目標時間が未設定なら、表示用に元の所要時間（最低60分）を維持する。
  const fallbackDuration = Math.max(
    60,
    minutesBetween(typedTask.start_at, typedTask.end_at),
  );
  const duration =
    typedTask.planned_minutes > 0
      ? typedTask.planned_minutes
      : fallbackDuration;
  const end = new Date(start.getTime() + duration * 60_000);

  if (jstDateOf(start.toISOString()) !== parsed.data.date) {
    return { ok: false, error: "日時の計算に失敗しました。" };
  }

  const { data, error } = await supabase
    .from("study_tasks")
    .update({
      start_at: start.toISOString(),
      end_at: end.toISOString(),
      has_start_time: hasStartTime,
    })
    .eq("id", typedTask.id)
    .eq("user_id", user.id)
    .select("id")
    .maybeSingle();

  if (error || !data) {
    console.error("[moveTask:update]", error);
    return { ok: false, error: "予定の移動に失敗しました。" };
  }

  revalidateStudyData();
  return { ok: true, message: "予定を移動しました" };
}
