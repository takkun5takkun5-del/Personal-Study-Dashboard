"use client";

import {
  useEffect,
  useState,
  useSyncExternalStore,
  useTransition,
} from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Play, Square, Timer } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { startTaskFocus, stopTaskFocus } from "@/lib/actions/tasks";
import { formatStopwatch, taskTargetLabel } from "@/lib/task-display";
import { cn, formatMinutes } from "@/lib/utils";

const emptySubscribe = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

function secondsSince(iso: string | null, now: number): number {
  if (!iso) return 0;
  const started = new Date(iso).getTime();
  if (Number.isNaN(started)) return 0;
  return Math.max(0, Math.floor((now - started) / 1000));
}

export function TaskFocusControl({
  taskId,
  inProgressSince,
  isCompleted,
  variant = "compact",
  targetMinutes = 0,
  onStopped,
  className,
}: {
  taskId: string;
  inProgressSince: string | null;
  isCompleted: boolean;
  variant?: "compact" | "panel";
  targetMinutes?: number;
  onStopped?: (actualMinutes: number) => void;
  className?: string;
}) {
  const router = useRouter();
  const mounted = useSyncExternalStore(
    emptySubscribe,
    getClientSnapshot,
    getServerSnapshot,
  );
  // サーバーから届いた値が変わったら再同期しつつ、開始/停止の直後は
  // 楽観的にローカルの値で表示する。
  const [focus, setFocus] = useState<{
    value: string | null;
    base: string | null;
  }>(() => ({ value: inProgressSince, base: inProgressSince }));
  if (focus.base !== inProgressSince) {
    setFocus({ value: inProgressSince, base: inProgressSince });
  }
  const since = focus.value;
  const [now, setNow] = useState(() => Date.now());
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!since) return;
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [since]);

  const running = Boolean(since);
  const elapsedSeconds = secondsSince(since, now);
  const visibleSeconds = mounted ? elapsedSeconds : 0;

  function handleStart(event?: React.MouseEvent) {
    event?.stopPropagation();
    startTransition(async () => {
      const result = await startTaskFocus(taskId);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      if (result.inProgressSince) {
        setFocus({
          value: result.inProgressSince,
          base: inProgressSince,
        });
        setNow(Date.now());
      }
      toast.success(result.message ?? "取り掛かりを開始しました");
      router.refresh();
    });
  }

  function handleStop(event?: React.MouseEvent) {
    event?.stopPropagation();
    startTransition(async () => {
      const result = await stopTaskFocus(taskId);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setFocus({ value: null, base: inProgressSince });
      if (typeof result.actualMinutes === "number") {
        onStopped?.(result.actualMinutes);
      }
      toast.success(result.message ?? "計測を終了しました");
      router.refresh();
    });
  }

  if (variant === "compact") {
    if (isCompleted) return null;
    return (
      <button
        type="button"
        onClick={running ? handleStop : handleStart}
        onKeyDown={(event) => event.stopPropagation()}
        disabled={pending}
        aria-label={
          running ? "ストップウォッチを止めて実績に追加" : "取り掛かりを開始"
        }
        title={
          running
            ? "クリックで計測を終了し、実績時間に加算します"
            : "クリックで取り掛かりを開始します"
        }
        className={cn(
          "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-1 text-[10px] font-semibold tabular-nums transition disabled:opacity-60",
          running
            ? "border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-400/30 dark:bg-emerald-400/10 dark:text-emerald-300 dark:hover:bg-emerald-400/20"
            : "border-slate-200 bg-white text-slate-500 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:border-indigo-400/30 dark:hover:bg-indigo-400/10 dark:hover:text-indigo-300",
          className,
        )}
      >
        {running ? (
          <>
            <span className="size-1.5 animate-pulse rounded-full bg-emerald-500" />
            <span className="font-mono">{formatStopwatch(visibleSeconds)}</span>
            <Square className="size-3" />
          </>
        ) : (
          <>
            <Play className="size-3" />
            開始
          </>
        )}
      </button>
    );
  }

  return (
    <div
      className={cn(
        "rounded-xl border p-3 transition",
        running
          ? "border-emerald-300/80 bg-emerald-50/60 dark:border-emerald-400/30 dark:bg-emerald-400/5"
          : "border-slate-200 bg-slate-50/70 dark:border-slate-700 dark:bg-slate-900/60",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <span
            className={cn(
              "flex size-8 items-center justify-center rounded-lg",
              running
                ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                : "bg-slate-200/70 text-slate-500 dark:bg-slate-800 dark:text-slate-400",
            )}
          >
            <Timer className="size-4" />
          </span>
          <div>
            <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
              取り掛かりストップウォッチ
            </p>
            <p className="text-[10px] text-slate-400 dark:text-slate-500">
              {running
                ? "計測中です。終了すると実績に加算されます。"
                : isCompleted
                  ? "完了済み"
                  : "開始ボタンで取り掛かりを記録できます。"}
            </p>
          </div>
        </div>
        <span
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-medium",
            running
              ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
              : "bg-slate-200/60 text-slate-500 dark:bg-slate-800 dark:text-slate-400",
          )}
        >
          <span
            className={cn(
              "size-1.5 rounded-full",
              running ? "animate-pulse bg-emerald-500" : "bg-slate-400",
            )}
          />
          {running ? "取り掛かり中" : "停止中"}
        </span>
      </div>

      <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-3xl font-semibold tabular-nums tracking-tight text-slate-900 dark:text-slate-50">
            {formatStopwatch(visibleSeconds)}
          </p>
          {targetMinutes > 0 ? (
            <p className="mt-0.5 text-[10px] text-slate-400">
              目標 {formatMinutes(targetMinutes)} ・ 残り{" "}
              {formatMinutes(Math.max(0, targetMinutes - visibleSeconds / 60))}
            </p>
          ) : (
            <p className="mt-0.5 text-[10px] text-slate-400">
              目標時間は{taskTargetLabel(targetMinutes)}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2">
          {running ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleStop}
              disabled={pending}
            >
              <Square className="size-3.5" />
              終了して実績に追加
            </Button>
          ) : isCompleted ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="size-3.5" />
              完了済み
            </span>
          ) : (
            <Button
              type="button"
              size="sm"
              onClick={handleStart}
              disabled={pending}
            >
              <Play className="size-3.5" />
              取り掛かり開始
            </Button>
          )}
        </div>
      </div>
      <p className="mt-2 text-[10px] leading-relaxed text-slate-400 dark:text-slate-500">
        画面を閉じても計測は続きます。終了すると経過時間が実績へ自動で加算され、一覧のタイマーも止まります。
      </p>
    </div>
  );
}
