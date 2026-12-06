import { NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { isSecretKeyConfigured } from "@/lib/supabase/server-env";
import { isAuthorizedCronRequest, isCronConfigured } from "@/lib/cron";
import { generateDailyReportFor } from "@/lib/ai/reports";
import { getAiSettingsWith } from "@/lib/data/ai";
import { syncNotificationsForUser } from "@/lib/notifications/sync";
import { formatJst, jstDayRange, todayJst } from "@/lib/date";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Daily AI report cron.
 *
 * Vercel Hobby allows one run per day. `vercel.json` schedules this at
 * 12:00 UTC (21:00 JST). On Pro, change the schedule to `0 * * * *` so each
 * user's configured report time is honoured.
 */
export async function GET(request: Request) {
  if (!isCronConfigured()) {
    return NextResponse.json(
      { error: "CRON_SECRET が設定されていません。" },
      { status: 503 },
    );
  }
  if (!isAuthorizedCronRequest(request)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (!isSecretKeyConfigured()) {
    return NextResponse.json(
      { error: "SUPABASE_SECRET_KEY が設定されていません。" },
      { status: 503 },
    );
  }

  const admin = createAdminSupabaseClient();
  const today = todayJst();
  const currentHour = Number(formatJst(new Date().toISOString(), "HH"));
  const { startIso, endIso } = jstDayRange(today);

  const { data: userList, error: usersError } = await admin.auth.admin.listUsers({
    page: 1,
    perPage: 1000,
  });
  if (usersError) {
    console.error("[cron:daily-report:users]", usersError.code ?? "unknown");
    return NextResponse.json({ error: "ユーザー取得に失敗しました。" }, { status: 500 });
  }

  let generated = 0;
  let skipped = 0;
  let failed = 0;

  for (const user of userList?.users ?? []) {
    // Notification sync runs for every user, regardless of report settings.
    try {
      await syncNotificationsForUser(admin, user.id);
    } catch (error) {
      console.error(
        "[cron:daily-report:notifications]",
        error instanceof Error ? error.name : "unknown",
      );
    }

    const settings = await getAiSettingsWith(admin, user.id);
    if (!settings.report_enabled) continue;

    // Generate at or after the user's configured hour. This lets an hourly
    // cron honour custom times and also retries a failed/missed report.
    const reportHour = Number(settings.report_time.slice(0, 2));
    if (currentHour < reportHour) continue;

    const { data: existing } = await admin
      .from("ai_daily_reports")
      .select("status")
      .eq("user_id", user.id)
      .eq("report_date", today)
      .maybeSingle();
    if (existing?.status === "ready") {
      skipped += 1;
      continue;
    }

    const { count } = await admin
      .from("study_tasks")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .gte("start_at", startIso)
      .lt("start_at", endIso);

    if ((count ?? 0) === 0) {
      skipped += 1;
      continue;
    }

    try {
      const result = await generateDailyReportFor({
        supabase: admin,
        userId: user.id,
        date: today,
        preferredProvider: settings.provider,
        model: settings.model,
      });
      if (result.ok) {
        generated += result.skipped ? 0 : 1;
        skipped += result.skipped ? 1 : 0;
      } else {
        failed += 1;
      }
    } catch (error) {
      console.error(
        "[cron:daily-report:generate]",
        error instanceof Error ? error.name : "unknown",
      );
      failed += 1;
    }
  }

  return NextResponse.json({ date: today, generated, skipped, failed });
}
