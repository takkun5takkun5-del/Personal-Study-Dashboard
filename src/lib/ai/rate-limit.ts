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

/**
 * Counts recent AI calls for this user and records the new request.
 * Uses the user-scoped client so RLS applies.
 */
export async function enforceAiRateLimit(
  supabase: SupabaseClient,
  userId: string,
  kind: AiRequestKind,
): Promise<void> {
  const limit = LIMITS[kind];
  const hourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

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
  } else if (
    (hourResult.count ?? 0) >= limit.perHour ||
    (dayResult.count ?? 0) >= limit.perDay
  ) {
    throw new AiError(
      "rate_limit",
      "この機能の利用回数が上限に達しました。しばらく待ってください。",
    );
  }

  const { error } = await supabase
    .from("ai_request_log")
    .insert({ user_id: userId, kind });

  if (error) {
    console.error("[enforceAiRateLimit:insert]", error.code ?? "unknown");
  }
}
