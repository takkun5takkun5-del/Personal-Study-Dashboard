import { jstTimeOf } from "@/lib/date";
import type { StudyTask } from "@/lib/types";
import { formatMinutes } from "@/lib/utils";

/** 既存データ（has_start_time が無い時代の行）は開始時刻ありとして扱う。 */
export function taskHasStartTime(
  task: Pick<StudyTask, "has_start_time">,
): boolean {
  return task.has_start_time !== false;
}

export function taskStartTimeLabel(
  task: Pick<StudyTask, "has_start_time" | "start_at">,
): string {
  return taskHasStartTime(task) ? jstTimeOf(task.start_at) : "時間未設定";
}

export function taskTimeRangeLabel(
  task: Pick<
    StudyTask,
    "has_start_time" | "start_at" | "end_at" | "planned_minutes"
  >,
): string {
  if (!taskHasStartTime(task)) return "時間未設定";
  if (task.planned_minutes <= 0) return `${jstTimeOf(task.start_at)} 開始`;
  return `${jstTimeOf(task.start_at)} – ${jstTimeOf(task.end_at)}`;
}

export function taskTargetLabel(minutes: number | null | undefined): string {
  return minutes && minutes > 0 ? formatMinutes(minutes) : "未設定";
}

/** 目標時間に対する進度（0〜100）。目標未設定なら完了で100、それ以外は0。 */
export function taskProgressPercent(
  task: Pick<StudyTask, "planned_minutes" | "actual_minutes" | "is_completed">,
): number {
  if (task.planned_minutes > 0) {
    return Math.min(
      100,
      Math.round((task.actual_minutes / task.planned_minutes) * 100),
    );
  }
  return task.is_completed ? 100 : 0;
}

export type TaskProgressSummary = {
  completed: number;
  total: number;
  /** 完了件数の割合（0〜100） */
  percent: number;
  actualMinutes: number;
  targetMinutes: number;
  /** 目標時間に対する実績の割合（0〜100、目標合計が0なら完了割合） */
  minutesPercent: number;
};

/** タスク群の進度サマリー（一覧の見出しや集中タブのヘッダー用）。 */
export function summarizeTaskProgress(
  tasks: Pick<StudyTask, "planned_minutes" | "actual_minutes" | "is_completed">[],
): TaskProgressSummary {
  const completed = tasks.filter((task) => task.is_completed).length;
  const actualMinutes = tasks.reduce(
    (sum, task) => sum + task.actual_minutes,
    0,
  );
  const targetMinutes = tasks.reduce(
    (sum, task) => sum + Math.max(0, task.planned_minutes),
    0,
  );
  const percent =
    tasks.length > 0 ? Math.round((completed / tasks.length) * 100) : 0;
  return {
    completed,
    total: tasks.length,
    percent,
    actualMinutes,
    targetMinutes,
    minutesPercent:
      targetMinutes > 0
        ? Math.min(100, Math.round((actualMinutes / targetMinutes) * 100))
        : percent,
  };
}

/** 00:00:00 / 1:02:03 形式のストップウォッチ表示。 */
export function formatStopwatch(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = seconds % 60;
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
  }
  return `${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
}
