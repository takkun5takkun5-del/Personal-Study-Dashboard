"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  Columns3,
  Loader2,
  Plus,
  Rows3,
  Sun,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { MonthView } from "@/components/calendar/month-view";
import { WeekView } from "@/components/calendar/week-view";
import { DayView } from "@/components/calendar/day-view";
import { TaskDialog } from "@/components/tasks/task-dialog";
import { moveTask } from "@/lib/actions/tasks";
import {
  addDaysToDateString,
  addMonthsToDateString,
  formatDateWithYearJa,
  formatMonthJa,
  formatWeekRangeJa,
} from "@/lib/date";
import {
  CALENDAR_VIEWS,
  type CalendarView,
  type StudyTask,
} from "@/lib/types";
import { cn } from "@/lib/utils";

const VIEW_META: Record<
  CalendarView,
  { label: string; icon: typeof Rows3 }
> = {
  month: { label: "月間", icon: Rows3 },
  week: { label: "週間", icon: Columns3 },
  day: { label: "今日", icon: Sun },
};

type DialogState = {
  task: StudyTask | null;
  date?: string;
  startTime?: string;
};

export function CalendarClient({
  initialView,
  initialDate,
  tasks,
  today,
}: {
  initialView: CalendarView;
  initialDate: string;
  tasks: StudyTask[];
  today: string;
}) {
  const router = useRouter();
  const [view, setView] = useState<CalendarView>(initialView);
  const [date, setDate] = useState(initialDate);
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [isPending, startTransition] = useTransition();

  function navigate(nextView: CalendarView, nextDate: string) {
    setView(nextView);
    setDate(nextDate);
    startTransition(() => {
      router.replace(`/calendar?view=${nextView}&date=${nextDate}`, {
        scroll: false,
      });
    });
  }

  function shift(direction: -1 | 1) {
    if (view === "month") {
      navigate(view, addMonthsToDateString(date, direction));
    } else if (view === "week") {
      navigate(view, addDaysToDateString(date, direction * 7));
    } else {
      navigate(view, addDaysToDateString(date, direction));
    }
  }

  const dateLabel =
    view === "month"
      ? formatMonthJa(date)
      : view === "week"
        ? formatWeekRangeJa(date)
        : formatDateWithYearJa(date);

  function openCreate(createDate: string, startTime?: string) {
    setDialog({ task: null, date: createDate, startTime });
  }

  async function handleMove(id: string, targetDate: string, startTime?: string) {
    const result = await moveTask(id, targetDate, startTime);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(result.message ?? "予定を移動しました");
    router.refresh();
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Calendar"
        title="カレンダー"
        description="学習予定を月・週・今日の表示で確認し、ドラッグ＆ドロップで調整できます。"
        actions={
          <Button onClick={() => openCreate(view === "day" ? date : date)}>
            <Plus className="size-4" />
            予定を追加
          </Button>
        }
      />

      <div className="flex flex-col gap-2 rounded-2xl border border-slate-200/80 bg-white p-2 shadow-sm shadow-slate-900/[0.03] dark:border-slate-800 dark:bg-slate-900/70 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-1.5">
          <Button
            type="button"
            variant="secondary"
            size="icon-sm"
            onClick={() => shift(-1)}
            aria-label="前へ"
          >
            <ChevronLeft className="size-4" />
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="icon-sm"
            onClick={() => shift(1)}
            aria-label="次へ"
          >
            <ChevronRight className="size-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => navigate(view, today)}
          >
            今日へ
          </Button>
          <div className="ml-1 flex min-w-0 items-center gap-2">
            <span className="truncate text-sm font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              {dateLabel}
            </span>
            {isPending ? (
              <Loader2 className="size-3.5 animate-spin text-indigo-500" />
            ) : null}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800/70">
          {CALENDAR_VIEWS.map((calendarView) => {
            const meta = VIEW_META[calendarView];
            const Icon = meta.icon;
            const active = view === calendarView;
            return (
              <button
                key={calendarView}
                type="button"
                onClick={() => navigate(calendarView, date)}
                aria-pressed={active}
                className={cn(
                  "inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition",
                  active
                    ? "bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-white"
                    : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200",
                )}
              >
                <Icon className="size-3.5" />
                {meta.label}
              </button>
            );
          })}
        </div>
      </div>

      <div
        className={cn(
          "transition-opacity duration-200",
          isPending && "opacity-60",
        )}
      >
        {view === "month" ? (
          <MonthView
            date={date}
            tasks={tasks}
            today={today}
            onOpenTask={(task) => setDialog({ task })}
            onCreate={(createDate) => openCreate(createDate)}
            onOpenDay={(day) => navigate("day", day)}
            onMoveTask={(id, day) => handleMove(id, day)}
          />
        ) : view === "week" ? (
          <WeekView
            date={date}
            tasks={tasks}
            today={today}
            onOpenTask={(task) => setDialog({ task })}
            onCreate={(createDate, startTime) => openCreate(createDate, startTime)}
            onOpenDay={(day) => navigate("day", day)}
            onMoveTask={handleMove}
          />
        ) : (
          <DayView
            date={date}
            tasks={tasks}
            today={today}
            onOpenTask={(task) => setDialog({ task })}
            onCreate={(createDate) => openCreate(createDate)}
          />
        )}
      </div>

      <TaskDialog
        open={dialog !== null}
        onClose={() => setDialog(null)}
        task={dialog?.task ?? null}
        initialDate={dialog?.date}
        initialStartTime={dialog?.startTime}
      />
    </div>
  );
}
