import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  addDaysToDateString,
  dateRangeIso,
  formatJst,
  jstDateOf,
  jstTimeOf,
  nowMinutesJst,
  todayJst,
} from "@/lib/date";
import { fetchTasksBetween } from "@/lib/ai/context";
import { getAiSettingsWith } from "@/lib/data/ai";
import { notifyUser } from "./notify";

/**
 * Creates due in-app notifications for one user. Safe to call repeatedly:
 * every notification has a stable dedupe key.
 */
export async function syncNotificationsForUser(
  supabase: SupabaseClient,
  userId: string,
): Promise<void> {
  const settings = await getAiSettingsWith(supabase, userId);
  if (!settings.notify_enabled) return;

  const today = todayJst();
  const now = Date.now();
  const { startIso, endIso } = dateRangeIso(
    today,
    addDaysToDateString(today, 8),
  );
  const tasks = await fetchTasksBetween(supabase, userId, startIso, endIso);

  const taskLeadMs = settings.notify_task_lead_minutes * 60_000;
  const deadlineLeadMs = settings.notify_deadline_lead_hours * 3_600_000;

  for (const task of tasks) {
    if (task.is_completed) continue;
    // 開始時刻が未設定のタスクは時刻ベースの通知を出さない。
    if (task.has_start_time === false) continue;
    const start = new Date(task.start_at).getTime();
    if (Number.isNaN(start)) continue;

    if (start >= now && start - now <= taskLeadMs) {
      await notifyUser(supabase, {
        userId,
        kind: "task_start",
        title: `${jstTimeOf(task.start_at)} から「${task.title}」`,
        body: `${task.subject}${task.planned_minutes > 0 ? `・目標 ${task.planned_minutes}分` : ""}。そろそろ学習を始めましょう。`,
        href: "/dashboard",
        dedupeKey: `task-start:${task.id}`,
      });
    }

    if (
      task.task_type !== "通常課題" &&
      start >= now &&
      start - now <= deadlineLeadMs
    ) {
      const label = task.task_type === "テスト" ? "テスト" : "提出期限";
      await notifyUser(supabase, {
        userId,
        kind: "deadline",
        title: `${label}: ${task.title}`,
        body: `${formatJst(task.start_at, "M月d日（E） HH:mm")} です。準備状況を確認しましょう。`,
        href: "/tasks",
        dedupeKey: `deadline:${task.id}`,
      });
    }
  }

  // Evening reminder for unfinished tasks.
  if (nowMinutesJst() >= 20 * 60) {
    const unfinished = tasks.filter(
      (task) => jstDateOf(task.start_at) === today && !task.is_completed,
    );
    if (unfinished.length > 0) {
      await notifyUser(supabase, {
        userId,
        kind: "unfinished",
        title: `未完了の学習が${unfinished.length}件あります`,
        body: "今日の振り返りを記録して、明日の予定を調整しましょう。",
        href: "/review",
        dedupeKey: `unfinished:${today}`,
      });
    }
  }

  if (settings.notify_report) {
    const { data: report } = await supabase
      .from("ai_daily_reports")
      .select("report_date, status")
      .eq("user_id", userId)
      .eq("report_date", today)
      .maybeSingle();

    if (report?.status === "ready") {
      await notifyUser(supabase, {
        userId,
        kind: "report",
        title: `${today} のAI学習レポートができました`,
        body: "今日の成果と明日のアドバイスを確認しましょう。",
        href: `/ai-assistant/reports/${today}`,
        dedupeKey: `report:${today}`,
      });
    }
  }

  if (settings.notify_schedule) {
    const { data: proposal } = await supabase
      .from("ai_schedule_proposals")
      .select("id, summary")
      .eq("user_id", userId)
      .eq("status", "pending")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (proposal?.id) {
      await notifyUser(supabase, {
        userId,
        kind: "schedule",
        title: "AIがスケジュール調整案を作成しました",
        body: (proposal.summary as string).slice(0, 200),
        href: "/ai-assistant/schedule",
        dedupeKey: `schedule:${proposal.id}`,
      });
    }
  }
}
