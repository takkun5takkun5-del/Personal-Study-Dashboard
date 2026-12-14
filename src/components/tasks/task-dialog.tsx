"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  CalendarClock,
  Check,
  Flag,
  Copy,
  Repeat2,
  Target,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import {
  FieldError,
  FieldHint,
  Input,
  Label,
  Textarea,
} from "@/components/ui/form";
import { TaskFocusControl } from "@/components/tasks/task-focus-control";
import { DurationPrediction } from "@/components/tasks/duration-prediction";
import {
  CompletionBadge,
  PriorityBadge,
  SubjectBadge,
  TaskTypeBadge,
} from "@/components/tasks/task-badges";
import { createTask, deleteTask, updateTask } from "@/lib/actions/tasks";
import { PRIORITY_META, SUBJECT_META, TASK_TYPE_META } from "@/lib/constants";
import {
  addDaysToDateString,
  formatDateWithYearJa,
  isValidDateString,
  jstDateOf,
  jstTimeOf,
  minutesToTimeString,
  timeStringToMinutes,
  todayJst,
} from "@/lib/date";
import {
  PRIORITIES,
  SUBJECTS,
  TASK_TYPES,
  type Priority,
  type StudyTask,
  type Subject,
  type TaskType,
} from "@/lib/types";
import { cn, formatDiff, formatMinutes, safeParseInt } from "@/lib/utils";
import { taskTargetLabel, taskTimeRangeLabel } from "@/lib/task-display";
import { taskInputSchema } from "@/lib/validation";

type FormState = {
  title: string;
  subject: Subject;
  date: string;
  startTime: string;
  targetMinutes: string;
  priority: Priority;
  taskType: TaskType;
  targetPages: string;
  targetQuestions: string;
  memo: string;
  actualMinutes: string;
  isCompleted: boolean;
};

const TYPE_ICONS = {
  book: BookOpen,
  flag: Flag,
  clock: CalendarClock,
} as const;

function buildInitialForm(
  task: StudyTask | null | undefined,
  initialDate?: string,
  initialStartTime?: string,
): FormState {
  if (task) {
    return {
      title: task.title,
      subject: task.subject,
      date: jstDateOf(task.start_at),
      startTime:
        task.has_start_time === false ? "" : jstTimeOf(task.start_at),
      targetMinutes:
        task.planned_minutes > 0 ? String(task.planned_minutes) : "",
      priority: task.priority,
      taskType: task.task_type,
      targetPages: task.target_pages == null ? "" : String(task.target_pages),
      targetQuestions:
        task.target_questions == null ? "" : String(task.target_questions),
      memo: task.memo ?? "",
      actualMinutes: String(task.actual_minutes),
      isCompleted: task.is_completed,
    };
  }

  return {
    title: "",
    subject: "数学",
    date: initialDate ?? todayJst(),
    // 開始時刻と目標時間は任意。空のままでもタスクを作成できる。
    startTime: initialStartTime ?? "",
    targetMinutes: "",
    priority: "中",
    taskType: "通常課題",
    targetPages: "",
    targetQuestions: "",
    memo: "",
    actualMinutes: "0",
    isCompleted: false,
  };
}

type TaskDialogProps = {
  open: boolean;
  onClose: () => void;
  task?: StudyTask | null;
  initialDate?: string;
  initialStartTime?: string;
};

export function TaskDialog(props: TaskDialogProps) {
  if (!props.open) return null;

  const key = `${props.task?.id ?? "new"}:${props.initialDate ?? ""}:${props.initialStartTime ?? ""}`;
  return <TaskDialogContent key={key} {...props} />;
}

