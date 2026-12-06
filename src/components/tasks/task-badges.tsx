import {
  BookOpen,
  CalendarClock,
  CheckCircle2,
  CircleDashed,
  Flag,
} from "lucide-react";
import {
  PRIORITY_META,
  SUBJECT_META,
  TASK_TYPE_META,
} from "@/lib/constants";
import type { Priority, Subject, TaskType } from "@/lib/types";
import { cn } from "@/lib/utils";

export function SubjectBadge({
  subject,
  className,
  showDot = true,
}: {
  subject: Subject;
  className?: string;
  showDot?: boolean;
}) {
  const meta = SUBJECT_META[subject];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium leading-5",
        meta.chip,
        className,
      )}
    >
      {showDot ? <span className={cn("size-1.5 rounded-full", meta.solid)} /> : null}
      {subject}
    </span>
  );
}

export function PriorityBadge({
  priority,
  className,
}: {
  priority: Priority;
  className?: string;
}) {
  const meta = PRIORITY_META[priority];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium leading-5",
        meta.chip,
        className,
      )}
    >
      <span className={cn("size-1.5 rounded-full", meta.dot)} />
      優先度 {priority}
    </span>
  );
}

export function TaskTypeBadge({
  taskType,
  className,
}: {
  taskType: TaskType;
  className?: string;
}) {
  const meta = TASK_TYPE_META[taskType];
  const Icon =
    meta.icon === "flag"
      ? Flag
      : meta.icon === "clock"
        ? CalendarClock
        : BookOpen;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium leading-5",
        meta.chip,
        className,
      )}
    >
      <Icon className="size-3" />
      {taskType}
    </span>
  );
}

export function CompletionBadge({
  isCompleted,
  className,
}: {
  isCompleted: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium leading-5",
        isCompleted
          ? "border-emerald-200/70 bg-emerald-50 text-emerald-700 dark:border-emerald-400/20 dark:bg-emerald-400/10 dark:text-emerald-300"
          : "border-slate-200/80 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300",
        className,
      )}
    >
      {isCompleted ? (
        <CheckCircle2 className="size-3" />
      ) : (
        <CircleDashed className="size-3" />
      )}
      {isCompleted ? "完了" : "未完了"}
    </span>
  );
}
