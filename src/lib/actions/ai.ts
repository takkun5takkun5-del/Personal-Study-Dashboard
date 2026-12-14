"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  createConversation,
  deleteConversation,
  getConversation,
  getAiSettings,
  getScheduleProposal,
  listMessages,
  saveAiSettings,
} from "@/lib/data/ai";
import { buildStudyContext } from "@/lib/ai/context";
import {
  estimateTokens,
  inputBudgetForProvider,
} from "@/lib/ai/prompt-budget";
import { buildChatSystemPrompt } from "@/lib/ai/prompts";
import { modelOverrideFor, resolveProvider } from "@/lib/ai/provider";
import { enforceAiRateLimit, recordAiRequest } from "@/lib/ai/rate-limit";
import {
  AiError,
  calendarImageItemSchema,
  friendlyAiError,
  type CalendarImageItem,
  type ChatMessage,
  type DurationPrediction,
  type ScheduleProposal,
} from "@/lib/ai/shared";
import { isScheduleEditRequest } from "@/lib/ai/chat-intent";
import {
  extractCalendarImageFor,
  importCalendarItemsFor,
} from "@/lib/ai/calendar-image";
import { generateDailyReportFor } from "@/lib/ai/reports";
import {
  applyScheduleProposalFor,
  generateScheduleProposalFor,
} from "@/lib/ai/schedule";
import { applyTestPlanFor, generateTestPlanFor } from "@/lib/ai/planner";
import {
  addDaysToDateString,
  dateRangeIso,
  isValidDateString,
  todayJst,
} from "@/lib/date";
import {
  aiSettingsInputSchema,
  approvedIndexesSchema,
  chatMessageSchema,
  durationPredictionInputSchema,
  firstZodError,
  plannerInputSchema,
} from "@/lib/validation";

export type AiActionResult =
  | {
      ok: true;
      message?: string;
      conversationId?: string;
      proposalId?: string;
      planId?: string;
    }
  | { ok: false; error: string };

export type ChatActionResult =
  | { ok: true; message: ChatMessage; proposal?: ScheduleProposal }
  | { ok: false; error: string };

function revalidateAiPaths() {
  for (const path of [
    "/ai-assistant",
    "/ai-assistant/reports",
    "/ai-assistant/schedule",
    "/ai-assistant/planner",
    "/dashboard",
    "/calendar",
    "/tasks",
    "/analytics",
    "/settings",
  ]) {
    revalidatePath(path);
  }
}

function logAiError(scope: string, error: unknown) {
  console.error(
    `[${scope}]`,
    error instanceof AiError ? error.code : "unknown",
  );
}

export async function createConversationAction(): Promise<AiActionResult> {
  const user = await requireUser();
  const conversation = await createConversation(user.id);
  if (!conversation) {
    return { ok: false, error: "会話の作成に失敗しました。" };
  }
  revalidatePath("/ai-assistant");
  return { ok: true, conversationId: conversation.id };
}

export async function deleteConversationAction(
  id: string,
): Promise<AiActionResult> {
  if (!id) return { ok: false, error: "会話が指定されていません。" };
  const user = await requireUser();
  const deleted = await deleteConversation(user.id, id);
  if (!deleted) return { ok: false, error: "会話の削除に失敗しました。" };
  revalidatePath("/ai-assistant");
  return { ok: true, message: "会話を削除しました" };
}

