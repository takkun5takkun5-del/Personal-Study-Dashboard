/**
 * プロンプトのトークン予算管理。
 *
 * Groq無料枠は TPM 8,000（入力+出力）しかなく、学習データのJSONを
 * そのまま詰めると1回のリクエストで上限を超えて429になる。
 * 送信前に概算トークンで予算内に収めるための純粋関数群。
 */

import type { ContextTask } from "./context";
import type { ReversePlan } from "./reverse-planner";

/** Groq無料枠のTPM（tokens per minute）。2026-11-25時点の公開値 */
export const GROQ_FREE_TPM = 8_000;

/**
 * 概算トークン数。ASCIIは約3.5文字/トークン、日本語など非ASCIIは
 * 約1文字/トークンとして保守的に見積もる。
 */
export function estimateTokens(text: string): number {
  let ascii = 0;
  let nonAscii = 0;
  for (const char of text) {
    if (char.charCodeAt(0) < 128) ascii += 1;
    else nonAscii += 1;
  }
  return Math.ceil(ascii / 3.5 + nonAscii);
}

/**
 * プロバイダーごとの入力トークン予算。
 * Groq無料枠では「入力 + maxTokens + 余白」がTPMを超えないようにする。
 */
export function inputBudgetForProvider(
  providerId: string,
  maxTokens: number,
): number {
  if (providerId === "groq") {
    return Math.max(1_500, GROQ_FREE_TPM - maxTokens - 400);
  }
  return 60_000;
}

const jstTimeFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Tokyo",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

/** ISO日時をJSTの "HH:mm" にする */
export function jstTimeOfIso(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : jstTimeFormatter.format(date);
}

export type CompactTask = {
  title: string;
  subject: string;
  date: string;
  start: string;
  end: string;
  minutes: number;
  done: boolean;
};

/**
 * プランナーのプロンプト用にタスクを圧縮する。
 * 時刻の重なり判定に必要な情報だけを残し、UUIDやISO日時を落とす。
 */
export function compactTask(task: ContextTask): CompactTask {
  return {
    title: task.title,
    subject: task.subject,
    date: task.date,
    start: task.hasStartTime ? jstTimeOfIso(task.start) : "時間未設定",
    end: task.hasStartTime ? jstTimeOfIso(task.end) : "",
    minutes: task.plannedMinutes,
    done: task.completed,
  };
}

/** 予算（トークン）に収まる範囲で先頭から項目を取る */
export function takeWithinBudget<T>(
  items: T[],
  budgetTokens: number,
  serialize: (item: T) => string,
): T[] {
  const taken: T[] = [];
  let used = 0;
  for (const item of items) {
    const cost = estimateTokens(serialize(item)) + 1;
    if (used + cost > budgetTokens) break;
    taken.push(item);
    used += cost;
  }
  return taken;
}

/**
 * 逆算プランをプロンプト用に要約する。
 * 日数が多い場合は先頭21日分と週ごとの合計だけを渡す
 * （itemsの上限60件に対して全日分は不要で、トークンを圧迫するため）。
 */
export function summarizeReverseForPrompt(reverse: ReversePlan): unknown {
  if (reverse.days.length <= 31) return reverse;
  const weeklyMinutes: number[] = [];
  for (let i = 0; i < reverse.days.length; i += 7) {
    weeklyMinutes.push(
      reverse.days
        .slice(i, i + 7)
        .reduce((sum, day) => sum + day.minutes, 0),
    );
  }
  return {
    ...reverse,
    days: reverse.days.slice(0, 21),
    omittedDays: reverse.days.length - 21,
    weeklyMinutes,
  };
}
