import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  AI_PROVIDERS,
  type AiProviderId,
  type AiReportContent,
  type ChatConversation,
  type ChatMessage,
  type ScheduleChange,
  type ScheduleProposal,
  type TestPlan,
  type TestPlanContent,
} from "@/lib/ai/shared";

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------
export type AiSettings = {
  user_id: string;
  provider: AiProviderId;
  model: string | null;
  report_enabled: boolean;
  report_time: string;
  notify_enabled: boolean;
  notify_task_lead_minutes: number;
  notify_deadline_lead_hours: number;
  notify_report: boolean;
  notify_schedule: boolean;
  push_enabled: boolean;
};

export const DEFAULT_AI_SETTINGS: Omit<AiSettings, "user_id"> = {
  provider: "groq",
  model: null,
  report_enabled: true,
  report_time: "21:00",
  notify_enabled: true,
  notify_task_lead_minutes: 15,
  notify_deadline_lead_hours: 24,
  notify_report: true,
  notify_schedule: true,
  push_enabled: false,
};

export function normalizeSettings(
  row: Record<string, unknown> | null,
  userId: string,
): AiSettings {
  if (!row) return { user_id: userId, ...DEFAULT_AI_SETTINGS };
  const provider = row.provider === "gemini" ? "gemini" : "groq";
  const reportTime =
    typeof row.report_time === "string" && row.report_time.length >= 5
      ? row.report_time.slice(0, 5)
      : DEFAULT_AI_SETTINGS.report_time;

  return {
    user_id: userId,
    provider,
    model: typeof row.model === "string" && row.model.trim() ? row.model : null,
    report_enabled: row.report_enabled !== false,
    report_time: reportTime,
    notify_enabled: row.notify_enabled !== false,
    notify_task_lead_minutes:
      typeof row.notify_task_lead_minutes === "number"
        ? row.notify_task_lead_minutes
        : DEFAULT_AI_SETTINGS.notify_task_lead_minutes,
    notify_deadline_lead_hours:
      typeof row.notify_deadline_lead_hours === "number"
        ? row.notify_deadline_lead_hours
        : DEFAULT_AI_SETTINGS.notify_deadline_lead_hours,
    notify_report: row.notify_report !== false,
    notify_schedule: row.notify_schedule !== false,
    push_enabled: row.push_enabled === true,
  };
}

export async function getAiSettingsWith(
  supabase: SupabaseClient,
  userId: string,
): Promise<AiSettings> {
  const { data, error } = await supabase
    .from("ai_settings")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    console.error("[getAiSettings]", error.code ?? "unknown");
    return normalizeSettings(null, userId);
  }
  return normalizeSettings(data as Record<string, unknown> | null, userId);
}

export async function getAiSettings(userId: string): Promise<AiSettings> {
  const supabase = await createServerSupabaseClient();
  return getAiSettingsWith(supabase, userId);
}

export async function saveAiSettings(
  userId: string,
  patch: Partial<Omit<AiSettings, "user_id">>,
): Promise<void> {
  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.from("ai_settings").upsert(
    {
      user_id: userId,
      ...patch,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" },
  );
  if (error) {
    console.error("[saveAiSettings]", error.code ?? "unknown");
    throw new Error("AI設定の保存に失敗しました。");
  }
}

export function providerModelLabel(
  provider: string,
  model: string | null | undefined,
): string {
  const normalized = provider === "gemini" ? "gemini" : "groq";
  return model?.trim() || AI_PROVIDERS[normalized].defaultModel;
}

// ---------------------------------------------------------------------------
// Conversations & messages
// ---------------------------------------------------------------------------
export async function listConversations(
  userId: string,
  limit = 30,
): Promise<ChatConversation[]> {
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("ai_conversations")
    .select("id, title, created_at, updated_at")
    .eq("user_id", userId)
    .order("updated_at", { ascending: false })
    .limit(limit);

  if (error) {
    console.error("[listConversations]", error.code ?? "unknown");
    return [];
  }
  return (data ?? []) as ChatConversation[];
}

export async function getConversation(
  userId: string,
  id: string,
): Promise<ChatConversation | null> {
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("ai_conversations")
    .select("id, title, created_at, updated_at")
    .eq("user_id", userId)
    .eq("id", id)
    .maybeSingle();

  if (error) {
    console.error("[getConversation]", error.code ?? "unknown");
    return null;
  }
  return (data as ChatConversation | null) ?? null;
}

export async function listMessages(
  userId: string,
  conversationId: string,
  limit = 60,
): Promise<ChatMessage[]> {
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("ai_messages")
    .select("id, role, content, created_at")
    .eq("user_id", userId)
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    console.error("[listMessages]", error.code ?? "unknown");
    return [];
  }
  // Query the newest messages, then return them in chronological order.
  return ((data ?? []) as ChatMessage[]).slice().reverse();
}

export async function createConversation(
  userId: string,
  title = "新しい会話",
): Promise<ChatConversation | null> {
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("ai_conversations")
    .insert({ user_id: userId, title: title.slice(0, 80) })
    .select("id, title, created_at, updated_at")
    .single();

  if (error) {
    console.error("[createConversation]", error.code ?? "unknown");
    return null;
  }
  return data as ChatConversation;
}

