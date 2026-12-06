import "server-only";

import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { StudyTask } from "@/lib/types";
import { jstDayRange } from "@/lib/date";

export async function listTasksBetween(
  userId: string,
  startIso: string,
  endIso: string,
): Promise<StudyTask[]> {
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("study_tasks")
    .select("*")
    .eq("user_id", userId)
    .gte("start_at", startIso)
    .lt("start_at", endIso)
    .order("start_at", { ascending: true });

  if (error) {
    console.error("[listTasksBetween]", error);
    throw new Error("学習予定の取得に失敗しました。");
  }

  return (data ?? []) as StudyTask[];
}

export async function listTasksForDate(
  userId: string,
  date: string,
): Promise<StudyTask[]> {
  const { startIso, endIso } = jstDayRange(date);
  return listTasksBetween(userId, startIso, endIso);
}

export async function getTaskById(
  userId: string,
  id: string,
): Promise<StudyTask | null> {
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("study_tasks")
    .select("*")
    .eq("user_id", userId)
    .eq("id", id)
    .maybeSingle();

  if (error) {
    console.error("[getTaskById]", error);
    throw new Error("学習予定の取得に失敗しました。");
  }

  return (data as StudyTask | null) ?? null;
}

export async function listUpcomingTasks(
  userId: string,
  fromIso: string,
  limit = 100,
): Promise<StudyTask[]> {
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("study_tasks")
    .select("*")
    .eq("user_id", userId)
    .gte("start_at", fromIso)
    .order("start_at", { ascending: true })
    .limit(limit);

  if (error) {
    console.error("[listUpcomingTasks]", error);
    throw new Error("今後の学習予定の取得に失敗しました。");
  }

  return (data ?? []) as StudyTask[];
}

export async function listRecentTasks(
  userId: string,
  fromIso: string,
  limit = 100,
): Promise<StudyTask[]> {
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("study_tasks")
    .select("*")
    .eq("user_id", userId)
    .gte("start_at", fromIso)
    .order("start_at", { ascending: false })
    .limit(limit);

  if (error) {
    console.error("[listRecentTasks]", error);
    throw new Error("過去の学習実績の取得に失敗しました。");
  }

  return (data ?? []) as StudyTask[];
}

export async function listDeadlines(
  userId: string,
  fromIso: string,
  limit = 5,
): Promise<StudyTask[]> {
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("study_tasks")
    .select("*")
    .eq("user_id", userId)
    .gte("start_at", fromIso)
    .in("task_type", ["テスト", "提出期限"])
    .order("start_at", { ascending: true })
    .limit(limit);

  if (error) {
    console.error("[listDeadlines]", error);
    throw new Error("テスト・提出期限の取得に失敗しました。");
  }

  return (data ?? []) as StudyTask[];
}

export async function countTasks(userId: string): Promise<number> {
  const supabase = await createServerSupabaseClient();
  const { count, error } = await supabase
    .from("study_tasks")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId);

  if (error) {
    console.error("[countTasks]", error);
    return 0;
  }
  return count ?? 0;
}
