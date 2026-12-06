"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Check, Pause, Play, RotateCcw, Timer } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { formatMinutes } from "@/lib/utils";

type SavedTimer = {
  accumulated: number;
  startedAt: number | null;
  running: boolean;
};

const EMPTY_TIMER: SavedTimer = {
  accumulated: 0,
  startedAt: null,
  running: false,
};

const emptySubscribe = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

function formatElapsed(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = seconds % 60;
  return [hours, minutes, rest]
    .map((value) => String(value).padStart(2, "0"))
    .join(":");
}

function loadSavedTimer(storageKey: string): SavedTimer {
  if (typeof window === "undefined") return EMPTY_TIMER;
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return EMPTY_TIMER;
    const saved = JSON.parse(raw) as Partial<SavedTimer>;
    const accumulated =
      typeof saved.accumulated === "number"
        ? Math.max(0, saved.accumulated)
        : 0;
    if (saved.running && typeof saved.startedAt === "number") {
      return { accumulated, startedAt: saved.startedAt, running: true };
    }
    return { accumulated, startedAt: null, running: false };
  } catch {
    return EMPTY_TIMER;
  }
}

export function StudyTimer({
  taskId,
  initialMinutes,
  onApply,
}: {
  taskId: string;
  initialMinutes: number;
  onApply: (totalMinutes: number) => void;
}) {
  const storageKey = `study-dashboard-timer:${taskId}`;
  const mounted = useSyncExternalStore(
    emptySubscribe,
    getClientSnapshot,
    getServerSnapshot,
  );
  const [timer, setTimer] = useState<SavedTimer>(() =>
    loadSavedTimer(storageKey),
  );
  const [now, setNow] = useState(() => Date.now());

  const { accumulated, startedAt, running } = timer;

  useEffect(() => {
    if (!mounted) return;
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(timer));
    } catch {
      // Storage can be unavailable in private mode.
    }
  }, [timer, storageKey, mounted]);

  useEffect(() => {
    if (!running) return;
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [running]);

  const liveSeconds =
    running && startedAt
      ? Math.max(0, Math.floor((now - startedAt) / 1000))
      : 0;
  const elapsedSeconds = accumulated + liveSeconds;
  const visibleElapsed = mounted ? elapsedSeconds : 0;
  const isRunning = mounted && running;

  function start() {
    if (running) return;
    const timestamp = Date.now();
    setNow(timestamp);
    setTimer({ accumulated, startedAt: timestamp, running: true });
  }

  function pause() {
    if (!running || !startedAt) return;
    const seconds = Math.max(
      0,
      Math.floor((Date.now() - startedAt) / 1000),
    );
    setTimer({
      accumulated: accumulated + seconds,
      startedAt: null,
      running: false,
    });
  }

  function reset() {
    setTimer(EMPTY_TIMER);
    try {
      window.localStorage.removeItem(storageKey);
    } catch {
      // Ignore.
    }
  }

  function apply() {
    if (elapsedSeconds < 10) {
      toast.error("10秒以上計測してから反映してください。");
      return;
    }
    const minutes = Math.max(1, Math.round(elapsedSeconds / 60));
    onApply(initialMinutes + minutes);
    toast.success(`${minutes}分を実績時間に追加しました`);
    reset();
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-700 dark:bg-slate-900/60">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="flex size-7 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
            <Timer className="size-3.5" />
          </span>
          <div>
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              学習タイマー
            </p>
            <p className="text-[10px] text-slate-400 dark:text-slate-500">
              保存済み実績 {formatMinutes(initialMinutes)}
            </p>
          </div>
        </div>
        <span
          className={
            isRunning
              ? "inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-600 dark:text-emerald-400"
              : "inline-flex items-center gap-1.5 rounded-full bg-slate-200/60 px-2 py-0.5 text-[10px] font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400"
          }
        >
          <span
            className={
              isRunning
                ? "size-1.5 animate-pulse rounded-full bg-emerald-500"
                : "size-1.5 rounded-full bg-slate-400"
            }
          />
          {isRunning ? "計測中" : "停止中"}
        </span>
      </div>

      <div className="mt-3 flex items-center justify-between gap-3">
        <p className="font-mono text-2xl font-semibold tabular-nums tracking-tight text-slate-900 dark:text-slate-50">
          {formatElapsed(visibleElapsed)}
        </p>
        <div className="flex items-center gap-1.5">
          {isRunning ? (
            <Button type="button" variant="secondary" size="sm" onClick={pause}>
              <Pause className="size-3.5" />
              一時停止
            </Button>
          ) : (
            <Button type="button" size="sm" onClick={start}>
              <Play className="size-3.5" />
              {mounted && accumulated > 0 ? "再開" : "開始"}
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={reset}
            aria-label="タイマーをリセット"
            title="リセット"
            disabled={visibleElapsed === 0}
          >
            <RotateCcw className="size-3.5" />
          </Button>
          <Button
            type="button"
            variant="subtle"
            size="sm"
            onClick={apply}
            disabled={visibleElapsed < 10}
            title="計測時間を実績に追加"
          >
            <Check className="size-3.5" />
            反映
          </Button>
        </div>
      </div>
      <p className="mt-2 text-[10px] leading-relaxed text-slate-400 dark:text-slate-500">
        画面を閉じても計測は継続します。「反映」で実績時間に加算され、保存ボタンで確定します。
      </p>
    </div>
  );
}
