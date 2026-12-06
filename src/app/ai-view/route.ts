import { createHash, timingSafeEqual } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import {
  addDaysToDateString,
  dateRangeIso,
  formatDateWithYearJa,
  isValidDateString,
  jstDateOf,
  jstTimeOf,
  startOfWeekDate,
  todayJst,
} from "@/lib/date";
import {
  dailyStats,
  summarizeBySubject,
  summarizeTasks,
} from "@/lib/analytics";
import type {
  DailyReview,
  StudyTask,
  Subject,
  TaskReviewDetail,
} from "@/lib/types";
import {
  formatDiff,
  formatMinutes,
  formatPercent,
} from "@/lib/utils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_RANGE_DAYS = 92;
const ALLOWED_SCOPES = [
  "today",
  "week",
  "month",
  "last7",
  "last30",
  "custom",
] as const;
type Scope = (typeof ALLOWED_SCOPES)[number];

const BASE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
  Pragma: "no-cache",
  "X-Robots-Tag": "noindex, nofollow, noarchive, nosnippet, noimageindex",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
} as const;

function textResponse(
  body: string,
  status = 200,
  contentType = "text/plain; charset=utf-8",
): Response {
  return new Response(body, {
    status,
    headers: { ...BASE_HEADERS, "Content-Type": contentType },
  });
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body, null, 2), {
    status,
    headers: {
      ...BASE_HEADERS,
      "Content-Type": "application/json; charset=utf-8",
    },
  });
}

/** Constant-time comparison that does not leak the key length. */
function safeEqual(left: string, right: string): boolean {
  const leftHash = createHash("sha256").update(left, "utf8").digest();
  const rightHash = createHash("sha256").update(right, "utf8").digest();
  return timingSafeEqual(leftHash, rightHash);
}

