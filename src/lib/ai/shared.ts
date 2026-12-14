import { z } from "zod";
import { PRIORITIES, SUBJECTS } from "@/lib/types";
import type { ReversePlan } from "./reverse-planner";

/**
 * Client-safe AI types and schemas.
 *
 * This module must never import `server-only` modules or read API keys.
 */

export const AI_PROVIDER_IDS = ["groq", "gemini"] as const;
export type AiProviderId = (typeof AI_PROVIDER_IDS)[number];

export const AI_PROVIDERS: Record<
  AiProviderId,
  {
    label: string;
    description: string;
    defaultModel: string;
    keyEnv: string;
    modelEnv: string;
    docsUrl: string;
  }
> = {
  groq: {
    label: "Groq",
    description: "高速なGPT-OSS系モデル。無料枠は1分あたり8,000トークンと小さめ。",
    defaultModel: "openai/gpt-oss-120b",
    keyEnv: "GROQ_API_KEY",
    modelEnv: "GROQ_MODEL",
    docsUrl: "https://console.groq.com/keys",
  },
  gemini: {
    label: "Google Gemini",
    description: "GoogleのGemini。無料枠あり。",
    defaultModel: "gemini-3.5-flash-lite",
    keyEnv: "GEMINI_API_KEY",
    modelEnv: "GEMINI_MODEL",
    docsUrl: "https://aistudio.google.com/apikey",
  },
};

export type AiErrorCode =
  | "missing_key"
  | "rate_limit"
  | "app_rate_limit"
  | "timeout"
  | "network"
  | "bad_response"
  | "server";

export class AiError extends Error {
  code: AiErrorCode;
  status?: number;

  constructor(code: AiErrorCode, message: string, status?: number) {
    super(message);
    this.name = "AiError";
    this.code = code;
    this.status = status;
  }
}

export function friendlyAiError(error: unknown): string {
  if (error instanceof AiError) {
    switch (error.code) {
      case "missing_key":
        return "AIプロバイダーのAPIキーが未設定です。設定画面の案内に従って環境変数を登録してください。";
      case "rate_limit":
        // プロバイダーの詳細（TPM/RPDなど）を含むメッセージをそのまま出す
        return error.status === 429
          ? error.message
          : "AIの無料枠またはリクエスト上限に達しました。しばらく待ってから再度お試しください。";
      case "app_rate_limit":
        return error.message;
      case "timeout":
        return "AIの応答がタイムアウトしました。通信状況を確認して、もう一度お試しください。";
      case "network":
        return "AIサーバーに接続できませんでした。ネットワークを確認してください。";
      case "bad_response":
        return "AIの応答を正しく解釈できませんでした。もう一度生成してください。";
      default:
        return "AIの処理に失敗しました。時間をおいて再度お試しください。";
    }
  }
  return "AIの処理に失敗しました。時間をおいて再度お試しください。";
}

const isoDateTime = z
  .string()
  .min(10)
  .max(40)
  .refine((value) => !Number.isNaN(Date.parse(value)), {
    message: "日時の形式が正しくありません",
  });

const shortText = z.string().trim().max(400);

// ---------------------------------------------------------------------------
// Daily report
// ---------------------------------------------------------------------------
export const aiReportContentSchema = z.object({
  summary: z.string().trim().min(1).max(800),
  achievements: z.array(shortText).max(6).default([]),
  done: z.array(shortText).max(8).default([]),
  notDone: z.array(shortText).max(8).default([]),
  timeComparison: z.string().trim().min(1).max(800),
  goodPoints: z.array(shortText).max(6).default([]),
  improvements: z.array(shortText).max(6).default([]),
  tomorrow: z.array(shortText).max(8).default([]),
});

export type AiReportContent = z.infer<typeof aiReportContentSchema>;

export type DailyReportStats = {
  date: string;
  taskCount: number;
  completedCount: number;
  incompleteCount: number;
  plannedMinutes: number;
  actualMinutes: number;
  diffMinutes: number;
  completionRate: number;
  overtimeTasks: {
    title: string;
    subject: string;
    plannedMinutes: number;
    actualMinutes: number;
    overtimeMinutes: number;
  }[];
  subjects: {
    subject: string;
    plannedMinutes: number;
    actualMinutes: number;
    completedCount: number;
    taskCount: number;
  }[];
  postponedReasons: { reason: string; count: number }[];
  reviewSummary: string | null;
};