export async function sendChatMessageAction(input: {
  conversationId: string;
  content: string;
}): Promise<ChatActionResult> {
  const parsedContent = chatMessageSchema.safeParse(input.content);
  if (!parsedContent.success) {
    return { ok: false, error: firstZodError(parsedContent.error) };
  }
  if (!input.conversationId) {
    return { ok: false, error: "会話が選択されていません。" };
  }

  const user = await requireUser();
  const supabase = await createServerSupabaseClient();
  const conversation = await getConversation(user.id, input.conversationId);
  if (!conversation) {
    return { ok: false, error: "会話が見つかりません。" };
  }

  const editRequest = isScheduleEditRequest(parsedContent.data);
  try {
    await enforceAiRateLimit(supabase, user.id, editRequest ? "schedule" : "chat");
  } catch (error) {
    return { ok: false, error: friendlyAiError(error) };
  }

  const settings = await getAiSettings(user.id);
  const provider = resolveProvider(settings.provider);
  if (!provider) {
    return {
      ok: false,
      error:
        "AIプロバイダーのAPIキーが未設定です。設定画面の案内に従って GROQ_API_KEY または GEMINI_API_KEY を登録してください。",
    };
  }

  const history = await listMessages(user.id, input.conversationId, 20);
  const context = await buildStudyContext(supabase, user.id);

  const { data: savedUserMessage, error: userMessageError } = await supabase
    .from("ai_messages")
    .insert({
      user_id: user.id,
      conversation_id: input.conversationId,
      role: "user",
      content: parsedContent.data,
    })
    .select("id, role, content, created_at")
    .single();

  if (userMessageError || !savedUserMessage) {
    return { ok: false, error: "メッセージの保存に失敗しました。" };
  }

  // 予定変更の依頼は、エージェントタブへ案内せずこの場で変更案を作る。
  // 反映は既存どおり提案→サーバー再検証→承認→適用の安全モデル。
  if (editRequest) {
    try {
      const result = await generateScheduleProposalFor({
        supabase,
        userId: user.id,
        preferredProvider: settings.provider,
        model: settings.model,
        instruction: parsedContent.data.slice(0, 500),
      });
      if (!result.ok || !result.proposalId) {
        return {
          ok: false,
          error: result.error ?? "変更案の作成に失敗しました。",
        };
      }
      await recordAiRequest(supabase, user.id, "schedule");
      const proposal = await getScheduleProposal(user.id, result.proposalId);
      const reply = proposal
        ? `変更案を作成しました。\n${proposal.summary}\n内容を確認して、よければ下のカードで承認してください。承認するまで予定は変更されません。`
        : "変更案を作成しました。AIエージェントタブで確認して承認してください。";
      const { data: savedAssistant, error: assistantError } = await supabase
        .from("ai_messages")
        .insert({
          user_id: user.id,
          conversation_id: input.conversationId,
          role: "assistant",
          content: reply.slice(0, 8000),
        })
        .select("id, role, content, created_at")
        .single();
      if (assistantError || !savedAssistant) {
        return { ok: false, error: "AIの回答を保存できませんでした。" };
      }
      await supabase
        .from("ai_conversations")
        .update({ updated_at: new Date().toISOString() })
        .eq("id", input.conversationId)
        .eq("user_id", user.id);
      revalidateAiPaths();
      return {
        ok: true,
        message: savedAssistant as ChatMessage,
        ...(proposal ? { proposal } : {}),
      };
    } catch (error) {
      logAiError("sendChatMessage:edit", error);
      return { ok: false, error: friendlyAiError(error) };
    }
  }

  // Groq無料枠（TPM 8,000）でも収まるよう、システムと履歴を予算内に収める
  const inputBudget = inputBudgetForProvider(provider.id, 1400);
  const system = buildChatSystemPrompt(
    context,
    Math.floor(inputBudget * 0.7),
  );
  const historyBudget = Math.max(
    400,
    inputBudget - estimateTokens(system) - estimateTokens(parsedContent.data),
  );
  const trimmedHistory: { role: "user" | "assistant"; content: string }[] = [];
  let historyUsed = 0;
  for (const message of [...history.slice(-16)].reverse()) {
    const content = message.content.slice(0, 1500);
    const cost = estimateTokens(content) + 8;
    if (trimmedHistory.length >= 2 && historyUsed + cost > historyBudget) break;
    trimmedHistory.unshift({ role: message.role, content });
    historyUsed += cost;
  }

  try {
    const result = await provider.generate({
      system,
      messages: [
        ...trimmedHistory,
        { role: "user" as const, content: parsedContent.data },
      ],
      temperature: 0.5,
      maxTokens: 1400,
      model: modelOverrideFor(provider.id, settings.provider, settings.model),
    });
    await recordAiRequest(supabase, user.id, "chat");

    const { data: savedAssistant, error: assistantError } = await supabase
      .from("ai_messages")
      .insert({
        user_id: user.id,
        conversation_id: input.conversationId,
        role: "assistant",
        content: result.text.slice(0, 8000),
      })
      .select("id, role, content, created_at")
      .single();

    if (assistantError || !savedAssistant) {
      return { ok: false, error: "AIの回答を保存できませんでした。" };
    }

    await supabase
      .from("ai_conversations")
      .update({
        ...(history.length === 0
          ? { title: parsedContent.data.slice(0, 40) }
          : {}),
        updated_at: new Date().toISOString(),
      })
      .eq("id", input.conversationId)
      .eq("user_id", user.id);

    return { ok: true, message: savedAssistant as ChatMessage };
  } catch (error) {
    logAiError("sendChatMessage", error);
    return { ok: false, error: friendlyAiError(error) };
  }
}

