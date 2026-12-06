import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  addDaysToDateString,
  dateRangeIso,
  jstDateOf,
  todayJst,
  TIME_ZONE,
  weekdayLabel,
} from "@/lib/date";
import { summarizeBySubject, summarizeTasks } from "@/lib/analytics";
import type { StudyTask } from "@/lib/types";

export type ContextTask = {
  id: string;
  title: string;
  subject: string;
  date: string;
  start: string;
  end: string;
  hasStartTime: boolean;
  plannedMinutes: number;
  actualMinutes: number;
  completed: boolean;
  priority: string;
  taskType: string;
  targetPages: number | null;
  targetQuestions: number | null;
};

export type StudyContext = {
  today: string;
  weekday: string;
  timezone: string;
  todayTasks: ContextTask[];
  upcomingTasks: ContextTask[];
  incompletePastTasks: ContextTask[];
  deadlines: ContextTask[];
  stats7: ReturnType<typeof summarizeTasks>;
  stats30: ReturnType<typeof summarizeTasks>;
  subjectStats14: ReturnType<typeof summarizeBySubject>;
  recentReviews: { date: string; summary: string }[];
};

export function toContextTask(task: StudyTask): ContextTask {
  return {
    id: task.id,
    title: task.title,
    subject: task.subject,
    date: jstDateOf(task.start_at),
    start: task.start_at,
    end: task.end_at,
    hasStartTime: task.has_start_time !== false,
    plannedMinutes: task.planned_minutes,
    actualMinutes: task.actual_minutes,
    completed: task.is_completed,
    priority: task.priority,
    taskType: task.task_type,
    targetPages: task.target_pages,
    targetQuestions: task.target_questions,
  };
}

export async function fetchTasksBetween(
  supabase: SupabaseClient,
  userId: string,
  startIso: string,
  endIso: string,
): Promise<StudyTask[]> {
  const { data, error } = await supabase
    .from("study_tasks")
    .select("*")
    .eq("user_id", userId)
    .gte("start_at", startIso)
    .lt("start_at", endIso)
    .order("start_at", { ascending: true });

  if (error) {
    console.error("[fetchTasksBetween]", error.code ?? "unknown");
    throw new Error("学習予定の取得に失敗しました。");
  }
  return (data ?? []) as StudyTask[];
}

function dateInRange(date: string, start: string, end: string): boolean {
  return date >= start && date <= end;
}

export async function buildStudyContext(
  supabase: SupabaseClient,
  userId: string,
): Promise<StudyContext> {
  const today = todayJst();
  const rangeStart = addDaysToDateString(today, -30);
  const rangeEnd = addDaysToDateString(today, 15);
  const { startIso, endIso } = dateRangeIso(
    rangeStart,
    addDaysToDateString(rangeEnd, 1),
  );

  const tasks = await fetchTasksBetween(supabase, userId, startIso, endIso);

  const todayTasks = tasks
    .filter((task) => jstDateOf(task.start_at) === today)
    .map(toContextTask);

  const upcomingTasks = tasks
    .filter((task) => {
      const date = jstDateOf(task.start_at);
      return date > today && date <= rangeEnd;
    })
    .map(toContextTask);

  const incompletePastTasks = tasks
    .filter((task) => {
      const date = jstDateOf(task.start_at);
      return (
        date >= addDaysToDateString(today, -7) &&
        date < today &&
        !task.is_completed
      );
    })
    .map(toContextTask);

  const deadlines = tasks
    .filter((task) => {
      const date = jstDateOf(task.start_at);
      return (
        date >= today &&
        date <= rangeEnd &&
        task.task_type !== "通常課題" &&
        !task.is_completed
      );
    })
    .map(toContextTask);

  const last7Start = addDaysToDateString(today, -6);
  const last30Start = addDaysToDateString(today, -29);
  const last14Start = addDaysToDateString(today, -13);

  const stats7 = summarizeTasks(
    tasks.filter((task) => dateInRange(jstDateOf(task.start_at), last7Start, today)),
  );
  const stats30 = summarizeTasks(
    tasks.filter((task) => dateInRange(jstDateOf(task.start_at), last30Start, today)),
  );
  const subjectStats14 = summarizeBySubject(
    tasks.filter((task) => dateInRange(jstDateOf(task.start_at), last14Start, today)),
  );

  const { data: reviews } = await supabase
    .from("daily_reviews")
    .select("review_date, summary")
    .eq("user_id", userId)
    .gte("review_date", addDaysToDateString(today, -7))
    .lte("review_date", today)
    .order("review_date", { ascending: false })
    .limit(7);

  const recentReviews = ((reviews ?? []) as {
    review_date: string;
    summary: string | null;
  }[])
    .filter((review) => Boolean(review.summary?.trim()))
    .map((review) => ({
      date: review.review_date,
      summary: (review.summary ?? "").slice(0, 400),
    }));

  return {
    today,
    weekday: weekdayLabel(today),
    timezone: TIME_ZONE,
    todayTasks,
    upcomingTasks,
    incompletePastTasks,
    deadlines,
    stats7,
    stats30,
    subjectStats14,
    recentReviews,
  };
}
