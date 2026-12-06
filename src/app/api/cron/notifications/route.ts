import { NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { isSecretKeyConfigured } from "@/lib/supabase/server-env";
import { isAuthorizedCronRequest, isCronConfigured } from "@/lib/cron";
import { syncNotificationsForUser } from "@/lib/notifications/sync";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Notification sync cron.
 *
 * On Vercel Hobby this can run once per day. Schedule it more frequently on
 * Pro or with an external scheduler (every 5–15 minutes) to deliver task-start
 * and deadline push notifications while the app is closed.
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
  const { data: userList, error } = await admin.auth.admin.listUsers({
    page: 1,
    perPage: 1000,
  });

  if (error) {
    console.error("[cron:notifications:users]", error.code ?? "unknown");
    return NextResponse.json(
      { error: "ユーザー取得に失敗しました。" },
      { status: 500 },
    );
  }

  let synced = 0;
  let failed = 0;

  for (const user of userList?.users ?? []) {
    try {
      await syncNotificationsForUser(admin, user.id);
      synced += 1;
    } catch (cronError) {
      console.error(
        "[cron:notifications:sync]",
        cronError instanceof Error ? cronError.name : "unknown",
      );
      failed += 1;
    }
  }

  return NextResponse.json({ synced, failed });
}