export async function saveAiSettingsAction(
  input: unknown,
): Promise<AiActionResult> {
  const parsed = aiSettingsInputSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: firstZodError(parsed.error) };
  }

  const user = await requireUser();
  try {
    await saveAiSettings(user.id, {
      provider: parsed.data.provider,
      model: parsed.data.model?.trim() ? parsed.data.model.trim() : null,
      report_enabled: parsed.data.reportEnabled,
      report_time: parsed.data.reportTime,
      notify_enabled: parsed.data.notifyEnabled,
      notify_task_lead_minutes: parsed.data.notifyTaskLeadMinutes,
      notify_deadline_lead_hours: parsed.data.notifyDeadlineLeadHours,
      notify_report: parsed.data.notifyReport,
      notify_schedule: parsed.data.notifySchedule,
      ...(typeof parsed.data.pushEnabled === "boolean"
        ? { push_enabled: parsed.data.pushEnabled }
        : {}),
    });
  } catch {
    return { ok: false, error: "AI設定の保存に失敗しました。" };
  }

  revalidatePath("/settings");
  revalidatePath("/ai-assistant");
  return { ok: true, message: "AI設定を保存しました" };
}

export async function testAiConnectionAction(): Promise<AiActionResult> {
  const user = await requireUser();
  const supabase = await createServerSupabaseClient();
  const settings = await getAiSettings(user.id);
  const provider = resolveProvider(settings.provider);
  if (!provider) {
    return {
      ok: false,
      error:
        "APIキーが未設定です。GROQ_API_KEY または GEMINI_API_KEY を環境変数に登録してください。",
    };
  }

  try {
    await enforceAiRateLimit(supabase, user.id, "test");
    const result = await provider.generate({
      system: "あなたは接続テスト用のアシスタントです。",
      messages: [{ role: "user", content: "「OK」とだけ返してください。" }],
      temperature: 0,
      maxTokens: 16,
      timeoutMs: 15_000,
      model: modelOverrideFor(provider.id, settings.provider, settings.model),
    });
    await recordAiRequest(supabase, user.id, "test");
    return {
      ok: true,
      message: `${provider.label}（${result.model}）に接続できました。`,
    };
  } catch (error) {
    logAiError("testAiConnection", error);
    return { ok: false, error: friendlyAiError(error) };
  }
}

export async function generateReportAction(
  date?: string,
  force = false,
): Promise<AiActionResult> {
  const user = await requireUser();
  const targetDate =
    date && isValidDateString(date) ? date : todayJst();
  if (targetDate > todayJst()) {
    return { ok: false, error: "未来の日付のレポートは生成できません。" };
  }

  const supabase = await createServerSupabaseClient();
  const settings = await getAiSettings(user.id);

  try {
    await enforceAiRateLimit(supabase, user.id, "report");
    const result = await generateDailyReportFor({
      supabase,
      userId: user.id,
      date: targetDate,
      force,
      preferredProvider: settings.provider,
      model: settings.model,
    });

    if (!result.ok) {
      return { ok: false, error: result.error ?? "レポート生成に失敗しました。" };
    }
    if (!result.skipped) {
      await recordAiRequest(supabase, user.id, "report");
    }

    revalidateAiPaths();
    return {
      ok: true,
      message: result.skipped
        ? "この日のレポートはすでに作成済みです"
        : "AI学習レポートを作成しました",
    };
  } catch (error) {
    logAiError("generateReport", error);
    return { ok: false, error: friendlyAiError(error) };
  }
}

export async function generateScheduleProposalAction(
  instruction?: string,
): Promise<AiActionResult> {
  const user = await requireUser();
  const supabase = await createServerSupabaseClient();
  const settings = await getAiSettings(user.id);
  const trimmedInstruction =
    typeof instruction === "string" && instruction.trim()
      ? instruction.trim().slice(0, 500)
      : null;

  try {
    await enforceAiRateLimit(supabase, user.id, "schedule");
    const result = await generateScheduleProposalFor({
      supabase,
      userId: user.id,
      preferredProvider: settings.provider,
      model: settings.model,
      instruction: trimmedInstruction,
    });
    if (!result.ok) {
      return { ok: false, error: result.error ?? "調整案の作成に失敗しました。" };
    }
    await recordAiRequest(supabase, user.id, "schedule");
    revalidateAiPaths();
    return { ok: true, message: trimmedInstruction ? "指示に沿った変更案を作成しました" : "スケジュール調整案を作成しました" };
  } catch (error) {
    logAiError("generateScheduleProposal", error);
    return { ok: false, error: friendlyAiError(error) };
  }
}

