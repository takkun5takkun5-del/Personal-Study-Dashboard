import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { AiError } from "./shared";

export type AiRequestKind =
  | "chat"
  | "report"
  | "schedule"
  | "planner"
  | "predict"
  | "test";

const LIMITS: Record<AiRequestKind, { perHour: number; perDay: number }> = {
  chat: { perHour: 30, perDay: 200 },
  report: { perHour: 5, perDay: 12 },
  schedule: { perHour: 6, perDay: 20 },
  planner: { perHour: 5, perDay: 12 },
  predict: { perHour: 60, perDay: 400 },
  test: { perHour: 10, perDay: 30 },
};

const KIND_LABELS: Record<AiRequestKind, string> = {
  chat: "AIチャット",
  report: "AIレポート",
  schedule: "スケジュール調整",
  planner: "テスト逆算プランナー",
  predict: "学習時間の予測",
  test: "接続テスト",
};

async function oldestInWindow(
  supabase: SupabaseClient,
  userId: string,
  kind: AiRequestKind,
  sinceIso: string,
): Promise<Date | null> {
  const { data } = await supabase
    .from("ai_request_log")
    .select("created_at")
    .eq("user_id", userId)
    .eq("kind", kind)
    .gte("created_at", sinceIso)
    .order("created_at", { ascending: true })
    .limit(1);
  const createdAt = (data?.[0] as { created_at?: string } | undefined)
    ?.created_at;
  return createdAt ? new Date(createdAt) : null;
}

/**
 * アプリ側の利用上限をチェックする（記録はしない）。
 * プロバイダーの無料枠（429）とは区別し、再試行できる目安を伝える。
 * 成功したリクエストだけを recordAiRequest() で記録するため、
 * プロバイダー側の失敗で上限を消費しない。
 */
export async function enforceAiRateLimit(
  supabase: SupabaseClient,
  userId: string,
  kind: AiRequestKind,
): Promise<void> {
  const limit = LIMITS[kind];
  const now = Date.now();
  const hourAgo = new Date(now - 60 * 60 * 1000).toISOString();
  const dayAgo = new Date(now - 24 * 60 * 60 * 1000).toISOString();

  const [hourResult, dayResult] = await Promise.all([
    supabase
      .from("ai_request_log")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("kind", kind)
      .gte("created_at", hourAgo),
    supabase
      .from("ai_request_log")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("kind", kind)
      .gte("created_at", dayAgo),
  ]);

  if (hourResult.error || dayResult.error) {
    // Rate limiting must not take the whole feature down; log and continue.
    console.error(
      "[enforceAiRateLimit]",
      hourResult.error?.code ?? dayResult.error?.code ?? "unknown",
    );
    return;
  }

  const hourCount = hourResult.count ?? 0;
  const dayCount = dayResult.count ?? 0;
  if (hourCount < limit.perHour && dayCount < limit.perDay) return;

  // 上限が空くまでの目安（窓内の最古の記録が窓から外れる時刻）
  let resetMinutes = 60;
  if (hourCount >= limit.perHour) {
    const oldest = await oldestInWindow(supabase, userId, kind, hourAgo);
    if (oldest) {
      resetMinutes = Math.max(
        1,
        Math.ceil((oldest.getTime() + 60 * 60 * 1000 - now) / 60_000),
      );
    }
  } else {
    const oldest = await oldestInWindow(supabase, userId, kind, dayAgo);
    if (oldest) {
      resetMinutes = Math.max(
        1,
        Math.ceil((oldest.getTime() + 24 * 60 * 60 * 1000 - now) / 60_000),
      );
    }
  }

  throw new AiError(
    "app_rate_limit",
    `アプリ側の利用上限に達しました（${KIND_LABELS[kind]}は1時間に${limit.perHour}回・1日に${limit.perDay}回まで）。約${resetMinutes}分後に再試行できます。`,
  );
}

/** 成功したAIリクエストを記録する（上限カウント用）。失敗時は呼ばない。 */
export async function recordAiRequest(
  supabase: SupabaseClient,
  userId: string,
  kind: AiRequestKind,
): Promise<void> {
  const { error } = await supabase
    .from("ai_request_log")
    .insert({ user_id: userId, kind });
  if (error) {
    console.error("[recordAiRequest]", error.code ?? "unknown");
  }
}
