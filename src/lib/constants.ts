import type {
  Priority,
  Subject,
  TaskType,
} from "@/lib/types";

type SubjectMeta = {
  /** Solid background used for dots and chart accents. */
  solid: string;
  /** Soft chip used in calendars and lists. */
  chip: string;
  /** Text color used for emphasis. */
  text: string;
  /** Hex value used by Recharts. */
  chart: string;
  /** Soft background for larger surfaces. */
  soft: string;
};

export const SUBJECT_META: Record<Subject, SubjectMeta> = {
  数学: {
    solid: "bg-blue-500",
    chip: "border-blue-200/70 bg-blue-50 text-blue-700 dark:border-blue-400/20 dark:bg-blue-400/10 dark:text-blue-300",
    text: "text-blue-600 dark:text-blue-400",
    chart: "#3b82f6",
    soft: "bg-blue-500/10",
  },
  英語: {
    solid: "bg-violet-500",
    chip: "border-violet-200/70 bg-violet-50 text-violet-700 dark:border-violet-400/20 dark:bg-violet-400/10 dark:text-violet-300",
    text: "text-violet-600 dark:text-violet-400",
    chart: "#8b5cf6",
    soft: "bg-violet-500/10",
  },
  国語: {
    solid: "bg-rose-500",
    chip: "border-rose-200/70 bg-rose-50 text-rose-700 dark:border-rose-400/20 dark:bg-rose-400/10 dark:text-rose-300",
    text: "text-rose-600 dark:text-rose-400",
    chart: "#f43f5e",
    soft: "bg-rose-500/10",
  },
  理科: {
    solid: "bg-emerald-500",
    chip: "border-emerald-200/70 bg-emerald-50 text-emerald-700 dark:border-emerald-400/20 dark:bg-emerald-400/10 dark:text-emerald-300",
    text: "text-emerald-600 dark:text-emerald-400",
    chart: "#10b981",
    soft: "bg-emerald-500/10",
  },
  社会: {
    solid: "bg-amber-500",
    chip: "border-amber-200/70 bg-amber-50 text-amber-800 dark:border-amber-400/20 dark:bg-amber-400/10 dark:text-amber-300",
    text: "text-amber-600 dark:text-amber-400",
    chart: "#f59e0b",
    soft: "bg-amber-500/10",
  },
  その他: {
    solid: "bg-slate-500",
    chip: "border-slate-200/80 bg-slate-100 text-slate-700 dark:border-slate-400/20 dark:bg-slate-400/10 dark:text-slate-300",
    text: "text-slate-600 dark:text-slate-400",
    chart: "#64748b",
    soft: "bg-slate-500/10",
  },
};

export const PRIORITY_META: Record<
  Priority,
  { chip: string; dot: string; label: string }
> = {
  高: {
    chip: "border-rose-200/70 bg-rose-50 text-rose-700 dark:border-rose-400/20 dark:bg-rose-400/10 dark:text-rose-300",
    dot: "bg-rose-500",
    label: "優先度 高",
  },
  中: {
    chip: "border-amber-200/70 bg-amber-50 text-amber-800 dark:border-amber-400/20 dark:bg-amber-400/10 dark:text-amber-300",
    dot: "bg-amber-500",
    label: "優先度 中",
  },
  低: {
    chip: "border-slate-200/80 bg-slate-100 text-slate-600 dark:border-slate-400/20 dark:bg-slate-400/10 dark:text-slate-300",
    dot: "bg-slate-400",
    label: "優先度 低",
  },
};

export const TASK_TYPE_META: Record<
  TaskType,
  { chip: string; icon: "book" | "flag" | "clock"; label: string }
> = {
  通常課題: {
    chip: "border-slate-200/80 bg-slate-100 text-slate-600 dark:border-slate-400/20 dark:bg-slate-400/10 dark:text-slate-300",
    icon: "book",
    label: "通常課題",
  },
  テスト: {
    chip: "border-rose-200/70 bg-rose-50 text-rose-700 dark:border-rose-400/20 dark:bg-rose-400/10 dark:text-rose-300",
    icon: "flag",
    label: "テスト",
  },
  提出期限: {
    chip: "border-amber-200/70 bg-amber-50 text-amber-800 dark:border-amber-400/20 dark:bg-amber-400/10 dark:text-amber-300",
    icon: "clock",
    label: "提出期限",
  },
};

export const NAV_ITEMS = [
  { href: "/dashboard", label: "ダッシュボード", icon: "dashboard" },
  { href: "/focus", label: "集中タイマー", icon: "focus" },
  { href: "/ai-assistant", label: "AI学習パートナー", icon: "sparkles" },
  { href: "/calendar", label: "カレンダー", icon: "calendar" },
  { href: "/tasks", label: "タスク一覧", icon: "tasks" },
  { href: "/analytics", label: "学習分析", icon: "analytics" },
  { href: "/review", label: "日次振り返り", icon: "review" },
  { href: "/settings", label: "設定", icon: "settings" },
] as const;