export async function deleteConversation(
  userId: string,
  id: string,
): Promise<boolean> {
  const supabase = await createServerSupabaseClient();
  const { error } = await supabase
    .from("ai_conversations")
    .delete()
    .eq("user_id", userId)
    .eq("id", id);
  if (error) {
    console.error("[deleteConversation]", error.code ?? "unknown");
    return false;
  }
  return true;
}

// ---------------------------------------------------------------------------
// Daily reports
// ---------------------------------------------------------------------------
export type DailyReportRow = {
  id: string;
  report_date: string;
  status: "ready" | "failed";
  provider: string;
  model: string;
  content: AiReportContent | Record<string, never>;
  error: string | null;
  generated_at: string;
};

export async function listDailyReports(
  userId: string,
  limit = 30,
): Promise<DailyReportRow[]> {
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("ai_daily_reports")
    .select("id, report_date, status, provider, model, content, error, generated_at")
    .eq("user_id", userId)
    .order("report_date", { ascending: false })
    .limit(limit);

  if (error) {
    console.error("[listDailyReports]", error.code ?? "unknown");
    return [];
  }
  return (data ?? []) as DailyReportRow[];
}

export async function getDailyReport(
  userId: string,
  date: string,
): Promise<DailyReportRow | null> {
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("ai_daily_reports")
    .select("id, report_date, status, provider, model, content, error, generated_at")
    .eq("user_id", userId)
    .eq("report_date", date)
    .maybeSingle();

  if (error) {
    console.error("[getDailyReport]", error.code ?? "unknown");
    return null;
  }
  return (data as DailyReportRow | null) ?? null;
}

// ---------------------------------------------------------------------------
// Schedule proposals
// ---------------------------------------------------------------------------
export async function listScheduleProposals(
  userId: string,
  limit = 10,
): Promise<ScheduleProposal[]> {
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("ai_schedule_proposals")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    console.error("[listScheduleProposals]", error.code ?? "unknown");
    return [];
  }
  return (data ?? []).map((row) => ({
    ...row,
    changes: (row.changes ?? []) as ScheduleChange[],
  })) as ScheduleProposal[];
}

export async function getScheduleProposal(
  userId: string,
  id: string,
): Promise<ScheduleProposal | null> {
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("ai_schedule_proposals")
    .select("*")
    .eq("user_id", userId)
    .eq("id", id)
    .maybeSingle();

  if (error) {
    console.error("[getScheduleProposal]", error.code ?? "unknown");
    return null;
  }
  if (!data) return null;
  return {
    ...data,
    changes: (data.changes ?? []) as ScheduleChange[],
  } as ScheduleProposal;
}

// ---------------------------------------------------------------------------
// Test plans
// ---------------------------------------------------------------------------
export async function listTestPlans(
  userId: string,
  limit = 10,
): Promise<TestPlan[]> {
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("ai_test_plans")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    console.error("[listTestPlans]", error.code ?? "unknown");
    return [];
  }
  return (data ?? []).map((row) => ({
    ...row,
    plan: (row.plan ?? { summary: "", items: [] }) as TestPlanContent,
  })) as TestPlan[];
}

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------
export type AppNotification = {
  id: string;
  kind: string;
  title: string;
  body: string | null;
  href: string | null;
  read_at: string | null;
  created_at: string;
};

export async function listNotifications(
  userId: string,
  limit = 20,
): Promise<AppNotification[]> {
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("app_notifications")
    .select("id, kind, title, body, href, read_at, created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    console.error("[listNotifications]", error.code ?? "unknown");
    return [];
  }
  return (data ?? []) as AppNotification[];
}

export async function markNotificationsRead(
  userId: string,
  ids?: string[],
): Promise<void> {
  const supabase = await createServerSupabaseClient();
  let query = supabase
    .from("app_notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("user_id", userId)
    .is("read_at", null);

  if (ids && ids.length > 0) {
    query = query.in("id", ids);
  }

  const { error } = await query;
  if (error) {
    console.error("[markNotificationsRead]", error.code ?? "unknown");
  }
}

// ---------------------------------------------------------------------------
// Push subscriptions
// ---------------------------------------------------------------------------
export async function savePushSubscription(
  userId: string,
  subscription: { endpoint: string; p256dh: string; auth: string },
  userAgent: string | null,
): Promise<boolean> {
  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.from("push_subscriptions").upsert(
    {
      user_id: userId,
      endpoint: subscription.endpoint,
      p256dh: subscription.p256dh,
      auth: subscription.auth,
      user_agent: userAgent?.slice(0, 500) ?? null,
    },
    { onConflict: "user_id,endpoint" },
  );
  if (error) {
    console.error("[savePushSubscription]", error.code ?? "unknown");
    return false;
  }
  return true;
}

export async function deletePushSubscription(
  userId: string,
  endpoint: string,
): Promise<void> {
  const supabase = await createServerSupabaseClient();
  const { error } = await supabase
    .from("push_subscriptions")
    .delete()
    .eq("user_id", userId)
    .eq("endpoint", endpoint);
  if (error) {
    console.error("[deletePushSubscription]", error.code ?? "unknown");
  }
}
