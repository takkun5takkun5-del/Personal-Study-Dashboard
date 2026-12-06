import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** 90 -> "1時間30分", 45 -> "45分", 0 -> "0分" */
export function formatMinutes(total: number | null | undefined): string {
  const value = Math.max(0, Math.round(total ?? 0));
  if (value === 0) return "0分";
  const hours = Math.floor(value / 60);
  const minutes = value % 60;
  if (hours === 0) return `${minutes}分`;
  if (minutes === 0) return `${hours}時間`;
  return `${hours}時間${minutes}分`;
}

/** Compact form used in dense charts and labels: 90 -> "1h30m" */
export function formatMinutesCompact(total: number | null | undefined): string {
  const value = Math.max(0, Math.round(total ?? 0));
  if (value === 0) return "0m";
  const hours = Math.floor(value / 60);
  const minutes = value % 60;
  if (hours === 0) return `${minutes}m`;
  if (minutes === 0) return `${hours}h`;
  return `${hours}h${minutes}m`;
}

/** 25 -> "+25分", -5 -> "-5分", 0 -> "±0分" */
export function formatDiff(minutes: number | null | undefined): string {
  const value = Math.round(minutes ?? 0);
  if (value === 0) return "±0分";
  return `${value > 0 ? "+" : "-"}${formatMinutes(Math.abs(value))}`;
}

export function formatPercent(
  value: number | null | undefined,
  fractionDigits = 0,
): string {
  if (value == null || Number.isNaN(value)) return "—";
  return `${value.toFixed(fractionDigits)}%`;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function percentage(part: number, total: number): number {
  if (!total) return 0;
  return Math.round((part / total) * 100);
}

export function safeParseInt(value: string): number | null {
  if (value.trim() === "") return null;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return null;
  return Math.round(parsed);
}

export function getErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return "予期しないエラーが発生しました。";
}

export function truncate(value: string, length: number): string {
  if (value.length <= length) return value;
  return `${value.slice(0, length)}…`;
}
