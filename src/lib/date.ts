import {
  addDays,
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  parseISO,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import { ja } from "date-fns/locale";
import { formatInTimeZone, fromZonedTime } from "date-fns-tz";

export const TIME_ZONE = "Asia/Tokyo";
export const WEEKDAY_LABELS = ["日", "月", "火", "水", "木", "金", "土"] as const;

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function todayJst(): string {
  return formatInTimeZone(new Date(), TIME_ZONE, "yyyy-MM-dd");
}

export function nowJstIso(): string {
  return new Date().toISOString();
}

export function isValidDateString(value: unknown): value is string {
  if (typeof value !== "string" || !DATE_PATTERN.test(value)) return false;
  const date = parseISO(value);
  return !Number.isNaN(date.getTime()) && format(date, "yyyy-MM-dd") === value;
}

export function normalizeDateParam(
  value: string | string[] | undefined,
  fallback = todayJst(),
): string {
  if (typeof value === "string" && isValidDateString(value)) return value;
  return fallback;
}

/** Format a DB timestamp (ISO) in Asia/Tokyo. */
export function formatJst(iso: string, pattern: string): string {
  return formatInTimeZone(iso, TIME_ZONE, pattern, { locale: ja });
}

/** Format a plain date string (yyyy-MM-dd) without timezone shifts. */
export function formatDate(dateStr: string, pattern: string): string {
  return format(parseISO(dateStr), pattern, { locale: ja });
}

export function formatDateJa(dateStr: string): string {
  return formatDate(dateStr, "M月d日（E）");
}

export function formatDateWithYearJa(dateStr: string): string {
  return formatDate(dateStr, "yyyy年M月d日（E）");
}

export function formatMonthJa(dateStr: string): string {
  return formatDate(dateStr, "yyyy年M月");
}

export function formatWeekRangeJa(dateStr: string): string {
  const start = startOfWeekDate(dateStr);
  const end = addDaysToDateString(start, 6);
  const startLabel = formatDate(start, "M月d日");
  const endLabel =
    start.slice(0, 4) === end.slice(0, 4)
      ? formatDate(end, "M月d日")
      : formatDate(end, "yyyy年M月d日");
  return `${startLabel} – ${endLabel}`;
}

export function formatDateTimeJa(iso: string): string {
  return formatJst(iso, "M月d日（E） HH:mm");
}

export function weekdayLabel(dateStr: string): string {
  return WEEKDAY_LABELS[parseISO(dateStr).getDay()];
}

export function jstDateOf(iso: string): string {
  return formatInTimeZone(iso, TIME_ZONE, "yyyy-MM-dd");
}

export function jstTimeOf(iso: string): string {
  return formatInTimeZone(iso, TIME_ZONE, "HH:mm");
}

export function jstDateTimeToUtc(dateStr: string, time: string): Date {
  const normalizedTime = time.length === 5 ? `${time}:00` : time;
  return fromZonedTime(`${dateStr}T${normalizedTime}`, TIME_ZONE);
}

export function jstDayRange(dateStr: string): {
  start: Date;
  end: Date;
  startIso: string;
  endIso: string;
} {
  const start = jstDateTimeToUtc(dateStr, "00:00");
  const nextDate = addDaysToDateString(dateStr, 1);
  const end = jstDateTimeToUtc(nextDate, "00:00");
  return {
    start,
    end,
    startIso: start.toISOString(),
    endIso: end.toISOString(),
  };
}

export function addDaysToDateString(dateStr: string, days: number): string {
  return format(addDays(parseISO(dateStr), days), "yyyy-MM-dd");
}

export function addMonthsToDateString(dateStr: string, months: number): string {
  return format(addMonths(parseISO(dateStr), months), "yyyy-MM-dd");
}

export function startOfWeekDate(dateStr: string): string {
  return format(
    startOfWeek(parseISO(dateStr), { weekStartsOn: 0 }),
    "yyyy-MM-dd",
  );
}

export function endOfWeekDate(dateStr: string): string {
  return format(endOfWeek(parseISO(dateStr), { weekStartsOn: 0 }), "yyyy-MM-dd");
}

export function getWeekDays(dateStr: string): string[] {
  const start = startOfWeek(parseISO(dateStr), { weekStartsOn: 0 });
  const end = endOfWeek(parseISO(dateStr), { weekStartsOn: 0 });
  return eachDayOfInterval({ start, end }).map((date) =>
    format(date, "yyyy-MM-dd"),
  );
}

export function getMonthGrid(dateStr: string): {
  days: string[];
  start: string;
  endExclusive: string;
} {
  const base = parseISO(dateStr);
  const start = startOfWeek(startOfMonth(base), { weekStartsOn: 0 });
  const end = endOfWeek(endOfMonth(base), { weekStartsOn: 0 });
  const days = eachDayOfInterval({ start, end }).map((date) =>
    format(date, "yyyy-MM-dd"),
  );
  return {
    days,
    start: format(start, "yyyy-MM-dd"),
    endExclusive: format(addDays(end, 1), "yyyy-MM-dd"),
  };
}

export function getMonthRange(dateStr: string): {
  start: string;
  endExclusive: string;
} {
  const base = parseISO(dateStr);
  return {
    start: format(startOfMonth(base), "yyyy-MM-dd"),
    endExclusive: format(addDays(endOfMonth(base), 1), "yyyy-MM-dd"),
  };
}

export function isToday(dateStr: string): boolean {
  return dateStr === todayJst();
}

export function isFutureDate(dateStr: string): boolean {
  return dateStr > todayJst();
}

export function isPastDate(dateStr: string): boolean {
  return dateStr < todayJst();
}

export function relativeDateLabel(dateStr: string): string {
  const today = todayJst();
  if (dateStr === today) return "今日";
  if (dateStr === addDaysToDateString(today, 1)) return "明日";
  if (dateStr === addDaysToDateString(today, -1)) return "昨日";
  return formatDateJa(dateStr);
}

export function timeStringToMinutes(time: string): number {
  const [hours, minutes] = time.split(":").map(Number);
  return (hours || 0) * 60 + (minutes || 0);
}

export function minutesToTimeString(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMinutes)));
  const hours = Math.floor(clamped / 60);
  const minutes = clamped % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

export function snapMinutes(totalMinutes: number, step = 15): number {
  return Math.round(totalMinutes / step) * step;
}

export function nowMinutesJst(): number {
  const [hours, minutes] = formatInTimeZone(
    new Date(),
    TIME_ZONE,
    "HH:mm",
  ).split(":");
  return Number(hours) * 60 + Number(minutes);
}

export function minutesBetween(startIso: string, endIso: string): number {
  const diff = new Date(endIso).getTime() - new Date(startIso).getTime();
  return Math.max(0, Math.round(diff / 60000));
}

export function dateRangeIso(startDate: string, endExclusiveDate: string) {
  return {
    startIso: jstDateTimeToUtc(startDate, "00:00").toISOString(),
    endIso: jstDateTimeToUtc(endExclusiveDate, "00:00").toISOString(),
  };
}

export function daysFromToday(offset: number): string {
  return addDaysToDateString(todayJst(), offset);
}

export function lastNDates(n: number, endDate = todayJst()): string[] {
  return Array.from({ length: n }, (_, index) =>
    addDaysToDateString(endDate, index - (n - 1)),
  );
}
