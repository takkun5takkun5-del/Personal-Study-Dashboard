"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, Check, ImagePlus, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  extractCalendarImageAction,
  importCalendarItemsAction,
} from "@/lib/actions/ai";
import type { CalendarImageItem } from "@/lib/ai/shared";
import { formatDateJa } from "@/lib/date";
import { cn } from "@/lib/utils";

/**
 * 紙カレンダー画像の取り込み。
 * 画像→AI読み取り→確認（チェック）→一括登録。確認なしでは登録しない。
 */
export function CalendarImageImport() {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<"extract" | "import" | null>(null);
  const [items, setItems] = useState<CalendarImageItem[]>([]);
  const [selected, setSelected] = useState<number[]>([]);
  const [summary, setSummary] = useState("");

  async function handleFile(file: File) {
    setBusy("extract");
    try {
      const formData = new FormData();
      formData.set("image", file);
      const result = await extractCalendarImageAction(formData);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setItems(result.items);
      setSelected(result.items.map((_, index) => index));
      setSummary(result.summary);
      toast.success(`${result.items.length}件の予定を読み取りました`);
    } catch {
      toast.error("画像の読み取りに失敗しました。");
    } finally {
      setBusy(null);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function handleImport() {
    const chosen = items.filter((_, index) => selected.includes(index));
    if (chosen.length === 0) return;
    setBusy("import");
    try {
      const result = await importCalendarItemsAction(chosen);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(result.message ?? "登録しました");
      setItems([]);
      setSelected([]);
      setSummary("");
      router.refresh();
    } catch {
      toast.error("登録に失敗しました。");
    } finally {
      setBusy(null);
    }
  }

  function toggle(index: number) {
    setSelected((previous) =>
      previous.includes(index)
        ? previous.filter((value) => value !== index)
        : [...previous, index],
    );
  }

  return (
    <Card>
      <CardHeader className="items-start">
        <div className="min-w-0">
          <CardTitle className="flex items-center gap-1.5">
            <Camera className="size-4 text-indigo-500" />
            紙カレンダーの画像から取り込み
          </CardTitle>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
            学校の予定表や紙のカレンダーを撮影して送ると、AIが予定を読み取ります。確認してチェックしたものだけが登録されます。
          </p>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void handleFile(file);
          }}
        />
        <Button
          type="button"
          size="sm"
          variant="secondary"
          className="shrink-0"
          loading={busy === "extract"}
          onClick={() => fileRef.current?.click()}
        >
          <ImagePlus className="size-3.5" />
          画像を選ぶ
        </Button>
      </CardHeader>
      {busy === "extract" ? (
        <CardContent>
          <p className="flex items-center gap-1.5 text-[11px] text-slate-500">
            <Loader2 className="size-3.5 animate-spin text-indigo-500" />
            AIが画像を読み取っています…
          </p>
        </CardContent>
      ) : items.length > 0 ? (
        <CardContent className="space-y-2">
          {summary ? (
            <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
              {summary}
            </p>
          ) : null}
          {items.map((item, index) => {
            const checked = selected.includes(index);
            return (
              <button
                key={`${item.date}-${item.title}-${index}`}
                type="button"
                role="checkbox"
                aria-checked={checked}
                onClick={() => toggle(index)}
                className={cn(
                  "flex w-full items-start gap-2.5 rounded-xl border p-3 text-left transition",
                  checked
                    ? "border-indigo-200/80 bg-indigo-50/40 dark:border-indigo-400/20 dark:bg-indigo-400/5"
                    : "border-slate-200/80 dark:border-slate-800",
                )}
              >
                <span
                  className={cn(
                    "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded border",
                    checked
                      ? "border-indigo-500 bg-indigo-500 text-white"
                      : "border-slate-300 dark:border-slate-600",
                  )}
                >
                  {checked ? <Check className="size-3" /> : null}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                      {item.title}
                    </span>
                    <Badge variant="outline" className="text-[9px]">
                      {item.subject}
                    </Badge>
                    {item.taskType !== "通常課題" ? (
                      <Badge variant="outline" className="text-[9px]">
                        {item.taskType}
                      </Badge>
                    ) : null}
                  </span>
                  <span className="mt-0.5 block text-[11px] text-slate-500 dark:text-slate-400">
                    {formatDateJa(item.date)}
                    {item.startTime ? ` ${item.startTime}〜` : "（時間未設定）"}
                    ・{item.minutes}分
                  </span>
                </span>
              </button>
            );
          })}
          <div className="flex justify-end pt-1">
            <Button
              type="button"
              size="sm"
              loading={busy === "import"}
              disabled={selected.length === 0 || busy !== null}
              onClick={() => void handleImport()}
            >
              <Check className="size-3.5" />
              チェックした予定を登録（{selected.length}件）
            </Button>
          </div>
        </CardContent>
      ) : null}
    </Card>
  );
}