// ---------------------------------------------------------------------------
// Schedule proposal
// ---------------------------------------------------------------------------
const aiScheduleChangeSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("reschedule"),
    taskId: z.string().min(1).max(64),
    newStart: isoDateTime,
    newEnd: isoDateTime,
    reason: z.string().trim().max(300).default(""),
  }),
  z.object({
    action: z.literal("create"),
    title: z.string().trim().min(1).max(100),
    subject: z.enum(SUBJECTS),
    newStart: isoDateTime,
    newEnd: isoDateTime,
    priority: z.enum(PRIORITIES).default("中"),
    reason: z.string().trim().max(300).default(""),
  }),
  z.object({
    action: z.literal("delete"),
    taskId: z.string().min(1).max(64),
    reason: z.string().trim().max(300).default(""),
  }),
  z.object({
    action: z.literal("complete"),
    taskId: z.string().min(1).max(64),
    reason: z.string().trim().max(300).default(""),
  }),
]);

export const aiScheduleResponseSchema = z.object({
  summary: z.string().trim().min(1).max(1000),
  changes: z.array(aiScheduleChangeSchema).max(20).default([]),
});

export type AiScheduleResponse = z.infer<typeof aiScheduleResponseSchema>;

export type ScheduleChange = {
  index: number;
  action: "reschedule" | "create" | "delete" | "complete";
  taskId: string | null;
  title: string;
  subject: (typeof SUBJECTS)[number];
  priority: (typeof PRIORITIES)[number];
  beforeStart: string | null;
  beforeEnd: string | null;
  newStart: string;
  newEnd: string;
  reason: string;
  warning: string | null;
};

export type ScheduleProposal = {
  id: string;
  user_id: string;
  status: "pending" | "applied" | "partial" | "rejected";
  summary: string;
  changes: ScheduleChange[];
  provider: string;
  model: string;
  created_at: string;
  decided_at: string | null;
};

// ---------------------------------------------------------------------------
// Test planner
// ---------------------------------------------------------------------------
export const testPlanItemSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "日付の形式が正しくありません"),
  title: z.string().trim().min(1).max(100),
  subject: z.enum(SUBJECTS),
  startTime: z.string().regex(/^\d{1,2}:\d{2}$/, "時刻の形式が正しくありません"),
  minutes: z.coerce.number().int().min(10).max(240),
  focus: z.string().trim().max(300).default(""),
  isReview: z.boolean().default(false),
});

export const aiTestPlanResponseSchema = z.object({
  summary: z.string().trim().min(1).max(1000),
  items: z.array(testPlanItemSchema).min(1).max(60),
});

export type AiTestPlanResponse = z.infer<typeof aiTestPlanResponseSchema>;

export type TestPlanItem = {
  index: number;
  date: string;
  title: string;
  subject: (typeof SUBJECTS)[number];
  startTime: string;
  endTime: string;
  minutes: number;
  focus: string;
  isReview: boolean;
  startAt: string;
  endAt: string;
  warning: string | null;
};

export type TestPlanContent = {
  summary: string;
  items: TestPlanItem[];
  /** 決定的な逆算計算の結果。旧プラン（jsonbに無い）では undefined */
  reverse?: ReversePlan;
};

export type TestPlan = {
  id: string;
  user_id: string;
  test_name: string;
  test_date: string;
  subject: (typeof SUBJECTS)[number];
  scope: string;
  target_score: number | null;
  daily_minutes: number;
  status: "pending" | "applied" | "partial" | "rejected";
  plan: TestPlanContent;
  provider: string;
  model: string;
  created_at: string;
  decided_at: string | null;
};

// ---------------------------------------------------------------------------
// Duration prediction
// ---------------------------------------------------------------------------
export type DurationPrediction =
  | {
      ok: true;
      minutes: number;
      minMinutes: number;
      maxMinutes: number;
      sampleSize: number;
      basis: string;
      confidence: "high" | "medium" | "low";
    }
  | {
      ok: false;
      reason: string;
      sampleSize: number;
    };

// ---------------------------------------------------------------------------
// Calendar image import (紙カレンダー画像の取り込み)
// ---------------------------------------------------------------------------
export const calendarImageItemSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  title: z.string().trim().min(1).max(100),
  subject: z.enum(SUBJECTS).default("その他"),
  startTime: z
    .string()
    .regex(/^\d{1,2}:\d{2}$/)
    .nullable()
    .default(null),
  minutes: z.coerce.number().int().min(10).max(240).default(45),
  taskType: z.enum(["通常課題", "テスト", "提出期限"]).default("通常課題"),
  priority: z.enum(PRIORITIES).default("中"),
});

export const calendarImageResponseSchema = z.object({
  summary: z.string().trim().max(500).default(""),
  items: z.array(calendarImageItemSchema).max(60).default([]),
});

export type CalendarImageItem = z.infer<typeof calendarImageItemSchema>;

// ---------------------------------------------------------------------------
// Chat
// ---------------------------------------------------------------------------
export type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  created_at: string;
};

export type ChatConversation = {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
};