function TaskDialogContent({
  open,
  onClose,
  task = null,
  initialDate,
  initialStartTime,
}: TaskDialogProps) {
  const router = useRouter();
  const [form, setForm] = useState<FormState>(() =>
    buildInitialForm(task, initialDate, initialStartTime),
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [isDuplicate, setIsDuplicate] = useState(false);

  const plannedMinutes = useMemo(
    () => Math.max(0, safeParseInt(form.targetMinutes) ?? 0),
    [form.targetMinutes],
  );

  const estimatedEnd = useMemo(() => {
    if (!form.startTime || plannedMinutes <= 0) return null;
    return minutesToTimeString(
      Math.min(
        23 * 60 + 59,
        timeStringToMinutes(form.startTime) + plannedMinutes,
      ),
    );
  }, [form.startTime, plannedMinutes]);

  const actualMinutes = safeParseInt(form.actualMinutes) ?? 0;
  const diffMinutes = actualMinutes - plannedMinutes;
  const isEdit = Boolean(task) && !isDuplicate;

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((previous) => ({ ...previous, [key]: value }));
    setErrors((previous) => {
      if (!previous[key]) return previous;
      const next = { ...previous };
      delete next[key as string];
      return next;
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrors({});

    const targetPages =
      form.targetPages.trim() === "" ? null : safeParseInt(form.targetPages);
    const targetQuestions =
      form.targetQuestions.trim() === ""
        ? null
        : safeParseInt(form.targetQuestions);

    if (form.targetPages.trim() !== "" && targetPages === null) {
      setErrors({ targetPages: "ページ数は整数で入力してください" });
      return;
    }
    if (form.targetQuestions.trim() !== "" && targetQuestions === null) {
      setErrors({ targetQuestions: "問題数は整数で入力してください" });
      return;
    }

    const targetMinutes =
      form.targetMinutes.trim() === ""
        ? null
        : safeParseInt(form.targetMinutes);
    if (
      form.targetMinutes.trim() !== "" &&
      (targetMinutes === null || targetMinutes < 0 || targetMinutes > 1440)
    ) {
      setErrors({
        targetMinutes: "目標時間は0〜1440分（24時間）で入力してください",
      });
      return;
    }

    const input = {
      title: form.title,
      subject: form.subject,
      date: form.date,
      startTime: form.startTime.trim() === "" ? null : form.startTime,
      targetMinutes,
      priority: form.priority,
      taskType: form.taskType,
      targetPages,
      targetQuestions,
      memo: form.memo,
    };

    const parsed = taskInputSchema.safeParse(input);
    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "form");
        if (!nextErrors[key]) nextErrors[key] = issue.message;
      }
      setErrors(nextErrors);
      return;
    }

    setSaving(true);
    try {
      const result = task && !isDuplicate
        ? await updateTask({
            ...parsed.data,
            id: task.id,
            isCompleted: form.isCompleted,
            actualMinutes: Math.max(0, actualMinutes),
          })
        : await createTask(parsed.data);

      if (!result.ok) {
        toast.error(result.error);
        return;
      }

      toast.success(result.message ?? "保存しました");
      onClose();
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  function handleDuplicate() {
    if (!task) return;
    setIsDuplicate(true);
    setForm((previous) => ({
      ...previous,
      date: addDaysToDateString(previous.date, 1),
      actualMinutes: "0",
      isCompleted: false,
    }));
    toast.success("複製モードです。日付を変更して保存してください");
  }

  async function handleDelete() {
    if (!task) return;
    if (
      !window.confirm(
        `「${task.title}」を削除しますか？この操作は取り消せません。`,
      )
    ) {
      return;
    }

    setDeleting(true);
    try {
      const result = await deleteTask(task.id);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(result.message ?? "削除しました");
      onClose();
      router.refresh();
    } finally {
      setDeleting(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={isDuplicate ? "予定を複製" : isEdit ? "予定の詳細・編集" : "学習予定を作成"}
      description={
        isDuplicate
          ? "元の予定をコピーして新しい予定を作成します。日付を変更して保存してください。"
          : isEdit
            ? "内容を編集し、実績時間や完了状態を記録できます。"
            : "学習する内容を入力してください。開始時刻と目標時間は任意です。"
      }
      size="lg"
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
          {task && !isDuplicate ? (
            <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              onClick={handleDuplicate}
              className="justify-start"
            >
              <Copy className="size-4" />
              複製
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={handleDelete}
              loading={deleting}
              className="justify-start text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:text-rose-400 dark:hover:bg-rose-400/10"
            >
              <Trash2 className="size-4" />
              この予定を削除
            </Button>
            </div>
          ) : (
            <span className="hidden sm:block" />
          )}
          <div className="flex items-center justify-end gap-2">
            <Button type="button" variant="secondary" onClick={onClose}>
              キャンセル
            </Button>
            <Button
              type="submit"
              form="task-form"
              loading={saving}
              disabled={deleting}
            >
              {isDuplicate ? "複製を作成" : isEdit ? "変更を保存" : "予定を作成"}
            </Button>
          </div>
        </div>
      }
    >
      {task ? (
        <div className="mb-5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-700 dark:bg-slate-900/50">
          <div className="flex flex-wrap items-center gap-1.5">
            <SubjectBadge subject={task.subject} />
            <TaskTypeBadge taskType={task.task_type} />
            <PriorityBadge priority={task.priority} />
            <CompletionBadge isCompleted={form.isCompleted} />
          </div>
          <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
            {taskTimeRangeLabel(task)}
            {task.planned_minutes > 0
              ? ` ・ 目標 ${formatMinutes(task.planned_minutes)}`
              : " ・ 目標時間は未設定"}
          </p>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            <div>
              <p className="text-[10px] font-medium text-slate-400">目標</p>
              <p className="text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                {taskTargetLabel(plannedMinutes)}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-medium text-slate-400">実績</p>
              <p className="text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                {formatMinutes(actualMinutes)}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-medium text-slate-400">差分</p>
              <p
                className={cn(
                  "text-sm font-semibold tabular-nums",
                  diffMinutes > 0
                    ? "text-rose-600 dark:text-rose-400"
                    : diffMinutes < 0
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-slate-600 dark:text-slate-300",
                )}
              >
                {plannedMinutes > 0 ? formatDiff(diffMinutes) : "—"}
              </p>
            </div>
          </div>
          {task.carried_over_from || task.carried_over_to ? (
            <p className="mt-3 flex items-center gap-1.5 rounded-lg bg-indigo-500/10 px-2.5 py-1.5 text-[11px] leading-relaxed text-indigo-700 dark:text-indigo-300">
              <Repeat2 className="size-3.5 shrink-0" />
              {task.carried_over_from
                ? "前日以前の未完了課題から繰り越された予定です。"
                : "この課題は別の日に繰り越し済みです。"}
            </p>
          ) : null}
        </div>
      ) : null}

      <form id="task-form" onSubmit={handleSubmit} className="space-y-5" noValidate>
        <div>
          <Label htmlFor="task-title">
            タイトル <span className="text-rose-500">*</span>
          </Label>
          <Input
            id="task-title"
            value={form.title}
            onChange={(event) => update("title", event.target.value)}
            placeholder="例：二次関数の演習問題"
            maxLength={100}
            autoFocus
          />
          <FieldError>{errors.title}</FieldError>
        </div>

        <div>
          <Label>科目</Label>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {SUBJECTS.map((subject) => {
              const meta = SUBJECT_META[subject];
              const active = form.subject === subject;
              return (
                <button
                  key={subject}
                  type="button"
                  onClick={() => update("subject", subject)}
                  aria-pressed={active}
                  className={cn(
                    "flex items-center justify-center gap-1.5 rounded-xl border px-2 py-2 text-xs font-medium transition",
                    active
                      ? `${meta.chip} ring-2 ring-indigo-500/25`
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800",
                  )}
                >
                  <span className={cn("size-2 rounded-full", meta.solid)} />
                  {subject}
                </button>
              );
            })}
          </div>
          <FieldError>{errors.subject}</FieldError>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="task-date">
              日付 <span className="text-rose-500">*</span>
            </Label>
            <Input
              id="task-date"
              type="date"
              value={form.date}
              onChange={(event) => update("date", event.target.value)}
            />
            {isValidDateString(form.date) ? (
              <FieldHint>{formatDateWithYearJa(form.date)}</FieldHint>
            ) : null}
            <FieldError>{errors.date}</FieldError>
          </div>
          <div>
            <Label htmlFor="task-start">取り掛かり時間（任意）</Label>
            <Input
              id="task-start"
              type="time"
              value={form.startTime}
              onChange={(event) => update("startTime", event.target.value)}
            />
            <FieldHint>
              未入力でも登録できます。開始するときにストップウォッチで計測できます。
            </FieldHint>
            <FieldError>{errors.startTime}</FieldError>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="task-target">目標の所要時間（任意）</Label>
            <div className="relative">
              <Input
                id="task-target"
                type="number"
                min={0}
                max={1440}
                inputMode="numeric"
                value={form.targetMinutes}
                onChange={(event) =>
                  update("targetMinutes", event.target.value)
                }
                placeholder="例：60"
                className="pr-10"
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                分
              </span>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {[15, 30, 45, 60, 90, 120].map((minutes) => (
                <button
                  key={minutes}
                  type="button"
                  onClick={() => update("targetMinutes", String(minutes))}
                  className={cn(
                    "rounded-full border px-2 py-0.5 text-[10px] font-medium transition",
                    plannedMinutes === minutes
                      ? "border-indigo-400 bg-indigo-50 text-indigo-700 dark:border-indigo-400/40 dark:bg-indigo-400/10 dark:text-indigo-300"
                      : "border-slate-200 text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800",
                  )}
                >
                  {minutes}分
                </button>
              ))}
              {form.targetMinutes ? (
                <button
                  type="button"
                  onClick={() => update("targetMinutes", "")}
                  className="rounded-full px-1.5 py-0.5 text-[10px] font-medium text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
                >
                  クリア
                </button>
              ) : null}
            </div>
            <FieldError>{errors.targetMinutes}</FieldError>
          </div>
          <div>
            <Label>スケジュールの目安</Label>
            <div className="rounded-xl border border-indigo-200/60 bg-indigo-50/60 p-3 dark:border-indigo-400/20 dark:bg-indigo-400/10">
              {form.startTime ? (
                <>
                  <p className="text-sm font-semibold tabular-nums text-indigo-800 dark:text-indigo-200">
                    {form.startTime}
                    {estimatedEnd ? ` 〜 ${estimatedEnd}` : " 開始"}
                  </p>
                  <p className="mt-0.5 text-[10px] text-indigo-700/80 dark:text-indigo-300/80">
                    {plannedMinutes > 0
                      ? `目標 ${formatMinutes(plannedMinutes)}`
                      : "目標時間は未設定でも登録できます"}
                  </p>
                </>
              ) : (
                <>
                  <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                    時間未設定
                  </p>
                  <p className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400">
                    開始時刻を決めずにタスクだけ登録できます。取り掛かる時に開始ボタンを押してください。
                  </p>
                </>
              )}
            </div>
          </div>
        </div>

        <DurationPrediction
          subject={form.subject}
          title={form.title}
          targetPages={
            form.targetPages.trim() === ""
              ? null
              : safeParseInt(form.targetPages)
          }
          targetQuestions={
            form.targetQuestions.trim() === ""
              ? null
              : safeParseInt(form.targetQuestions)
          }
          onApply={(minutes) =>
            update("targetMinutes", String(minutes))
          }
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label>優先度</Label>
            <div className="grid grid-cols-3 gap-2">
              {PRIORITIES.map((priority) => {
                const active = form.priority === priority;
                return (
                  <button
                    key={priority}
                    type="button"
                    onClick={() => update("priority", priority)}
                    aria-pressed={active}
                    className={cn(
                      "flex items-center justify-center gap-1.5 rounded-xl border px-2 py-2 text-xs font-medium transition",
                      active
                        ? `${PRIORITY_META[priority].chip} ring-2 ring-indigo-500/25`
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800",
                    )}
                  >
                    <span
                      className={cn(
                        "size-2 rounded-full",
                        PRIORITY_META[priority].dot,
                      )}
                    />
                    {priority}
                  </button>
                );
              })}
            </div>
          </div>
          <div>
            <Label>課題の種類</Label>
            <div className="grid grid-cols-3 gap-2">
              {TASK_TYPES.map((taskType) => {
                const active = form.taskType === taskType;
                const Icon = TYPE_ICONS[TASK_TYPE_META[taskType].icon];
                return (
                  <button
                    key={taskType}
                    type="button"
                    onClick={() => update("taskType", taskType)}
                    aria-pressed={active}
                    className={cn(
                      "flex items-center justify-center gap-1 rounded-xl border px-1.5 py-2 text-[11px] font-medium transition",
                      active
                        ? `${TASK_TYPE_META[taskType].chip} ring-2 ring-indigo-500/25`
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800",
                    )}
                  >
                    <Icon className="size-3" />
                    {taskType}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div>
          <Label className="flex items-center gap-1.5">
            <Target className="size-3.5 text-slate-400" />
            学習目標（任意）
          </Label>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <div className="relative">
                <Input
                  type="number"
                  min={0}
                  inputMode="numeric"
                  value={form.targetPages}
                  onChange={(event) => update("targetPages", event.target.value)}
                  placeholder="0"
                  className="pr-12"
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                  ページ
                </span>
              </div>
              <FieldError>{errors.targetPages}</FieldError>
            </div>
            <div>
              <div className="relative">
                <Input
                  type="number"
                  min={0}
                  inputMode="numeric"
                  value={form.targetQuestions}
                  onChange={(event) =>
                    update("targetQuestions", event.target.value)
                  }
                  placeholder="0"
                  className="pr-10"
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                  問
                </span>
              </div>
              <FieldError>{errors.targetQuestions}</FieldError>
            </div>
          </div>
        </div>

        <div>
          <Label htmlFor="task-memo">メモ</Label>
          <Textarea
            id="task-memo"
            value={form.memo}
            onChange={(event) => update("memo", event.target.value)}
            placeholder="学習内容、使用する教材、補足など"
            maxLength={2000}
            rows={3}
          />
          <FieldError>{errors.memo}</FieldError>
        </div>

        {isEdit ? (
          <div className="space-y-3 rounded-xl border border-slate-200/80 p-3 dark:border-slate-700">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div className="w-full sm:max-w-[180px]">
                <Label htmlFor="task-actual">実績時間（分）</Label>
                <Input
                  id="task-actual"
                  type="number"
                  min={0}
                  inputMode="numeric"
                  value={form.actualMinutes}
                  onChange={(event) =>
                    update("actualMinutes", event.target.value)
                  }
                />
                <FieldError>{errors.actualMinutes}</FieldError>
              </div>
              <button
                type="button"
                onClick={() => update("isCompleted", !form.isCompleted)}
                aria-pressed={form.isCompleted}
                className={cn(
                  "inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition",
                  form.isCompleted
                    ? "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-400/30 dark:bg-emerald-400/10 dark:text-emerald-300"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800",
                )}
              >
                <span
                  className={cn(
                    "flex size-4 items-center justify-center rounded border",
                    form.isCompleted
                      ? "border-emerald-500 bg-emerald-500 text-white"
                      : "border-slate-300 dark:border-slate-600",
                  )}
                >
                  {form.isCompleted ? <Check className="size-3" /> : null}
                </span>
                完了にする
              </button>
            </div>

            <TaskFocusControl
              key={task!.id}
              taskId={task!.id}
              inProgressSince={task!.in_progress_since}
              isCompleted={form.isCompleted}
              variant="panel"
              targetMinutes={plannedMinutes}
              onStopped={(total) =>
                update("actualMinutes", String(total))
              }
            />
          </div>
        ) : null}
      </form>
    </Dialog>
  );
}