export async function applyScheduleProposalAction(
  proposalId: string,
  approvedIndexes: number[],
): Promise<AiActionResult> {
  if (!proposalId) return { ok: false, error: "調整案が指定されていません。" };
  const parsed = approvedIndexesSchema.safeParse(approvedIndexes);
  if (!parsed.success) {
    return { ok: false, error: "承認する変更の指定が正しくありません。" };
  }

  const user = await requireUser();
  const supabase = await createServerSupabaseClient();
  const result = await applyScheduleProposalFor({
    supabase,
    userId: user.id,
    proposalId,
    approvedIndexes: parsed.data,
  });

  if (!result.ok) {
    if (parsed.data.length === 0) {
      // Rejecting every change is a successful decision, not an error.
      revalidateAiPaths();
      return { ok: true, message: result.message };
    }
    return { ok: false, error: result.message };
  }
  revalidateAiPaths();
  return { ok: true, message: result.message };
}

export async function generateTestPlanAction(
  input: unknown,
): Promise<AiActionResult> {
  const parsed = plannerInputSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: firstZodError(parsed.error) };
  }

  const user = await requireUser();
  const supabase = await createServerSupabaseClient();
  const settings = await getAiSettings(user.id);

  try {
    await enforceAiRateLimit(supabase, user.id, "planner");
    const result = await generateTestPlanFor({
      supabase,
      userId: user.id,
      input: parsed.data,
      preferredProvider: settings.provider,
      model: settings.model,
    });
    if (!result.ok) {
      return { ok: false, error: result.error ?? "計画の作成に失敗しました。" };
    }
    await recordAiRequest(supabase, user.id, "planner");
    revalidateAiPaths();
    return { ok: true, message: "テスト逆算プランを作成しました" };
  } catch (error) {
    logAiError("generateTestPlan", error);
    return { ok: false, error: friendlyAiError(error) };
  }
}

export async function applyTestPlanAction(
  planId: string,
  approvedIndexes: number[],
): Promise<AiActionResult> {
  if (!planId) return { ok: false, error: "計画が指定されていません。" };
  const parsed = approvedIndexesSchema.safeParse(approvedIndexes);
  if (!parsed.success) {
    return { ok: false, error: "追加する項目の指定が正しくありません。" };
  }

  const user = await requireUser();
  const supabase = await createServerSupabaseClient();
  const result = await applyTestPlanFor({
    supabase,
    userId: user.id,
    planId,
    approvedIndexes: parsed.data,
  });

  if (!result.ok) {
    if (parsed.data.length === 0) {
      // Rejecting the whole plan is a successful decision, not an error.
      revalidateAiPaths();
      return { ok: true, message: result.message };
    }
    return { ok: false, error: result.message };
  }
  revalidateAiPaths();
  return { ok: true, message: result.message };
}

export type CalendarImageActionResult =
  | { ok: true; summary: string; items: CalendarImageItem[] }
  | { ok: false; error: string };

const IMAGE_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

/** 紙カレンダー画像を読み取る。登録はせず、確認用アイテムだけ返す。 */
export async function extractCalendarImageAction(
  formData: FormData,
): Promise<CalendarImageActionResult> {
  const file = formData.get("image");
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, error: "画像が選択されていません。" };
  }
  if (!IMAGE_MIME_TYPES.includes(file.type)) {
    return { ok: false, error: "JPEG・PNG・WebP形式の画像を選んでください。" };
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return { ok: false, error: "画像は8MB以下にしてください。" };
  }
  const user = await requireUser();
  const supabase = await createServerSupabaseClient();
  const settings = await getAiSettings(user.id);
  try {
    await enforceAiRateLimit(supabase, user.id, "schedule");
    const dataBase64 = Buffer.from(await file.arrayBuffer()).toString("base64");
    const result = await extractCalendarImageFor({
      image: { mimeType: file.type, dataBase64 },
      preferredProvider: settings.provider,
      model: settings.model,
    });
    await recordAiRequest(supabase, user.id, "schedule");
    if (result.items.length === 0) {
      return {
        ok: false,
        error:
          "画像から今後の予定を読み取れませんでした。日付が写るよう撮り直してみてください。",
      };
    }
    return { ok: true, summary: result.summary, items: result.items };
  } catch (error) {
    logAiError("extractCalendarImage", error);
    return { ok: false, error: friendlyAiError(error) };
  }
}

