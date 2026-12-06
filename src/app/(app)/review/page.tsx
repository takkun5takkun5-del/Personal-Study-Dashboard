import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { listTasksForDate } from "@/lib/data/tasks";
import { getReviewByDate } from "@/lib/data/reviews";
import { ReviewClient } from "@/components/review/review-client";
import { normalizeDateParam } from "@/lib/date";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "日次振り返り",
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function ReviewPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const date = normalizeDateParam(params.date);

  const [tasks, review] = await Promise.all([
    listTasksForDate(user.id, date),
    getReviewByDate(user.id, date),
  ]);

  return <ReviewClient key={date} date={date} tasks={tasks} review={review} />;
}
