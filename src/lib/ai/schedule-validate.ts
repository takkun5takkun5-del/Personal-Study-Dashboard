import {
  addDaysToDateString,
  jstDateOf,
  jstTimeOf,
  todayJst,
} from "../date.ts";
import type { ContextTask, StudyContext } from "./context.ts";
import type { AiScheduleResponse, ScheduleChange } from "./shared.ts";

export const MAX_CHANGES = 20;
export const MIN_DURATION = 10;
export const MAX_DURATION = 240;
const MAX_DAILY_MINUTES = 360;
export const MAX_DAYS_AHEAD = 60;

export type Interval = { id: string; start: number; end: number; label: string };

export function overlaps(a: { start: number; end: number }, b: { start: number; end: number }) {
  return a.start < b.end && a.end > b.start;
}

function contextTaskToInterval(task: ContextTask): Interval {
  return {
    id: task.id,
    start: new Date(task.start).getTime(),
    end: new Date(task.end).getTime(),
    label: task.title,
  };
}

function validateOne(
  raw: AiScheduleResponse["changes"][number],
  index: number,
  taskMap: Map<string, ContextTask>,
  intervals: Interval[],
  movedIds: Set<string>,
): ScheduleChange {
  if (raw.action === "delete" || raw.action === "complete") {
    const task = taskMap.get(raw.taskId);
    const base: ScheduleChange = {
      index,
      action: raw.action,
      taskId: raw.taskId,
      title: task?.title ?? "",
      subject: (task?.subject as ScheduleChange["subject"]) ?? "その他",
      priority: (task?.priority as ScheduleChange["priority"]) ?? "中",
      beforeStart: task?.start ?? null,
      beforeEnd: task?.end ?? null,
      newStart: task?.start ?? "",
      newEnd: task?.end ?? "",
      reason: raw.reason,
      warning: null,
    };
    if (!task) {
      return { ...base, warning: "対象のタスクが見つかりません。" };
    }
    if (movedIds.has(task.id)) {
      return { ...base, warning: "同じタスクが複数回変更されています。" };
    }
    if (raw.action === "complete" && task.completed) {
      return { ...base, warning: "すでに完了済みのタスクです。" };
    }
    if (raw.action === "delete" && task.taskType !== "通常課題") {
      return { ...base, warning: "テスト・提出期限は削除できません。" };
    }
    movedIds.add(task.id);
    if (raw.action === "delete") {
      const idx = intervals.findIndex((item) => item.id === task.id);
      if (idx >= 0) intervals.splice(idx, 1);
    }
    return base;
  }

  const base: ScheduleChange = {
    index,
    action: raw.action,
    taskId: raw.action === "reschedule" ? raw.taskId : null,
    title: "",
    subject: "その他",
    priority: "中",
    beforeStart: null,
    beforeEnd: null,
    newStart: raw.newStart,
    newEnd: raw.newEnd,
    reason: raw.reason,
    warning: null,
  };

  const start = new Date(raw.newStart);
  const end = new Date(raw.newEnd);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return { ...base, warning: "日時の形式が正しくありません。" };
  }

  const startMs = start.getTime();
  const endMs = end.getTime();
  const duration = Math.round((endMs - startMs) / 60_000);
  const today = todayJst();
  const latest = addDaysToDateString(today, MAX_DAYS_AHEAD);
  const date = jstDateOf(start.toISOString());

  if (duration < MIN_DURATION || duration > MAX_DURATION) {
    return {
      ...base,
      warning: `学習時間は${MIN_DURATION}〜${MAX_DURATION}分にしてください（${duration}分）。`,
    };
  }
  if (date < today || date > latest) {
    return { ...base, warning: `日付が調整可能な範囲（今日から${MAX_DAYS_AHEAD}日以内）外です。` };
  }
  if (jstDateOf(end.toISOString()) !== date) {
    return { ...base, warning: "開始と終了は同じ日にしてください。" };
  }
  const startMinutes = Number(jstTimeOf(start.toISOString()).slice(0, 2)) * 60 +
    Number(jstTimeOf(start.toISOString()).slice(3, 5));
  if (startMinutes < 5 * 60) {
    return { ...base, warning: "開始時刻は5:00以降にしてください。" };
  }

  if (raw.action === "reschedule") {
    const task = taskMap.get(raw.taskId);
    if (!task) {
      return { ...base, warning: "対象のタスクが見つかりません。" };
    }
    if (movedIds.has(task.id)) {
      return {
        ...base,
        title: task.title,
        subject: task.subject as ScheduleChange["subject"],
        priority: task.priority as ScheduleChange["priority"],
        beforeStart: task.start,
        beforeEnd: task.end,
        warning: "同じタスクが複数回変更されています。",
      };
    }
    if (task.completed) {
      return { ...base, warning: "完了済みのタスクは移動できません。" };
    }
    if (task.taskType !== "通常課題") {
      return { ...base, warning: "テスト・提出期限は移動できません。" };
    }

    const interval = { start: startMs, end: endMs };
    const conflict = intervals.find(
      (item) => item.id !== task.id && overlaps(interval, item),
    );
    if (conflict) {
      return {
        ...base,
        title: task.title,
        subject: task.subject as ScheduleChange["subject"],
        priority: task.priority as ScheduleChange["priority"],
        beforeStart: task.start,
        beforeEnd: task.end,
        warning: `「${conflict.label}」と時間が重複します。`,
      };
    }

    const existingIndex = intervals.findIndex((item) => item.id === task.id);
    if (existingIndex >= 0) intervals.splice(existingIndex, 1);
    movedIds.add(task.id);
    intervals.push({ ...interval, id: task.id, label: task.title });
    return {
      ...base,
      title: task.title,
      subject: task.subject as ScheduleChange["subject"],
      priority: task.priority as ScheduleChange["priority"],
      beforeStart: task.start,
      beforeEnd: task.end,
    };
  }

  const interval = { start: startMs, end: endMs };
  const conflict = intervals.find((item) => overlaps(interval, item));
  if (conflict) {
    return {
      ...base,
      title: raw.title,
      subject: raw.subject,
      priority: raw.priority,
      warning: `「${conflict.label}」と時間が重複します。`,
    };
  }

  intervals.push({ ...interval, id: `new:${index}`, label: raw.title });

  return {
    ...base,
    title: raw.title,
    subject: raw.subject,
    priority: raw.priority,
  };
}

