"use client";

import { useEffect } from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="flex min-h-[60dvh] items-center justify-center">
      <Card className="w-full max-w-md p-6 text-center">
        <div className="mx-auto flex size-11 items-center justify-center rounded-2xl bg-rose-500/10 text-rose-600 dark:text-rose-400">
          <AlertTriangle className="size-5" />
        </div>
        <h1 className="mt-4 text-base font-semibold text-slate-900 dark:text-slate-100">
          データの読み込みに失敗しました
        </h1>
        <p className="mt-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          Supabaseとの接続、または環境変数の設定を確認してください。問題が続く場合はページを再読み込みしてください。
        </p>
        <Button onClick={reset} className="mt-5" variant="secondary">
          <RotateCcw className="size-4" />
          再試行
        </Button>
      </Card>
    </div>
  );
}
