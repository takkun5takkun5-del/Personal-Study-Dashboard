import { z } from "zod";
import {
  POSTPONE_REASONS,
  PRIORITIES,
  SUBJECTS,
  TASK_TYPES,
} from "@/lib/types";

const dateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "日付の形式が正しくありません");

const timeString = z
  .string()
  .regex(/^\d{2}:\d{2}$/, "時刻の形式が正しくありません");

export const taskInputSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, "タイトルを入力してください")
      .max(100, "タイトルは100文字以内で入力してください"),
    subject: z.enum(SUBJECTS),
    date: dateString,
    startTime: z
      .union([timeString, z.literal(""), z.null()])
      .optional()
      .transform((value) => (value ? value : null)),
    targetMinutes: z
      .number()
      .int("整数で入力してください")
      .min(0, "0以上で入力してください")
      .max(1440, "24時間以内で入力してください")
      .nullable()
      .optional()
      .transform((value) => (typeof value === "number" ? value : null)),
    priority: z.enum(PRIORITIES),
    taskType: z.enum(TASK_TYPES),
    targetPages: z
      .number()
      .int("整数で入力してください")
      .min(0, "0以上で入力してください")
      .max(100000, "値が大きすぎます")
      .nullable(),
    targetQuestions: z
      .number()
      .int("整数で入力してください")
      .min(0, "0以上で入力してください")
      .max(100000, "値が大きすぎます")
      .nullable(),
    memo: z.string().max(2000, "メモは2000文字以内で入力してください"),
  });

export type TaskInputValues = z.infer<typeof taskInputSchema>;

export const updateTaskSchema = taskInputSchema.and(
  z.object({
    id: z.string().min(1),
    isCompleted: z.boolean().optional(),
    actualMinutes: z.number().int().min(0).max(100000).optional(),
  }),
);

export const actualMinutesSchema = z.object({
  id: z.string().min(1),
  actualMinutes: z
    .number()
    .int()
    .min(0, "0以上で入力してください")
    .max(100000, "値が大きすぎます"),
});

export const moveTaskSchema = z.object({
  id: z.string().min(1),
  date: dateString,
  startTime: timeString.optional(),
});

export const reviewDetailInputSchema = z.object({
  taskId: z.string().min(1),
  isCompleted: z.boolean(),
  reasons: z.array(z.enum(POSTPONE_REASONS)).max(6),
  reasonDetail: z.string().max(1000, "理由の詳細は1000文字以内で入力してください"),
  plannedMinutes: z.number().int().min(0).max(1440),
  actualMinutes: z.number().int().min(0).max(100000),
});

export const reviewInputSchema = z.object({
  reviewDate: dateString,
  summary: z.string().max(5000, "振り返りは5000文字以内で入力してください"),
  details: z.array(reviewDetailInputSchema).max(100),
});

export const carryOverSchema = z.object({
  taskId: z.string().min(1),
  targetDate: dateString,
  plannedMinutes: z.number().int().min(0).max(1440).optional(),
});

export const chatMessageSchema = z
  .string()
  .trim()
  .min(1, "メッセージを入力してください")
  .max(2000, "メッセージは2000文字以内で入力してください");

export const aiSettingsInputSchema = z.object({
  provider: z.enum(["groq", "gemini"]),
  model: z.string().trim().max(120).nullable(),
  reportEnabled: z.boolean(),
  reportTime: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "時刻の形式が正しくありません"),
  notifyEnabled: z.boolean(),
  notifyTaskLeadMinutes: z.number().int().min(0).max(180),
  notifyDeadlineLeadHours: z.number().int().min(0).max(168),
  notifyReport: z.boolean(),
  notifySchedule: z.boolean(),
  pushEnabled: z.boolean().optional(),
});

export const plannerInputSchema = z.object({
  testName: z
    .string()
    .trim()
    .min(1, "テスト名を入力してください")
    .max(100, "テスト名は100文字以内で入力してください"),
  testDate: dateString,
  subject: z.enum(SUBJECTS),
  scope: z
    .string()
    .trim()
    .min(1, "出題範囲を入力してください")
    .max(2000, "出題範囲は2000文字以内で入力してください"),
  pageCount: z.number().int().min(0).max(100000).nullable(),
  questionCount: z.number().int().min(0).max(100000).nullable(),
  weakUnits: z.string().trim().max(1000, "苦手単元は1000文字以内で入力してください"),
  targetScore: z.number().int().min(0).max(100).nullable(),
  dailyMinutes: z.number().int().min(15).max(480),
});

export const approvedIndexesSchema = z
  .array(z.number().int().min(0).max(200))
  .max(100);

export const durationPredictionInputSchema = z.object({
  subject: z.enum(SUBJECTS),
  title: z.string().trim().max(100),
  targetPages: z.number().int().min(0).max(100000).nullable(),
  targetQuestions: z.number().int().min(0).max(100000).nullable(),
});

export function firstZodError(error: z.ZodError): string {
  return error.issues[0]?.message ?? "入力内容を確認してください";
}
