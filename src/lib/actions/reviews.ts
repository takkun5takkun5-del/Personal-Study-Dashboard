"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { listTasksForDate } from "@/lib/data/tasks";
import {
  carryOverSchema,
  firstZodError,
  reviewInputSchema,
} from "@/lib/validation";
import {
  jstDateOf,
  jstDateTimeToUtc,
  jstTimeOf,
  minutesBetween,
} from "@/lib/date";
import type { ActionResult, ReviewInput, StudyTask } from "@/lib/types";

function revalidateReviewData() {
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

export async function saveReview(input: ReviewInput): Promise<ActionResult> {
  const parsed = reviewInputSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: firstZodError(parsed.error) };
  }

  const user = await requireUser();
  const dayTasks = await listTasksForDate(user.id, parsed.data.reviewDate);
  const taskMap = new Map(dayTasks.map((task) => [task.id, task]));

  const detailRows = parsed.data.details
    .filter((detail) => taskMap.has(detail.taskId))
    .map((detail) => {
      const task = taskMap.get(detail.taskId) as StudyTask;
      const reasons = task.is_completed ? [] : detail.reasons;
      return {
        task_id: task.id,
        is_completed: task.is_completed,
        postponed_reason: reasons,
        postponed_reason_detail:
          !task.is_completed && detail.reasonDetail.trim()
            ? detail.reasonDetail.trim()
            : null,
        planned_minutes: task.planned_minutes,
        actual_minutes: task.actual_minutes,
      };
    });

  const supabase = await createServerSupabaseClient();
  const { data: review, error: reviewError } = await supabase
    .from("daily_reviews")
    .upsert(
      {
        user_id: user.id,
        review_date: parsed.data.reviewDate,
        summary: parsed.data.summary.trim() ? parsed.data.summary.trim() : null,
      },
      { onConflict: "user_id,review_date" },
    )
    .select("id")
    .single();

  if (reviewError || !review) {
    console.error("[saveReview:upsert]", reviewError);
    return { ok: false, error: "振り返りの保存に失敗しました。" };
  }

  const reviewId = review.id as string;

  const { error: deleteError } = await supabase
    .from("task_review_details")
    .delete()
    .eq("review_id", reviewId)
    .eq("user_id", user.id);

  if (deleteError) {
    console.error("[saveReview:deleteDetails]", deleteError);
    return { ok: false, error: "振り返りの更新に失敗しました。" };
  }

  if (detailRows.length > 0) {
    const { error: insertError } = await supabase
      .from("task_review_details")
      .insert(
        detailRows.map((row) => ({
          ...row,
          user_id: user.id,
          review_id: reviewId,
        })),
      );

    if (insertError) {
      console.error("[saveReview:insertDetails]", insertError);
      return {
        ok: false,
        error: "課題ごとの振り返りの保存に失敗しました。",
      };
    }
  }

  revalidateReviewData();
  return { ok: true, message: "振り返りを保存しました" };
}

export async function carryOverTask(input: {
  taskId: string;
  targetDate: string;
  plannedMinutes?: number;
}): Promise<ActionResult> {
  const parsed = carryOverSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: firstZodError(parsed.error) };
  }

  const user = await requireUser();
  const supabase = await createServerSupabaseClient();
  const { data: original, error: fetchError } = await supabase
    .from("study_tasks")
    .select("*")
    .eq("id", parsed.data.taskId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (fetchError || !original) {
    console.error("[carryOverTask:fetch]", fetchError);
    return { ok: false, error: "繰り越す課題が見つかりませんでした。" };
  }

  const task = original as StudyTask;
  if (task.carried_over_to) {
    return {
      ok: false,
      error: "この課題はすでに繰り越し済みです。",
    };
  }
  if (jstDateOf(task.start_at) === parsed.data.targetDate) {
    return { ok: false, error: "元の日付とは別の日付を選択してください。" };
  }

  const plannedMinutes = Math.max(
    0,
    parsed.data.plannedMinutes ?? task.planned_minutes ?? 0,
  );
  const hasStartTime = task.has_start_time !== false;
  const start = jstDateTimeToUtc(
    parsed.data.targetDate,
    hasStartTime ? jstTimeOf(task.start_at) : "00:00",
  );
  const visualMinutes =
    plannedMinutes > 0
      ? plannedMinutes
      : Math.max(60, minutesBetween(task.start_at, task.end_at));
  const end = new Date(start.getTime() + visualMinutes * 60_000);

  const { data: created, error: insertError } = await supabase
    .from("study_tasks")
    .insert({
      user_id: user.id,
      title: task.title,
      subject: task.subject,
      start_at: start.toISOString(),
      end_at: end.toISOString(),
      planned_minutes: plannedMinutes,
      has_start_time: hasStartTime,
      actual_minutes: 0,
      memo: task.memo,
      is_completed: false,
      priority: task.priority,
      task_type: task.task_type,
      target_pages: task.target_pages,
      target_questions: task.target_questions,
      carried_over_from: task.id,
    })
    .select("id")
    .single();

  if (insertError || !created) {
    console.error("[carryOverTask:insert]", insertError);
    return { ok: false, error: "繰り越し先の予定作成に失敗しました。" };
  }

  const { error: updateError } = await supabase
    .from("study_tasks")
    .update({ carried_over_to: created.id })
    .eq("id", task.id)
    .eq("user_id", user.id);

  if (updateError) {
    console.error("[carryOverTask:update]", updateError);
    await supabase
      .from("study_tasks")
      .delete()
      .eq("id", created.id)
      .eq("user_id", user.id);
    return { ok: false, error: "繰り越しの記録に失敗しました。" };
  }

  revalidateReviewData();
  return {
    ok: true,
    taskId: created.id as string,
    message: "翌日以降に繰り越しました",
  };
}