/** 確認済みの読み取り結果を一括登録する。 */
export async function importCalendarItemsAction(
  items: unknown,
): Promise<AiActionResult> {
  const parsed = calendarImageItemSchema.array().max(60).safeParse(items);
  if (!parsed.success || parsed.data.length === 0) {
    return { ok: false, error: "登録する予定がありません。" };
  }
  const user = await requireUser();
  const supabase = await createServerSupabaseClient();
  try {
    const { inserted } = await importCalendarItemsFor({
      supabase,
      userId: user.id,
      items: parsed.data,
    });
    if (inserted === 0) {
      return { ok: false, error: "登録できる予定がありませんでした。" };
    }
    revalidateAiPaths();
    return { ok: true, message: `${inserted}件の予定を登録しました` };
  } catch (error) {
    logAiError("importCalendarItems", error);
    return { ok: false, error: friendlyAiError(error) };
  }
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const index = (sorted.length - 1) * p;
  const lower = Math.floor(index);
  const upper = Math.ceil(index);
  if (lower === upper) return sorted[lower];
  return Math.round(
    sorted[lower] + (sorted[upper] - sorted[lower]) * (index - lower),
  );
}

export async function predictDurationAction(input: {
  subject: string;
  title: string;
  targetPages: number | null;
  targetQuestions: number | null;
}): Promise<DurationPrediction> {
  const parsed = durationPredictionInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      reason: firstZodError(parsed.error),
      sampleSize: 0,
    };
  }

  const user = await requireUser();
  const supabase = await createServerSupabaseClient();
  const since = dateRangeIso(
    addDaysToDateString(todayJst(), -120),
    todayJst(),
  ).startIso;

  const { data, error } = await supabase
    .from("study_tasks")
    .select("actual_minutes, target_pages, target_questions")
    .eq("user_id", user.id)
    .eq("subject", parsed.data.subject)
    .eq("is_completed", true)
    .gt("actual_minutes", 0)
    .gte("start_at", since)
    .limit(300);

  if (error) {
    return {
      ok: false,
      reason: "過去の実績を取得できませんでした。",
      sampleSize: 0,
    };
  }

  const samples = (data ?? []) as {
    actual_minutes: number;
    target_pages: number | null;
    target_questions: number | null;
  }[];

  if (samples.length < 3) {
    return {
      ok: false,
      reason: `学習データが不足しています。同科目の完了実績が${samples.length}件しかないため、3件以上になると予測できます。`,
      sampleSize: samples.length,
    };
  }

  const minutes = samples.map((sample) => sample.actual_minutes).sort((a, b) => a - b);
  const median = percentile(minutes, 0.5);
  const p25 = percentile(minutes, 0.25);
  const p75 = percentile(minutes, 0.75);

  let estimate = median;
  let basis = `同科目（${parsed.data.subject}）の完了実績${samples.length}件の中央値 ${median}分`;

  if (parsed.data.targetPages && parsed.data.targetPages > 0) {
    const perPage = samples
      .filter((sample) => (sample.target_pages ?? 0) > 0)
      .map((sample) => sample.actual_minutes / (sample.target_pages as number))
      .sort((a, b) => a - b);
    if (perPage.length >= 2) {
      const pageEstimate = Math.round(
        percentile(perPage, 0.5) * parsed.data.targetPages,
      );
      estimate = Math.round((median + pageEstimate) / 2);
      basis = `同科目の実績${samples.length}件（中央値 ${median}分）と、1ページあたりの実績から ${parsed.data.targetPages}ページを考慮`;
    }
  }

  const clamped = Math.min(600, Math.max(5, estimate));
  const spread = Math.max(5, Math.round(clamped * 0.15));
  const minMinutes = Math.max(5, Math.min(p25, clamped - spread));
  const maxMinutes = Math.min(600, Math.max(clamped + spread, p75));

  return {
    ok: true,
    minutes: clamped,
    minMinutes,
    maxMinutes,
    sampleSize: samples.length,
    basis,
    confidence:
      samples.length >= 8 ? "high" : samples.length >= 5 ? "medium" : "low",
  };
}
