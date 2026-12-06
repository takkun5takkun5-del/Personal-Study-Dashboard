"use client";

import { useOptimistic, useTransition } from "react";
import { Check } from "lucide-react";
import { toast } from "sonner";
import { setTaskCompletion } from "@/lib/actions/tasks";
import { cn } from "@/lib/utils";

export function TaskCompletionToggle({
  taskId,
  isCompleted,
  className,
  label,
}: {
  taskId: string;
  isCompleted: boolean;
  className?: string;
  label?: string;
}) {
  const [optimisticCompleted, setOptimisticCompleted] =
    useOptimistic(isCompleted);
  const [isPending, startTransition] = useTransition();

  function toggle() {
    const next = !optimisticCompleted;
    startTransition(async () => {
      setOptimisticCompleted(next);
      const result = await setTaskCompletion(taskId, next);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(result.message ?? "更新しました");
    });
  }

  return (
    <button
      type="button"
      onClick={(event) => {
        event.stopPropagation();
        toggle();
      }}
      disabled={isPending}
      aria-label={label ?? (optimisticCompleted ? "未完了に戻す" : "完了にする")}
      aria-pressed={optimisticCompleted}
      className={cn(
        "inline-flex size-6 shrink-0 items-center justify-center rounded-full border transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 disabled:opacity-60",
        optimisticCompleted
          ? "border-emerald-500 bg-emerald-500 text-white shadow-sm shadow-emerald-500/20"
          : "border-slate-300 bg-white text-transparent hover:border-emerald-400 hover:text-emerald-400 dark:border-slate-600 dark:bg-slate-900",
        className,
      )}
    >
      <Check className="size-3.5" strokeWidth={3} />
    </button>
  );
}
