"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Bell, CheckCheck, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatJst } from "@/lib/date";

type NotificationItem = {
  id: string;
  kind: string;
  title: string;
  body: string | null;
  href: string | null;
  read_at: string | null;
  created_at: string;
};

export function NotificationBell({
  align = "right",
}: {
  align?: "left" | "right";
}) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const containerRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/notifications", { cache: "no-store" });
      if (!response.ok) return;
      const data = (await response.json()) as { items?: NotificationItem[] };
      if (Array.isArray(data.items)) setItems(data.items);
    } catch {
      // Network errors are non-fatal for the bell.
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const refresh = () => {
      if (!cancelled) void load();
    };
    const initial = window.setTimeout(refresh, 0);
    const interval = window.setInterval(refresh, 60_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      window.clearTimeout(initial);
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [open]);

  async function markAllRead() {
    const now = new Date().toISOString();
    setItems((previous) =>
      previous.map((item) => ({ ...item, read_at: item.read_at ?? now })),
    );
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    }).catch(() => undefined);
  }

  async function markOneRead(id: string) {
    setItems((previous) =>
      previous.map((item) =>
        item.id === id
          ? { ...item, read_at: item.read_at ?? new Date().toISOString() }
          : item,
      ),
    );
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids: [id] }),
    }).catch(() => undefined);
  }

  const unread = items.filter((item) => !item.read_at).length;

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => {
          setOpen((previous) => !previous);
          if (!open) void load();
        }}
        aria-label={`通知${unread > 0 ? `（未読${unread}件）` : ""}`}
        aria-expanded={open}
        className="relative inline-flex size-9 items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
      >
        <Bell className="size-[18px]" />
        {unread > 0 ? (
          <span className="absolute right-1 top-1 flex min-w-4 items-center justify-center rounded-full bg-indigo-600 px-1 text-[9px] font-semibold leading-4 text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        ) : null}
      </button>

      {open ? (
        <div
          className={cn(
            "absolute top-11 z-50 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl shadow-slate-900/10 dark:border-slate-700 dark:bg-slate-950 dark:shadow-black/40",
            align === "left" ? "left-0" : "right-0",
          )}
        >
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-3 dark:border-slate-800">
            <div>
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                通知
              </p>
              <p className="text-[10px] text-slate-400">
                {unread > 0 ? `未読 ${unread}件` : "すべて既読"}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void markAllRead()}
              disabled={unread === 0}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-medium text-indigo-600 transition hover:bg-indigo-50 disabled:cursor-not-allowed disabled:opacity-40 dark:text-indigo-400 dark:hover:bg-indigo-500/10"
            >
              <CheckCheck className="size-3" />
              すべて既読
            </button>
          </div>

          <div className="max-h-[min(24rem,60dvh)] overflow-y-auto">
            {loading ? (
              <div className="flex items-center justify-center gap-2 px-4 py-8 text-xs text-slate-400">
                <Loader2 className="size-3.5 animate-spin" />
                読み込み中
              </div>
            ) : items.length === 0 ? (
              <p className="px-4 py-8 text-center text-xs leading-relaxed text-slate-400">
                通知はまだありません。
                <br />
                学習開始や締切が近づくとここに表示されます。
              </p>
            ) : (
              items.map((item) => {
                const content = (
                  <>
                    <span
                      className={cn(
                        "mt-1.5 size-1.5 shrink-0 rounded-full",
                        item.read_at ? "bg-slate-300 dark:bg-slate-700" : "bg-indigo-500",
                      )}
                    />
                    <span className="min-w-0 flex-1">
                      <span
                        className={cn(
                          "block text-[11px] leading-snug",
                          item.read_at
                            ? "text-slate-600 dark:text-slate-300"
                            : "font-semibold text-slate-900 dark:text-slate-50",
                        )}
                      >
                        {item.title}
                      </span>
                      {item.body ? (
                        <span className="mt-0.5 block text-[10px] leading-relaxed text-slate-400">
                          {item.body}
                        </span>
                      ) : null}
                      <span className="mt-1 block text-[9px] text-slate-400">
                        {formatJst(item.created_at, "M/d HH:mm")}
                      </span>
                    </span>
                  </>
                );

                return item.href ? (
                  <Link
                    key={item.id}
                    href={item.href}
                    onClick={() => {
                      void markOneRead(item.id);
                      setOpen(false);
                    }}
                    className="flex gap-2 border-b border-slate-50 px-4 py-3 transition hover:bg-slate-50 dark:border-slate-900 dark:hover:bg-slate-900"
                  >
                    {content}
                  </Link>
                ) : (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => void markOneRead(item.id)}
                    className="flex w-full gap-2 border-b border-slate-50 px-4 py-3 text-left transition hover:bg-slate-50 dark:border-slate-900 dark:hover:bg-slate-900"
                  >
                    {content}
                  </button>
                );
              })
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
