import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { getAiSettingsWith } from "@/lib/data/ai";

export type NotifyInput = {
  userId: string;
  kind: "task_start" | "deadline" | "unfinished" | "report" | "schedule" | "system";
  title: string;
  body?: string | null;
  href?: string | null;
  dedupeKey: string;
};

/**
 * Checks the user's notification preferences before creating a notification
 * that is triggered directly by a feature (report/schedule generation).
 */
export async function canNotify(
  supabase: SupabaseClient,
  userId: string,
  kind: "report" | "schedule",
): Promise<boolean> {
  const settings = await getAiSettingsWith(supabase, userId);
  if (!settings.notify_enabled) return false;
  return kind === "report" ? settings.notify_report : settings.notify_schedule;
}

/**
 * Inserts an in-app notification once per dedupe key and sends a Web Push
 * notification when VAPID keys are configured. Push failures never break the
 * calling feature.
 */
export async function notifyUser(
  supabase: SupabaseClient,
  input: NotifyInput,
): Promise<boolean> {
  const { data, error } = await supabase
    .from("app_notifications")
    .upsert(
      {
        user_id: input.userId,
        kind: input.kind,
        title: input.title.slice(0, 160),
        body: input.body?.slice(0, 1000) ?? null,
        href: input.href ?? null,
        dedupe_key: input.dedupeKey.slice(0, 200),
      },
      { onConflict: "user_id,dedupe_key", ignoreDuplicates: true },
    )
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("[notifyUser]", error.code ?? "unknown");
    return false;
  }
  if (!data) return false;

  try {
    const { sendPushToUser } = await import("./push");
    await sendPushToUser(supabase, input.userId, {
      title: input.title,
      body: input.body ?? "",
      url: input.href ?? "/dashboard",
      tag: input.dedupeKey,
    });
  } catch (pushError) {
    console.error(
      "[notifyUser:push]",
      pushError instanceof Error ? pushError.name : "unknown",
    );
  }

  return true;
}