function resolveRange(
  url: URL,
): { from: string; toExclusive: string; scope: Scope; anchor: string } | {
  error: string;
} {
  const today = todayJst();
  const rawDate = url.searchParams.get("date");
  const anchor = isValidDateString(rawDate) ? rawDate : today;
  const rawScope = (url.searchParams.get("scope") ?? "last7") as Scope;
  const scope = ALLOWED_SCOPES.includes(rawScope) ? rawScope : "last7";

  if (scope === "custom") {
    const from = url.searchParams.get("from") ?? "";
    const to = url.searchParams.get("to") ?? "";
    if (!isValidDateString(from) || !isValidDateString(to)) {
      return {
        error:
          "scope=custom の場合は from と to を yyyy-MM-dd 形式で指定してください。",
      };
    }
    if (from > to) {
      return { error: "from は to 以前の日付を指定してください。" };
    }
    const days =
      Math.round(
        (new Date(`${to}T00:00:00Z`).getTime() -
          new Date(`${from}T00:00:00Z`).getTime()) /
          86_400_000,
      ) + 1;
    if (days > MAX_RANGE_DAYS) {
      return {
        error: `取得期間は最大${MAX_RANGE_DAYS}日までです。`,
      };
    }
    return {
      from,
      toExclusive: addDaysToDateString(to, 1),
      scope,
      anchor,
    };
  }

  const toExclusive = addDaysToDateString(anchor, 1);
  switch (scope) {
    case "today":
      return { from: anchor, toExclusive, scope, anchor };
    case "week":
      return {
        from: startOfWeekDate(anchor),
        toExclusive,
        scope,
        anchor,
      };
    case "month":
      return {
        from: `${anchor.slice(0, 7)}-01`,
        toExclusive,
        scope,
        anchor,
      };
    case "last30":
      return {
        from: addDaysToDateString(anchor, -29),
        toExclusive,
        scope,
        anchor,
      };
    case "last7":
    default:
      return {
        from: addDaysToDateString(anchor, -6),
        toExclusive,
        scope,
        anchor,
      };
  }
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function resolveUserId(
  supabase: SupabaseClient,
): Promise<{ userId: string } | { error: string; status: number }> {
  const configured = process.env.AI_VIEW_USER_ID?.trim();
  if (configured) {
    if (!UUID_PATTERN.test(configured)) {
      return {
        error: "AI_VIEW_USER_ID の形式が正しくありません。",
        status: 500,
      };
    }
    return { userId: configured };
  }

  const { data, error } = await supabase.auth.admin.listUsers({
    page: 1,
    perPage: 2,
  });

  if (error) {
    console.error("[ai-view:listUsers]", error);
    return { error: "ユーザー情報の取得に失敗しました。", status: 500 };
  }

  const users = data?.users ?? [];
  if (users.length === 0) {
    return {
      error:
        "Supabaseにユーザーが存在しません。ログインできるユーザーを作成してください。",
      status: 404,
    };
  }
  if (users.length > 1) {
    return {
      error:
        "複数のユーザーが存在します。AI_VIEW_USER_ID を設定して対象ユーザーを指定してください。",
      status: 409,
    };
  }

  return { userId: users[0].id };
}

type AiTask = {
  date: string;
  start: string;
  end: string;
  title: string;
  subject: Subject;
  type: string;
  priority: string;
  plannedMinutes: number;
  actualMinutes: number;
  diffMinutes: number;
  isCompleted: boolean;
  carriedOver: boolean;
};

type AiReview = {
  date: string;
  summary: string | null;
  incomplete: {
    taskTitle: string;
    subject: string;
    reasons: string[];
    detail: string | null;
  }[];
};

function buildPayload(args: {
  scope: Scope;
  from: string;
  to: string;
  tasks: StudyTask[];
  reviews: DailyReview[];
  details: TaskReviewDetail[];
}) {
  const { scope, from, to, tasks, reviews, details } = args;
  const dates: string[] = [];
  for (let cursor = from; cursor <= to; cursor = addDaysToDateString(cursor, 1)) {
    dates.push(cursor);
  }

  const summary = summarizeTasks(tasks);
  const subjects = summarizeBySubject(tasks).map((stat) => ({
    subject: stat.subject,
    total: stat.total,
    completed: stat.completed,
    plannedMinutes: stat.plannedMinutes,
    actualMinutes: stat.actualMinutes,
    diffMinutes: stat.diffMinutes,
    overtimeMinutes: stat.overtimeMinutes,
    completionRate: stat.completionRate,
  }));
  const days = dailyStats(tasks, dates);

  const aiTasks: AiTask[] = tasks.map((task) => ({
    date: jstDateOf(task.start_at),
    start:
      task.has_start_time === false ? "時間未設定" : jstTimeOf(task.start_at),
    end: task.has_start_time === false ? "" : jstTimeOf(task.end_at),
    title: task.title,
    subject: task.subject,
    type: task.task_type,
    priority: task.priority,
    plannedMinutes: task.planned_minutes,
    actualMinutes: task.actual_minutes,
    diffMinutes: task.actual_minutes - task.planned_minutes,
    isCompleted: task.is_completed,
    carriedOver: Boolean(task.carried_over_from || task.carried_over_to),
  }));

  const taskMap = new Map(tasks.map((task) => [task.id, task]));
  const detailsByReview = new Map<string, TaskReviewDetail[]>();
  for (const detail of details) {
    const list = detailsByReview.get(detail.review_id) ?? [];
    list.push(detail);
    detailsByReview.set(detail.review_id, list);
  }

  const aiReviews: AiReview[] = reviews.map((review) => {
    const reviewDetails = detailsByReview.get(review.id) ?? [];
    const incomplete = reviewDetails
      .filter((detail) => !detail.is_completed)
      .map((detail) => {
        const task = taskMap.get(detail.task_id);
        return {
          taskTitle: task?.title ?? "（削除済みの課題）",
          subject: task?.subject ?? "その他",
          reasons: detail.postponed_reason ?? [],
          detail: detail.postponed_reason_detail,
        };
      })
      .filter(
        (item) =>
          item.reasons.length > 0 ||
          (item.detail != null && item.detail.length > 0),
      );

    return {
      date: review.review_date,
      summary: review.summary,
      incomplete,
    };
  });

  return {
    generatedAt: new Date().toISOString(),
    timezone: "Asia/Tokyo",
    scope,
    range: { from, to },
    summary: {
      total: summary.total,
      completed: summary.completed,
      incomplete: summary.incomplete,
      plannedMinutes: summary.plannedMinutes,
      actualMinutes: summary.actualMinutes,
      diffMinutes: summary.diffMinutes,
      overtimeMinutes: summary.overtimeMinutes,
      undertimeMinutes: summary.undertimeMinutes,
      completionRate: summary.completionRate,
    },
    subjects,
    days,
    tasks: aiTasks,
    reviews: aiReviews,
  };
}

type Payload = ReturnType<typeof buildPayload>;

function renderText(payload: Payload): string {
  const lines: string[] = [];
  const { summary, range, subjects, days, tasks, reviews } = payload;

  lines.push("Personal Study Dashboard — 学習データ（読み取り専用）");
  lines.push(`生成日時: ${payload.generatedAt}`);
  lines.push(`期間: ${range.from} 〜 ${range.to}（${payload.scope}）`);
  lines.push("タイムゾーン: Asia/Tokyo");
  lines.push("");
  lines.push("■ サマリー");
  lines.push(
    `予定: ${formatMinutes(summary.plannedMinutes)} / 実績: ${formatMinutes(summary.actualMinutes)} / 差: ${formatDiff(summary.diffMinutes)}`,
  );
  lines.push(
    `完了: ${summary.completed}/${summary.total}件（${formatPercent(summary.completionRate)}） / 未完了: ${summary.incomplete}件`,
  );
  lines.push(
    `超過合計: ${formatMinutes(summary.overtimeMinutes)} / 短縮合計: ${formatMinutes(summary.undertimeMinutes)}`,
  );

  if (subjects.length > 0) {
    lines.push("");
    lines.push("■ 科目別");
    for (const stat of subjects) {
      lines.push(
        `- ${stat.subject}: 予定 ${formatMinutes(stat.plannedMinutes)} / 実績 ${formatMinutes(stat.actualMinutes)} / 差 ${formatDiff(stat.diffMinutes)} / 完了率 ${formatPercent(stat.completionRate)} / 超過 ${formatMinutes(stat.overtimeMinutes)}`,
      );
    }
  }

  lines.push("");
  lines.push("■ 日別");
  if (days.length === 0) {
    lines.push("- データなし");
  } else {
    for (const day of days) {
      lines.push(
        `- ${formatDateWithYearJa(day.date)}: 実績 ${formatMinutes(day.actualMinutes)} / 予定 ${formatMinutes(day.plannedMinutes)} / 完了 ${day.completed}/${day.total}件（${formatPercent(day.completionRate)}）`,
      );
    }
  }

  lines.push("");
  lines.push("■ 予定と実績");
  if (tasks.length === 0) {
    lines.push("- データなし");
  } else {
    for (const task of tasks) {
      lines.push(
        `- ${task.date} ${task.start}–${task.end} [${task.subject}] ${task.title}（${task.type} / 優先度${task.priority}）`,
      );
      lines.push(
        `  予定 ${formatMinutes(task.plannedMinutes)} / 実績 ${formatMinutes(task.actualMinutes)} / 差 ${formatDiff(task.diffMinutes)} / ${task.isCompleted ? "完了" : "未完了"}${task.carriedOver ? " / 繰り越しあり" : ""}`,
      );
    }
  }

  if (reviews.length > 0) {
    lines.push("");
    lines.push("■ 振り返り");
    for (const review of reviews) {
      lines.push(`- ${formatDateWithYearJa(review.date)}`);
      if (review.summary) {
        lines.push(`  気づき: ${review.summary}`);
      }
      for (const item of review.incomplete) {
        const reasons = item.reasons.length > 0 ? item.reasons.join("、") : "理由未選択";
        lines.push(`  未完了: ${item.taskTitle}（${item.subject}）— ${reasons}`);
        if (item.detail) lines.push(`  補足: ${item.detail}`);
      }
    }
  }

  lines.push("");
  lines.push(
    "このエンドポイントは読み取り専用です。アカウント情報やメモ本文は含まれません。",
  );

  return lines.join("\n");
}

export async function GET(request: Request): Promise<Response> {
  const expectedKey = process.env.AI_VIEW_SECRET_KEY?.trim();
  const providedKey = new URL(request.url).searchParams.get("key")?.trim() ?? "";

  if (!expectedKey || !providedKey || !safeEqual(providedKey, expectedKey)) {
    return textResponse("403 Forbidden", 403);
  }

  const url = new URL(request.url);
  const range = resolveRange(url);
  if ("error" in range) {
    return textResponse(range.error, 400);
  }

  const format = url.searchParams.get("format") === "text" ? "text" : "json";
  const lastDate = addDaysToDateString(range.toExclusive, -1);

  try {
    const supabase = createAdminSupabaseClient();
    const userResult = await resolveUserId(supabase);
    if ("error" in userResult) {
      return textResponse(userResult.error, userResult.status);
    }

    const { startIso, endIso } = dateRangeIso(range.from, range.toExclusive);
    const { data: taskRows, error: taskError } = await supabase
      .from("study_tasks")
      .select("*")
      .eq("user_id", userResult.userId)
      .gte("start_at", startIso)
      .lt("start_at", endIso)
      .order("start_at", { ascending: true });

    if (taskError) {
      console.error("[ai-view:tasks]", taskError);
      return textResponse("学習データの取得に失敗しました。", 500);
    }

    const { data: reviewRows, error: reviewError } = await supabase
      .from("daily_reviews")
      .select("*")
      .eq("user_id", userResult.userId)
      .gte("review_date", range.from)
      .lte("review_date", lastDate)
      .order("review_date", { ascending: true });

    if (reviewError) {
      console.error("[ai-view:reviews]", reviewError);
      return textResponse("振り返りデータの取得に失敗しました。", 500);
    }

    const reviews = (reviewRows ?? []) as DailyReview[];
    let details: TaskReviewDetail[] = [];

    if (reviews.length > 0) {
      const { data: detailRows, error: detailError } = await supabase
        .from("task_review_details")
        .select("*")
        .eq("user_id", userResult.userId)
        .in(
          "review_id",
          reviews.map((review) => review.id),
        );

      if (detailError) {
        console.error("[ai-view:details]", detailError);
      } else {
        details = (detailRows ?? []) as TaskReviewDetail[];
      }
    }

    const payload = buildPayload({
      scope: range.scope,
      from: range.from,
      to: lastDate,
      tasks: (taskRows ?? []) as StudyTask[],
      reviews,
      details,
    });

    if (format === "text") {
      return textResponse(renderText(payload));
    }
    return jsonResponse(payload);
  } catch (error) {
    console.error("[ai-view:unhandled]", error);
    return textResponse(
      "AI閲覧用データの生成中にエラーが発生しました。環境変数を確認してください。",
      500,
    );
  }
}

export function POST(): Response {
  return new Response("405 Method Not Allowed", {
    status: 405,
    headers: { ...BASE_HEADERS, Allow: "GET", "Content-Type": "text/plain; charset=utf-8" },
  });
}

export const PUT = POST;
export const PATCH = POST;
export const DELETE = POST;