export function validateScheduleChanges(
  rawChanges: AiScheduleResponse["changes"],
  context: StudyContext,
): ScheduleChange[] {
  const allTasks = [
    ...context.todayTasks,
    ...context.upcomingTasks,
    ...context.incompletePastTasks,
  ];
  const taskMap = new Map(allTasks.map((task) => [task.id, task]));
  const intervals = allTasks
    .filter(
      (task) =>
        task.hasStartTime &&
        new Date(task.end).getTime() > Date.now() - 24 * 3600_000,
    )
    .map(contextTaskToInterval);
  const movedIds = new Set<string>();

  const changes = rawChanges.slice(0, MAX_CHANGES).map((raw, index) =>
    validateOne(raw, index, taskMap, intervals, movedIds),
  );

  // Warn when a day's total planned study time becomes excessive.
  const minutesByDate = new Map<string, number>();
  for (const task of allTasks) {
    if (movedIds.has(task.id)) continue;
    const date = jstDateOf(task.start);
    minutesByDate.set(date, (minutesByDate.get(date) ?? 0) + task.plannedMinutes);
  }
  for (const change of changes) {
    if (change.warning) continue;
    if (change.action === "delete" || change.action === "complete") continue;
    const date = jstDateOf(change.newStart);
    const minutes = Math.round(
      (new Date(change.newEnd).getTime() - new Date(change.newStart).getTime()) /
        60_000,
    );
    minutesByDate.set(date, (minutesByDate.get(date) ?? 0) + minutes);
  }

  return changes.map((change) => {
    if (change.warning) return change;
    if (change.action === "delete" || change.action === "complete") return change;
    const date = jstDateOf(change.newStart);
    const total = minutesByDate.get(date) ?? 0;
    if (total > MAX_DAILY_MINUTES) {
      return {
        ...change,
        warning: `この日の学習予定が${Math.round(total / 60)}時間を超えます。`,
      };
    }
    return change;
  });
}

