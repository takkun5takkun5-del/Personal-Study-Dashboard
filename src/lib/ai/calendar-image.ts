import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  addDaysToDateString,
  isValidDateString,
  jstDateTimeToUtc,
  todayJst,
} from "@/lib/date";
import { generateJsonWithRetry } from "./json";
import { modelOverrideFor, resolveProviderForFeature } from "./provider";
import {
  AiError,
  calendarImageResponseSchema,
  type CalendarImageItem,
} from "./shared";

const MAX_DAYS_AHEAD = 120;

/** 読み取り結果のうち、登録可能なものだけを残す（過去日・範囲外を除外）。 */
export function filterImportableItems(
  items: CalendarImageItem[],
  today: string,
): CalendarImageItem[] {
  const latest = addDaysToDateString(today, MAX_DAYS_AHEAD);
  return items.filter(
    (item) =>
      isValidDateString(item.date) && item.date >= today && item.date <= latest,
  );
}

export async function extractCalendarImageFor(options: {
  image: { mimeType: string; dataBase64: string };
  preferredProvider?: string | null;
  model?: string | null;
}): Promise<{ summary: string; items: CalendarImageItem[] }> {
  const provider = resolveProviderForFeature("image", options.preferredProvider);
  if (!provider) {
    throw new AiError(
      "missing_key",
      "画像の読み取りにはGeminiのAPIキーが必要です。GEMINI_API_KEYを登録してください。",
    );
  }
  const today = todayJst();
  const { data } = await generateJsonWithRetry(
    provider,
    {
      system: `あなたは紙のカレンダーや予定表の画像を読み取るアシスタントです。画像に書かれた予定をJSONで返してください。
- 返すのは次のJSONのみ: {"summary":"読み取り結果の要約","items":[...]}
- itemsの各要素: {"date":"YYYY-MM-DD","title":"予定名","subject":"数学|英語|国語|理科|社会|その他","startTime":"HH:mm"またはnull,"minutes":45,"taskType":"通常課題|テスト|提出期限","priority":"高|中|低"}
- 年が書かれていない場合は、今日（${today}）以降で最も近いその月日として解釈する。
- 時刻が読めない場合は startTime を null にする。時間の長さが不明なら minutes は45。
- テスト・試験は taskType="テスト"、提出・締切は "提出期限"。
- 画像にない予定を創作しない。読めない文字は推測で埋めず、その予定は省略する。
- 個人名・住所などの個人情報は title に含めない。`,
      messages: [
        {
          role: "user",
          content: `今日は${today}です。この画像の予定を読み取ってください。`,
        },
      ],
      image: options.image,
      json: true,
      temperature: 0.1,
      maxTokens: 3000,
      model: modelOverrideFor(
        provider.id,
        options.preferredProvider,
        options.model,
      ),
    },
    calendarImageResponseSchema,
  );
  return {
    summary: data.summary,
    items: filterImportableItems(data.items, today),
  };
}

/** 確認済みアイテムを一括登録する。呼び出し側でユーザーの確認を必須とする。 */
export async function importCalendarItemsFor(options: {
  supabase: SupabaseClient;
  userId: string;
  items: CalendarImageItem[];
}): Promise<{ inserted: number }> {
  const items = filterImportableItems(options.items, todayJst()).slice(0, 60);
  if (items.length === 0) return { inserted: 0 };
  const rows = items.map((item) => {
    const hasStartTime = Boolean(item.startTime);
    const start = jstDateTimeToUtc(item.date, item.startTime ?? "00:00");
    const end = new Date(start.getTime() + item.minutes * 60_000);
    return {
      user_id: options.userId,
      title: item.title.slice(0, 100),
      subject: item.subject,
      start_at: start.toISOString(),
      end_at: end.toISOString(),
      planned_minutes: item.minutes,
      has_start_time: hasStartTime,
      priority: item.priority,
      task_type: item.taskType,
      memo: "紙カレンダー画像から取り込み",
    };
  });
  const { error } = await options.supabase.from("study_tasks").insert(rows);
  if (error) {
    console.error("[importCalendarItemsFor]", error.code ?? "unknown");
    throw new AiError("server", "タスクの登録に失敗しました。");
  }
  return { inserted: rows.length };
}
