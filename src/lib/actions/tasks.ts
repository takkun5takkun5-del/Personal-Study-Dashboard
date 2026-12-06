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
  const start = jstDateTimeToUtc(input.date, input.startTime);
  const end = jstDateTimeToUtc(input.date, input.endTime);
  return {
    user_id: userId,
    title: input.title.trim(),
    subject: input.subject,
    start_at: start.toISOString(),
    end_at: end.toISOString(),
    planned_minutes: minutesBetween(start.toISOString(), end.toISOString()),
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

  const { data, error } = await supabase
    .from("study_tasks")
    .update({
      title: row.title,
      subject: row.subject,
      start_at: row.start_at,
      end_at: row.end_at,
      planned_minutes: row.planned_minutes,
      memo: row.memo,
      priority: row.priority,
      task_type: row.task_type,
      target_pages: row.target_pages,
      target_questions: row.target_questions,
      ...(typeof isCompleted === "boolean"
        ? { is_completed: isCompleted }
        : {}),
      ...(typeof actualMinutes === "number"
        ? { actual_minutes: actualMinutes }
        : {}),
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
  const { data, error } = await supabase
    .from("study_tasks")
    .update({ is_completed: isCompleted })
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
  const duration =
    typedTask.planned_minutes > 0
      ? typedTask.planned_minutes
      : minutesBetween(typedTask.start_at, typedTask.end_at);
  const time = parsed.data.startTime ?? jstTimeOf(typedTask.start_at);
  const start = jstDateTimeToUtc(parsed.data.date, time);
  const end = new Date(start.getTime() + duration * 60_000);

  if (jstDateOf(start.toISOString()) !== parsed.data.date) {
    return { ok: false, error: "日時の計算に失敗しました。" };
  }

  const { data, error } = await supabase
    .from("study_tasks")
    .update({
      start_at: start.toISOString(),
      end_at: end.toISOString(),
      planned_minutes: duration,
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
