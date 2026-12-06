import "server-only";

import { createServerSupabaseClient } from "@/lib/supabase/server";
import type {
  DailyReview,
  ReviewWithDetails,
  TaskReviewDetail,
} from "@/lib/types";

export async function getReviewByDate(
  userId: string,
  date: string,
): Promise<ReviewWithDetails | null> {
  const supabase = await createServerSupabaseClient();
  const { data: review, error } = await supabase
    .from("daily_reviews")
    .select("*")
    .eq("user_id", userId)
    .eq("review_date", date)
    .maybeSingle();

  if (error) {
    console.error("[getReviewByDate]", error);
    throw new Error("日次振り返りの取得に失敗しました。");
  }
  if (!review) return null;

  const { data: details, error: detailsError } = await supabase
    .from("task_review_details")
    .select("*")
    .eq("user_id", userId)
    .eq("review_id", review.id)
    .order("created_at", { ascending: true });

  if (detailsError) {
    console.error("[getReviewByDate:details]", detailsError);
  }

  return {
    ...(review as DailyReview),
    details: (details ?? []) as TaskReviewDetail[],
  };
}

export async function listRecentReviews(
  userId: string,
  limit = 5,
): Promise<DailyReview[]> {
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("daily_reviews")
    .select("*")
    .eq("user_id", userId)
    .order("review_date", { ascending: false })
    .limit(limit);

  if (error) {
    console.error("[listRecentReviews]", error);
    throw new Error("振り返り履歴の取得に失敗しました。");
  }

  return (data ?? []) as DailyReview[];
}

export async function listReviewsBetween(
  userId: string,
  startDate: string,
  endDate: string,
  limit = 60,
): Promise<ReviewWithDetails[]> {
  const supabase = await createServerSupabaseClient();
  const { data: reviews, error } = await supabase
    .from("daily_reviews")
    .select("*")
    .eq("user_id", userId)
    .gte("review_date", startDate)
    .lte("review_date", endDate)
    .order("review_date", { ascending: false })
    .limit(limit);

  if (error) {
    console.error("[listReviewsBetween]", error);
    throw new Error("振り返り履歴の取得に失敗しました。");
  }

  const rows = (reviews ?? []) as DailyReview[];
  if (rows.length === 0) return [];

  const { data: details, error: detailsError } = await supabase
    .from("task_review_details")
    .select("*")
    .eq("user_id", userId)
    .in(
      "review_id",
      rows.map((review) => review.id),
    );

  if (detailsError) {
    console.error("[listReviewsBetween:details]", detailsError);
  }

  const grouped = new Map<string, TaskReviewDetail[]>();
  for (const detail of (details ?? []) as TaskReviewDetail[]) {
    const list = grouped.get(detail.review_id) ?? [];
    list.push(detail);
    grouped.set(detail.review_id, list);
  }

  return rows.map((review) => ({
    ...review,
    details: grouped.get(review.id) ?? [],
  }));
}

export async function countReviews(userId: string): Promise<number> {
  const supabase = await createServerSupabaseClient();
  const { count, error } = await supabase
    .from("daily_reviews")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId);

  if (error) {
    console.error("[countReviews]", error);
    return 0;
  }
  return count ?? 0;
}
